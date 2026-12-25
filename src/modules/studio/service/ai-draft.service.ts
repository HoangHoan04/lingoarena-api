import { HttpStatus, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomUUID } from 'crypto';
import { DataSource, LessThanOrEqual } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { ApiException, BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import {
  AiDraftJobEntity,
  AiUsageLogEntity,
  LearnCourseEntity,
  LearnLessonEntity,
  LearnUnitEntity,
} from '~/entities';
import { EXERCISE_TYPES, templateOf, tokenize, validatePayload } from '../../exercise/core';
import { AiService, LANGUAGE_NAME } from '../../ai/service';
import { baseForms, LexiconService } from '../../lexicon/service';
import { localDate, localTime, startOfLocalDay } from '../../platform/helpers';
import { JobLockService, PlatformService } from '../../platform/service';
import { CourseBuilderService, exerciseTitle } from './course-builder.service';

const MAX_PER_JOB = 40;
const FEATURE = 'draft_exercises';
/** Từ chức năng được dùng tự do ở mọi cấp. */
const COMMON = new Set(
  `a an the i you he she it we they me him her us them my your his its our their this that these those is am are was were be
   do does did have has had can will to of in on at for with and or but not no yes what who where when how please`.split(
    /\s+/,
  ),
);

type DraftItem = {
  id: string;
  type: string;
  title: string;
  subtitle?: string;
  payload: Record<string, any>;
  itemIds: string[];
  warnings: string[];
  discarded: boolean;
  acceptedId?: string;
};

@Injectable()
export class AiDraftService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly ai: AiService,
    private readonly lexicon: LexiconService,
    private readonly builder: CourseBuilderService,
    private readonly locks: JobLockService,
    private readonly platform: PlatformService,
  ) {}

  private jobs() {
    return this.ds.getRepository(AiDraftJobEntity);
  }

  private async context(lessonId: string) {
    const lesson = await this.ds
      .getRepository(LearnLessonEntity)
      .findOneBy({ id: lessonId, isDeleted: false });
    if (!lesson) throw new NotFoundException('Không tìm thấy bài học');
    const [unit, course] = await Promise.all([
      this.ds.getRepository(LearnUnitEntity).findOneBy({ id: lesson.unitId }),
      this.ds.getRepository(LearnCourseEntity).findOneBy({ id: lesson.courseId }),
    ]);
    const items = await this.lexicon.byIds(unit.itemIds);
    return { lesson, unit, course, items: [...items.values()] };
  }

  /** Ước tính theo trung bình các lần chạy thật; chưa có lịch sử hoặc đơn giá thì trả null. */
  async estimate(lessonId: string, count = 10) {
    const { items } = await this.context(lessonId);
    const [average] = await this.ds.query(
      `SELECT avg(cost)::float AS cost FROM (SELECT cost FROM ai_usage_logs
         WHERE feature = $1 AND cost IS NOT NULL AND "isSuccess" ORDER BY "createdAt" DESC LIMIT 50) x`,
      [FEATURE],
    );
    const last = await this.ds
      .getRepository(AiUsageLogEntity)
      .findOne({ where: { feature: FEATURE }, order: { createdAt: 'DESC' } });
    const prompt = await this.ai.activePrompt(FEATURE);
    const calls = Math.max(1, Math.ceil(Number(count) / 5));
    return {
      available: this.ai.available,
      model: last?.model || process.env.OPENAI_MODEL || null,
      promptVersion: prompt.versionNo,
      estimatedCost: average.cost === null ? null : average.cost * calls,
      rules: [
        `Chỉ dùng ${items.length} mục kiến thức của đơn vị và từ chức năng cơ bản`,
        'Mỗi câu có đúng một đáp án đúng',
        'Câu sinh ra là nháp, phải được người duyệt trước khi tới người học',
      ],
    };
  }

  async create(body: Record<string, any>, user: UserDto) {
    if (!this.ai.available) {
      throw new ApiException('Máy chủ chưa cấu hình AI', HttpStatus.SERVICE_UNAVAILABLE, {
        code: 'AI_UNAVAILABLE',
      });
    }
    const { lesson, unit, course, items } = await this.context(body.lessonId);
    if (!items.length) throw new BusinessException('Đơn vị chưa có mục kiến thức để dựa vào');
    const counts: Record<string, number> = {};
    for (const [type, value] of Object.entries(body.counts || {})) {
      const info = EXERCISE_TYPES.find(item => item.code === type);
      const count = Math.floor(Number(value));
      if (!info || !(count > 0)) continue;
      if (!(info.languages as readonly string[]).includes(course.toLang)) {
        throw new BusinessException(`Dạng ${type} không dùng cho khóa này`);
      }
      counts[type] = count;
    }
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    if (!total) throw new BusinessException('Chọn ít nhất một dạng câu');
    if (total > MAX_PER_JOB) throw new BusinessException(`Mỗi lần sinh tối đa ${MAX_PER_JOB} câu`);
    const job = await this.jobs().save(
      this.jobs().create({
        unitId: unit.id,
        lessonId: lesson.id,
        counts,
        note: body.note,
        runAfter: body.runTonight ? tonight() : new Date(),
        createdBy: user.id,
      }),
    );
    if (!body.runTonight) void this.run(job.id);
    return { jobId: job.id, runAfter: job.runAfter };
  }

  async job(id: string) {
    const row = await this.jobs().findOneBy({ id });
    if (!row) throw new NotFoundException('Không tìm thấy lượt sinh nháp');
    const lesson = await this.ds.getRepository(LearnLessonEntity).findOneBy({ id: row.lessonId });
    return {
      id: row.id,
      status: row.status,
      error: row.error || null,
      lessonId: row.lessonId,
      unitId: row.unitId,
      lessonName: lesson?.name,
      counts: row.counts,
      runAfter: row.runAfter,
      items: row.items,
    };
  }

  private toItem(
    type: string,
    payload: any,
    context: Awaited<ReturnType<AiDraftService['context']>>,
  ): DraftItem {
    const words = JSON.stringify(payload).toLowerCase();
    const itemIds = context.items
      .filter(item => words.includes(item.key.toLowerCase()))
      .map(item => item.id);
    const warnings = validatePayload(type, payload).map(issue => issue.message);
    if (!itemIds.length) warnings.push('Không thấy mục kiến thức nào của đơn vị trong câu');
    if (context.course.toLang === 'en') {
      const known = new Set(
        context.items.flatMap(item => tokenize(item.key).map(word => word.toLowerCase())),
      );
      const sentence = [payload?.prompt, ...(payload?.acceptedAnswers || [])]
        .filter(value => typeof value === 'string' && /^[\x20-\x7e’]+$/.test(value))
        .join(' ');
      const strange = [...new Set(sentence.toLowerCase().match(/[a-z']+/g) || [])].filter(
        word =>
          !COMMON.has(word) && !baseForms(word).some(form => known.has(form) || COMMON.has(form)),
      );
      if (strange.length) warnings.push(`Từ ngoài đơn vị: ${strange.slice(0, 5).join(', ')}`);
    }
    return {
      id: randomUUID(),
      type,
      title: exerciseTitle(type, payload || {}),
      subtitle: EXERCISE_TYPES.find(item => item.code === type)?.name,
      payload,
      itemIds,
      warnings,
      discarded: false,
    };
  }

  private async draft(
    type: string,
    count: number,
    note: string | undefined,
    context: Awaited<ReturnType<AiDraftService['context']>>,
  ): Promise<DraftItem[]> {
    const { unit, lesson, course, items } = context;
    const result = await this.ai.json({
      feature: FEATURE,
      maxTokens: Math.min(4000, 500 + count * 350),
      temperature: 0.6,
      timeoutMs: 90000,
      values: {
        language: LANGUAGE_NAME[course.toLang],
        unit: `${unit.name}. ${unit.canDo || ''}`,
        lesson: lesson.name,
        items: items.map(item => `${item.key} (${item.meaningVi})`).join('; '),
        type: `${type} ${EXERCISE_TYPES.find(item => item.code === type).name}`,
        count,
        template: JSON.stringify(templateOf(type, course.toLang)),
        note,
      },
    });
    const list = Array.isArray(result?.items) ? result.items : [];
    return list
      .filter((payload: any) => payload && typeof payload === 'object')
      .slice(0, count)
      .map((payload: any) => this.toItem(type, payload, context));
  }

  async run(id: string) {
    const claimed = await this.jobs().update(
      { id, status: 'QUEUED' },
      { status: 'RUNNING', updatedAt: new Date() },
    );
    if (!claimed.affected) return;
    const job = await this.jobs().findOneBy({ id });
    try {
      const context = await this.context(job.lessonId);
      const items: DraftItem[] = [];
      for (const [type, count] of Object.entries(job.counts)) {
        items.push(...(await this.draft(type, count, job.note, context)));
        await this.jobs().update({ id }, { items: items as any });
      }
      if (!items.length) throw new Error('AI không trả về câu nào dùng được');
      await this.jobs().update({ id }, { status: 'DONE' });
    } catch (error: any) {
      await this.jobs().update(
        { id },
        { status: 'FAILED', error: String(error?.message || error).slice(0, 500) },
      );
    }
    if (job.runAfter > job.createdAt && job.createdBy) {
      await this.platform.notify(
        job.createdBy,
        'ai_draft',
        'Bản nháp AI đã xong',
        'Mở trình soạn khóa để xem và chọn câu.',
      );
    }
  }

  @Cron('* * * * *')
  tick() {
    return this.locks.run('ai-draft', async () => {
      // Tiến trình bị tắt giữa chừng thì cho chạy lại.
      await this.ds.query(
        `UPDATE ai_draft_jobs SET status = 'QUEUED' WHERE status = 'RUNNING' AND "updatedAt" < now() - interval '15 minutes'`,
      );
      const rows = await this.jobs().find({
        where: { status: 'QUEUED', runAfter: LessThanOrEqual(new Date()) },
        order: { createdAt: 'ASC' },
        take: 5,
      });
      for (const row of rows) await this.run(row.id);
    });
  }

  async accept(id: string, itemIds: string[], user: UserDto) {
    const job = await this.jobs().findOneBy({ id });
    if (!job) throw new NotFoundException('Không tìm thấy lượt sinh nháp');
    const items = job.items as DraftItem[];
    const chosen = items.filter(
      item => itemIds?.includes(item.id) && !item.discarded && !item.acceptedId,
    );
    if (!chosen.length) throw new BusinessException('Chưa chọn câu nào');
    const failed: { id: string; message: string }[] = [];
    for (const item of chosen) {
      try {
        const saved = await this.builder.saveExercise(
          {
            lessonId: job.lessonId,
            type: item.type,
            payload: item.payload,
            itemIds: item.itemIds,
            source: 'AI',
          },
          user,
        );
        item.acceptedId = saved.id;
      } catch (error: any) {
        failed.push({ id: item.id, message: error?.message || 'Câu chưa hợp lệ' });
      }
    }
    await this.jobs().update({ id }, { items: items as any });
    return { accepted: chosen.length - failed.length, failed };
  }

  private async byItem(itemId: string) {
    const [row] = await this.ds.query(
      'SELECT id FROM ai_draft_jobs WHERE items @> $1::jsonb LIMIT 1',
      [JSON.stringify([{ id: itemId }])],
    );
    if (!row) throw new NotFoundException('Không tìm thấy câu nháp');
    const job = await this.jobs().findOneBy({ id: row.id });
    const items = job.items as DraftItem[];
    return { job, items, index: items.findIndex(item => item.id === itemId) };
  }

  async regenerate(itemId: string) {
    const { job, items, index } = await this.byItem(itemId);
    const old = items[index];
    const note = `${job.note || ''} Tránh lặp lại câu: ${old.title}`;
    const [fresh] = await this.draft(old.type, 1, note, await this.context(job.lessonId));
    if (!fresh) throw new BusinessException('AI chưa tạo được câu khác, bạn thử lại nhé');
    items[index] = { ...fresh, id: old.id };
    await this.jobs().update({ id: job.id }, { items: items as any });
    return items[index];
  }

  async discard(itemId: string) {
    const { job, items, index } = await this.byItem(itemId);
    items[index].discarded = true;
    await this.jobs().update({ id: job.id }, { items: items as any });
  }
}

/** 23 giờ đêm nay theo giờ Việt Nam; đã quá 23 giờ thì chạy ngay. */
function tonight(): Date {
  const now = new Date();
  if (localTime(now) >= '23:00') return now;
  return new Date(startOfLocalDay(localDate(now)).getTime() + 23 * 3600000);
}
