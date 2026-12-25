import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { AiPromptVersionEntity } from '~/entities';
import { AiService, LANGUAGE_NAME } from '../../ai/service';
import { AI_FEATURES } from '../../ai/service/prompts';
import { correctAnswerText, Exercise } from '../../exercise/core';
import { questionText } from '../../learn/service/session.service';
import { addDays, localDate, startOfLocalDay } from '../../platform/helpers';
import { AuditService, PlatformService } from '../../platform/service';

const MAX_SAMPLES = 20;
const PARALLEL = 5;
/** Tính năng AI không dùng lời nhắc trong bảng này (trò chuyện có nhân vật riêng). */
const OTHER_NAMES: Record<string, string> = {
  conversation: 'Hội thoại tình huống',
  exam_grading: 'Chấm viết, nói trong đề thi',
};
const featureName = (code: string) => AI_FEATURES[code]?.name || OTHER_NAMES[code] || code;

@Injectable()
export class AiAdminService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly ai: AiService,
    private readonly platform: PlatformService,
    private readonly audit: AuditService,
  ) {}

  private versions() {
    return this.ds.getRepository(AiPromptVersionEntity);
  }

  async costs(input?: string) {
    const days = Math.min(Math.max(Number(input) || 7, 1), 90);
    const today = localDate();
    const from = addDays(today, -days + 1);
    const [budget, settings, [totals], daily, features] = await Promise.all([
      this.ai.budget(),
      this.platform.settings(),
      this.ds.query(
        `SELECT sum(cost) FILTER (WHERE "createdAt" >= $2) AS today, sum(cost) FILTER (WHERE "createdAt" >= $3) AS month,
           avg("isCached"::int) FILTER (WHERE feature = 'explain' AND "createdAt" >= $1)::float AS "cacheHitRate"
         FROM ai_usage_logs WHERE "createdAt" >= LEAST($1::timestamptz, $3::timestamptz)`,
        [startOfLocalDay(from), startOfLocalDay(today), startOfLocalDay(`${today.slice(0, 7)}-01`)],
      ),
      this.ds.query(
        `SELECT ("createdAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text AS date, sum(cost) AS cost, count(*)::int AS calls
         FROM ai_usage_logs WHERE "createdAt" >= $1 GROUP BY 1`,
        [startOfLocalDay(from)],
      ),
      this.ds.query(
        `SELECT feature, (array_agg(model ORDER BY "createdAt" DESC) FILTER (WHERE model IS NOT NULL))[1] AS model,
           max("promptVersion") AS "promptVersion", count(*) FILTER (WHERE NOT "isCached")::int AS calls,
           round(avg("latencyMs") FILTER (WHERE NOT "isCached"))::int AS "avgLatencyMs",
           count(*) FILTER (WHERE NOT "isSuccess")::int AS failed, sum(cost) AS cost
         FROM ai_usage_logs WHERE "createdAt" >= $1 GROUP BY 1 ORDER BY calls DESC`,
        [startOfLocalDay(from)],
      ),
    ]);
    const byDate = new Map<string, any>(daily.map((row: any) => [row.date, row]));
    return {
      today: totals.today,
      month: totals.month,
      monthBudget: settings.aiMonthlyBudget,
      budgetPercent: budget.percent,
      pricingConfigured:
        settings.aiPricing.inputPerMillion !== null && settings.aiPricing.outputPerMillion !== null,
      cacheHitRate: totals.cacheHitRate,
      daily: Array.from({ length: days }, (_, i) => {
        const date = addDays(from, i);
        const row = byDate.get(date);
        return { date, cost: row?.cost ?? null, calls: row?.calls || 0 };
      }),
      features: features.map((row: any) => ({ ...row, name: featureName(row.feature) })),
      guards: settings.aiGuards,
    };
  }

  async saveGuards(body: Record<string, any>, user: UserDto) {
    const budget = body.monthBudget;
    if (budget !== undefined && budget !== null && !(Number(budget) >= 0)) {
      throw new BusinessException('Ngân sách tháng phải là số không âm');
    }
    const { monthBudget: _budget, ...guards } = body;
    const next = await this.platform.updateSettings(
      {
        aiGuards: guards,
        ...(budget === undefined
          ? {}
          : { aiMonthlyBudget: budget === null ? null : Number(budget) }),
      },
      user.id,
    );
    await this.audit.log(user, 'UPDATE', 'AiGuards', null, 'Đổi mức chặn chi phí AI', body);
    return { ...next.aiGuards, monthBudget: next.aiMonthlyBudget };
  }

  async prompts() {
    const rows = await this.versions().find({
      where: { status: In(['LIVE', 'ROLLOUT']) },
      order: { versionNo: 'DESC' },
    });
    const counts = await this.ds.query(
      'SELECT feature, count(*)::int AS n FROM ai_prompt_versions GROUP BY 1',
    );
    return Object.entries(AI_FEATURES).map(([feature, item]) => {
      const live = rows.find(row => row.feature === feature && row.status === 'LIVE');
      const trial = rows.find(row => row.feature === feature && row.status === 'ROLLOUT');
      return {
        feature,
        name: item.name,
        liveVersion: live?.versionNo || 0,
        rolloutVersion: trial?.versionNo ?? null,
        rolloutPercent: trial?.rolloutPercent ?? null,
        versionCount: (counts.find((row: any) => row.feature === feature)?.n || 0) + 1,
      };
    });
  }

  private featureOf(code: string) {
    const feature = AI_FEATURES[code];
    if (!feature) throw new NotFoundException('Không có tính năng AI này');
    return feature;
  }

  async prompt(code: string) {
    const feature = this.featureOf(code);
    const rows = await this.versions().find({
      where: { feature: code },
      order: { versionNo: 'DESC' },
    });
    const hasLive = rows.some(row => row.status === 'LIVE');
    return {
      feature: code,
      name: feature.name,
      variables: feature.variables,
      versions: [
        ...rows.map(row => ({
          id: row.id,
          version: row.versionNo,
          content: row.content,
          status: row.status,
          rolloutPercent: row.rolloutPercent,
          createdAt: row.createdAt,
        })),
        // Bản gốc nằm trong mã nguồn nên không có id và không sửa được.
        {
          id: null,
          version: 0,
          content: feature.content,
          status: hasLive ? 'SUPERSEDED' : 'LIVE',
          rolloutPercent: 100,
          createdAt: null,
        },
      ],
    };
  }

  async createVersion(code: string, content: string, user: UserDto) {
    const feature = this.featureOf(code);
    const text = String(content || '').trim();
    if (text.length < 20 || text.length > 20000) {
      throw new BusinessException('Lời nhắc dài từ 20 đến 20.000 ký tự');
    }
    const used = [...text.matchAll(/\{\{(\w+)\}\}/g)].map(match => match[1]);
    const unknown = used.filter(name => !feature.variables.includes(name));
    if (unknown.length) throw new BusinessException(`Biến không có: ${unknown.join(', ')}`);
    if (!/json/i.test(text)) {
      throw new BusinessException(
        'Lời nhắc phải yêu cầu trả về JSON, nếu không hệ thống không đọc được',
      );
    }
    const last = await this.versions().findOne({
      where: { feature: code },
      order: { versionNo: 'DESC' },
    });
    const row = await this.versions().save(
      this.versions().create({
        feature: code,
        versionNo: (last?.versionNo || 0) + 1,
        content: text,
        createdBy: user.id,
      }),
    );
    await this.audit.log(
      user,
      'CREATE',
      'AiPrompt',
      row.id,
      `Thêm bản ${row.versionNo} của lời nhắc "${feature.name}"`,
    );
    return this.prompt(code);
  }

  private async version(id: string) {
    const row = await this.versions().findOneBy({ id });
    if (!row) throw new NotFoundException('Không tìm thấy bản lời nhắc');
    return row;
  }

  @DefTransaction()
  async activate(id: string, percent: number | undefined, user: UserDto) {
    const row = await this.version(id);
    const rollout = percent === undefined || percent === null ? 100 : Number(percent);
    if (!Number.isInteger(rollout) || rollout < 1 || rollout > 100) {
      throw new BusinessException('Phần trăm từ 1 đến 100');
    }
    const status = rollout === 100 ? 'LIVE' : 'ROLLOUT';
    await this.versions().update(
      { feature: row.feature, status: rollout === 100 ? In(['LIVE', 'ROLLOUT']) : 'ROLLOUT' },
      { status: 'SUPERSEDED' },
    );
    await this.versions().update({ id }, { status, rolloutPercent: rollout, updatedBy: user.id });
    await this.audit.log(
      user,
      'UPDATE',
      'AiPrompt',
      id,
      `Dùng bản ${row.versionNo} của lời nhắc "${featureName(row.feature)}" cho ${rollout}% người dùng`,
    );
    return this.prompt(row.feature);
  }

  /** Bài làm thật gần đây, không kèm người làm. */
  private async samples(feature: string, take: number): Promise<Record<string, unknown>[]> {
    if (feature === 'grade_writing') {
      const rows = await this.ds.query(
        `SELECT language, "promptText", content FROM writing_submissions ORDER BY "createdAt" DESC LIMIT $1`,
        [take],
      );
      return rows.map((row: any) => ({
        language: LANGUAGE_NAME[row.language],
        question: row.promptText,
        criteria: 'TASK: Đúng yêu cầu; GRAMMAR: Ngữ pháp; VOCABULARY: Từ vựng',
        scaleMax: 9,
        answer: row.content,
      }));
    }
    const types = { explain: null, check_answer: ['E05'], grade_speech: ['E11'] }[feature];
    if (types === undefined) return [];
    const rows = await this.ds.query(
      `SELECT DISTINCT ON (a."exerciseId", a."answerText") a."exerciseId", a."answerText",
         s.exercises, c."toLang" FROM answer_events a
       JOIN learn_sessions s ON s.id = a."sessionId" JOIN learn_courses c ON c.id = s."courseId"
       WHERE NOT a.correct AND NOT a."isSkipped" AND a."answerText" IS NOT NULL
         AND ($2::text[] IS NULL OR a."exerciseType" = ANY($2)) LIMIT $1`,
      [take, types],
    );
    return rows.map((row: any) => {
      const exercise = row.exercises.find((item: Exercise) => item.id === row.exerciseId);
      const accepted = exercise?.payload.acceptedAnswers || exercise?.payload.sampleAnswers || [];
      return {
        language: LANGUAGE_NAME[row.toLang],
        question: questionText(exercise),
        correct: correctAnswerText(exercise),
        accepted: accepted.join(' | '),
        samples: accepted.join(' | '),
        answer: row.answerText,
      };
    });
  }

  async test(id: string, count: number | undefined) {
    const row = await this.version(id);
    if (!this.ai.available) throw new BusinessException('Chưa cấu hình khóa AI');
    const samples = await this.samples(
      row.feature,
      Math.min(Math.max(Number(count) || 5, 1), MAX_SAMPLES),
    );
    if (!samples.length) {
      throw new BusinessException('Chưa có bài làm thật nào để chạy thử lời nhắc này');
    }
    const results: Record<string, any>[] = [];
    for (let i = 0; i < samples.length; i += PARALLEL) {
      results.push(
        ...(await Promise.all(
          samples.slice(i, i + PARALLEL).map(async values => {
            const started = Date.now();
            const output = await this.ai.json({
              feature: row.feature,
              values,
              maxTokens: 1500,
              prompt: { content: row.content, versionNo: row.versionNo },
            });
            return {
              input: { question: values.question, answer: values.answer },
              output,
              ok: Boolean(output),
              latencyMs: Date.now() - started,
            };
          }),
        )),
      );
    }
    return {
      total: results.length,
      ok: results.filter(item => item.ok).length,
      avgLatencyMs: Math.round(
        results.reduce((sum, item) => sum + item.latencyMs, 0) / results.length,
      ),
      results,
    };
  }
}
