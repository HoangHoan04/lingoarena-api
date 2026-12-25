import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { DATA_SOURCE } from '~/common/constants/typeorm';
import { ApiException, BusinessException } from '~/common/systems/exceptions';
import { AiExplanationEntity } from '~/entities';
import {
  answerText,
  correctAnswerText,
  Exercise,
  gradeAnswer,
  GRADED_TYPES,
  normalizeText,
} from '../../exercise/core';
import { SessionService } from '../../learn/service';
import { questionText } from '../../learn/service/session.service';
import { QuotaService } from '../../platform/service';
import { ExplainExerciseDto, GradeExerciseDto, SentenceCheckDto } from '../dto';
import { AiService, LANGUAGE_NAME } from './ai.service';
import { compareTranscript, PronResult } from './pronunciation.rules';
import { PronunciationService } from './pronunciation.service';
import { countWords, WritingService } from './writing.service';

/** Mỗi câu trong một phiên chỉ được gọi dịch vụ chấm tối đa chừng này lần. */
const MAX_GRADES_PER_EXERCISE = 5;

type GradeView = {
  correct: boolean;
  score?: number;
  feedback?: string;
  corrections?: { wrong: string; right: string; note: string }[];
  pronunciation?: PronResult;
  method: 'match' | 'ai' | 'azure' | 'transcript';
  available: boolean;
  transcript?: string;
};

@Injectable()
export class ExerciseAiService {
  constructor(
    @Inject(DATA_SOURCE) private readonly ds: DataSource,
    private readonly ai: AiService,
    private readonly sessions: SessionService,
    private readonly pronunciation: PronunciationService,
    private readonly writing: WritingService,
    private readonly quota: QuotaService,
  ) {}

  private langOf(exercise: Exercise): string {
    const { payload } = exercise;
    if (payload.targetLang && payload.targetLang !== 'vi') return payload.targetLang;
    const texts = [payload.prompt, ...(payload.lines || []), ...(payload.dialogue || [])];
    return texts.find((item: any) => item?.lang && item.lang !== 'vi')?.lang || 'en';
  }

  async grade(userId: string, exerciseId: string, dto: GradeExerciseDto) {
    const { session, exercise } = await this.sessions.exerciseOf(userId, dto.sessionId, exerciseId);
    const previous = Object.entries(session.grades || {}).filter(
      ([, grade]) => (grade as any).exerciseId === exerciseId,
    );
    const text = dto.text === undefined ? undefined : normalizeText(dto.text);
    const same = previous.find(([, grade]) => text !== undefined && (grade as any).text === text);
    if (same) return { gradeId: same[0], ...(same[1] as any).view };
    if (previous.length >= MAX_GRADES_PER_EXERCISE) {
      const [gradeId, grade] = previous[previous.length - 1];
      return { gradeId, ...(grade as any).view };
    }
    const lang = await this.languageOf(session.courseId, exercise);
    const view = await this.evaluate(userId, exercise, lang, dto);
    const gradeId = randomUUID();
    if (view.available) {
      await this.sessions.saveGrade(session.id, gradeId, {
        exerciseId,
        correct: view.correct,
        score: view.score,
        text,
        view,
      });
    }
    return { gradeId, ...view };
  }

  private async languageOf(courseId: string | undefined, exercise: Exercise): Promise<string> {
    if (!courseId) return this.langOf(exercise);
    const [course] = await this.ds.query('SELECT "toLang" FROM learn_courses WHERE id = $1', [
      courseId,
    ]);
    return course?.toLang || this.langOf(exercise);
  }

  private async evaluate(
    userId: string,
    exercise: Exercise,
    lang: string,
    dto: GradeExerciseDto,
  ): Promise<GradeView> {
    if (exercise.type === 'E05') return this.gradeTyped(userId, exercise, dto.text || '');
    if (exercise.type === 'E10') {
      const target = exercise.payload.prompt.text;
      const passScore = exercise.payload.passScore || 60;
      const result = await this.pronunciation.evaluate(userId, target, lang, dto, passScore);
      return {
        correct: Boolean(result.passed),
        score: result.score,
        pronunciation: result,
        method: result.method === 'azure' ? 'azure' : 'transcript',
        available: result.available,
      };
    }
    if (exercise.type === 'E11') return this.gradeSpoken(userId, exercise, lang, dto);
    if (exercise.type === 'E20') return this.gradeShortWriting(userId, exercise, lang, dto.text);
    throw new BusinessException(
      `Dạng ${exercise.type} được chấm ngay trên máy, không cần gọi chấm (chỉ E05, ${GRADED_TYPES.join(', ')})`,
    );
  }

  private async gradeTyped(userId: string, exercise: Exercise, text: string): Promise<GradeView> {
    const { payload } = exercise;
    const local = gradeAnswer(exercise, { text });
    if (local.correct || !local.canAskAi || !text.trim()) {
      return { correct: local.correct, method: 'match', available: true };
    }
    const result = await this.ai.json({
      feature: 'check_answer',
      userId,
      values: {
        language: LANGUAGE_NAME[payload.targetLang] || 'tiếng Việt',
        question: payload.prompt.text,
        accepted: (payload.acceptedAnswers || []).join(' | '),
        answer: text,
      },
    });
    if (!result) return { correct: false, method: 'match', available: true };
    return {
      correct: result.correct === true,
      feedback: result.feedback,
      corrections: cleanCorrections(result.corrections),
      method: 'ai',
      available: true,
    };
  }

  private async gradeSpoken(
    userId: string,
    exercise: Exercise,
    lang: string,
    dto: GradeExerciseDto,
  ): Promise<GradeView> {
    const transcript = await this.pronunciation.transcribe(userId, lang, dto);
    if (transcript === null) return { correct: false, method: 'transcript', available: false };
    const heard = Boolean(normalizeText(transcript));
    const base = {
      transcript,
      pronunciation: { available: true, method: 'transcript', heard } as PronResult,
    };
    if (!heard) {
      return { ...base, correct: false, score: 0, method: 'transcript', available: true };
    }
    const samples: string[] = exercise.payload.sampleAnswers || [];
    const result = await this.ai.json({
      feature: 'grade_speech',
      userId,
      values: {
        language: LANGUAGE_NAME[lang],
        question: exercise.payload.prompt.text,
        samples: samples.join(' | '),
        answer: transcript,
      },
    });
    if (result) {
      return {
        ...base,
        correct: result.correct === true,
        score: clampScore(result.score, 100),
        feedback: result.feedback,
        corrections: cleanCorrections(result.corrections),
        method: 'ai',
        available: true,
      };
    }
    const score = Math.max(
      0,
      ...samples.map(item => compareTranscript(item, transcript).score || 0),
    );
    return { ...base, correct: score >= 60, score, method: 'transcript', available: true };
  }

  private async gradeShortWriting(
    userId: string,
    exercise: Exercise,
    lang: string,
    text = '',
  ): Promise<GradeView> {
    const { minWords, points, prompt } = exercise.payload;
    const words = countWords(text, lang);
    if (minWords && words < minWords) {
      return {
        correct: false,
        method: 'match',
        available: true,
        score: 0,
        feedback: `Bài mới có ${words} từ, cần ít nhất ${minWords}.`,
      };
    }
    const result = await this.writing.evaluate({
      userId,
      language: lang,
      question: [prompt.text, ...(points || [])].join('\n- '),
      content: text,
      scaleMax: 10,
      criteria: [
        { code: 'TASK', name: 'Đúng yêu cầu' },
        { code: 'GRAMMAR', name: 'Ngữ pháp và từ vựng' },
      ],
    });
    if (!result) return { correct: false, method: 'ai', available: false };
    const score = Math.round(result.overall * 10);
    return {
      correct: score >= 60,
      score,
      feedback: result.summary,
      corrections: result.highlights
        .filter(item => item.type === 'FIX' && item.suggestion)
        .map(item => ({ wrong: item.text, right: item.suggestion, note: item.note })),
      method: 'ai',
      available: true,
    };
  }

  async explain(userId: string, exerciseId: string, dto: ExplainExerciseDto) {
    const { session, exercise } = await this.sessions.exerciseOf(userId, dto.sessionId, exerciseId);
    const lang = await this.languageOf(session.courseId, exercise);
    const question = questionText(exercise);
    const correct = correctAnswerText(exercise);
    const answer = answerText(exercise, dto.answer) || '';
    const cacheKey = createHash('sha256')
      .update([exercise.type, question, correct, normalizeText(answer)].join('\u0001'))
      .digest('hex');
    const repo = this.ds.getRepository(AiExplanationEntity);
    const cached = dto.question ? null : await repo.findOneBy({ cacheKey });
    if (cached) {
      await this.ai.logCacheHit('explain', userId);
      const { used, limit } = await this.quota.usage(userId, 'aiExplain');
      return {
        ...cached.content,
        cached: true,
        remaining: limit === null ? null : Math.max(0, limit - used),
        source: 'ai',
      };
    }
    if (this.ai.available) {
      const remaining = await this.quota.consume(userId, 'aiExplain');
      const content = await this.ai
        .json({
          feature: 'explain',
          userId,
          values: {
            language: LANGUAGE_NAME[lang],
            question,
            correct,
            answer: answer || '(bỏ trống)',
            userQuestion: dto.question,
          },
        })
        .catch(() => null);
      if (typeof content?.explanation === 'string') {
        const value = {
          explanation: content.explanation,
          examples: (Array.isArray(content.examples) ? content.examples : [])
            .filter((item: any) => item?.text)
            .slice(0, 2),
          followUps: (Array.isArray(content.followUps) ? content.followUps : [])
            .map(String)
            .slice(0, 3),
        };
        if (!dto.question) {
          await repo
            .createQueryBuilder()
            .insert()
            .values({ cacheKey, exerciseId, content: value })
            .orIgnore()
            .execute();
        }
        return { ...value, cached: false, remaining, source: 'ai' };
      }
      await this.quota.refund(userId, 'aiExplain');
    }
    if (exercise.payload.explanation) {
      return {
        explanation: exercise.payload.explanation,
        followUps: [],
        cached: false,
        remaining: null,
        source: 'editor',
      };
    }
    throw new ApiException(
      'AI giải thích đang không dùng được, bạn thử lại sau nhé',
      HttpStatus.SERVICE_UNAVAILABLE,
      { code: 'AI_UNAVAILABLE' },
    );
  }

  async checkSentence(userId: string, dto: SentenceCheckDto) {
    const sample = dto.sample || [];
    if (sample.some(item => normalizeText(item) === normalizeText(dto.answer))) {
      return { correct: true, feedback: '', suggestions: [], available: true };
    }
    if (!this.ai.available)
      return { correct: false, feedback: '', suggestions: sample, available: false };
    await this.quota.consume(userId, 'aiMessages');
    const result = await this.ai
      .json({
        feature: 'check_answer',
        userId,
        values: {
          language: LANGUAGE_NAME[dto.language],
          question: dto.source,
          accepted: sample.join(' | '),
          answer: dto.answer,
        },
      })
      .catch(() => null);
    if (!result) {
      await this.quota.refund(userId, 'aiMessages');
      return { correct: false, feedback: '', suggestions: sample, available: false };
    }
    return {
      correct: result.correct === true,
      feedback: String(result.feedback || ''),
      suggestions: Array.isArray(result.suggestions) ? result.suggestions.map(String) : sample,
      corrections: cleanCorrections(result.corrections),
      available: true,
    };
  }
}

const clampScore = (value: unknown, max: number) => {
  const score = Number(value);
  return Number.isFinite(score) ? Math.min(max, Math.max(0, Math.round(score))) : undefined;
};

export function cleanCorrections(value: unknown) {
  return (Array.isArray(value) ? value : [])
    .filter(item => item?.wrong && item?.right)
    .slice(0, 8)
    .map(item => ({
      wrong: String(item.wrong),
      right: String(item.right),
      note: String(item.note || ''),
    }));
}
