import { Card, createEmptyCard, fsrs, generatorParameters, Rating, State } from 'ts-fsrs';
import { MemoryCardEntity } from '~/entities';
import { RECOGNITION_TYPES, SPEAKING_TYPES } from '../../exercise/core';

export type RatingCode = 'AGAIN' | 'HARD' | 'GOOD' | 'EASY';
export const RATINGS: RatingCode[] = ['AGAIN', 'HARD', 'GOOD', 'EASY'];
const GRADE = {
  AGAIN: Rating.Again,
  HARD: Rating.Hard,
  GOOD: Rating.Good,
  EASY: Rating.Easy,
} as const;

const scheduler = fsrs(generatorParameters({ request_retention: 0.9, enable_fuzz: true }));

type Schedule = Pick<
  MemoryCardEntity,
  | 'due'
  | 'stability'
  | 'difficulty'
  | 'state'
  | 'reps'
  | 'lapses'
  | 'scheduledDays'
  | 'learningSteps'
  | 'lastReviewedAt'
>;

function toCard(row: Partial<Schedule>, now: Date): Card {
  const empty = createEmptyCard(now);
  if (!row.reps) return empty;
  return {
    ...empty,
    due: new Date(row.due),
    stability: Number(row.stability),
    difficulty: Number(row.difficulty),
    state: row.state as State,
    reps: row.reps,
    lapses: row.lapses,
    scheduled_days: row.scheduledDays,
    learning_steps: row.learningSteps,
    last_review: row.lastReviewedAt ? new Date(row.lastReviewedAt) : undefined,
  };
}

export function schedule(row: Partial<Schedule>, rating: RatingCode, now = new Date()): Schedule {
  const { card } = scheduler.next(toCard(row, now), now, GRADE[rating]);
  return {
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    state: card.state,
    reps: card.reps,
    lapses: card.lapses,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    lastReviewedAt: now,
  };
}

/** Xác suất còn nhớ lúc này, 0..100. */
export function memoryPercent(row: Partial<Schedule>, now = new Date()): number {
  if (!row.reps) return 0;
  return Math.round(scheduler.get_retrievability(toCard(row, now), now, false) * 100);
}

export function intervals(row: Partial<Schedule>, now = new Date()): Record<RatingCode, string> {
  return Object.fromEntries(
    RATINGS.map(code => [code, describe(schedule(row, code, now).due.getTime() - now.getTime())]),
  ) as Record<RatingCode, string>;
}

export function describe(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60000));
  if (minutes < 60) return `${minutes} phút`;
  if (minutes < 60 * 24) return `${Math.round(minutes / 60)} giờ`;
  const days = Math.round(minutes / 1440);
  if (days < 30) return `${days} ngày`;
  if (days < 365) return `${Math.round(days / 30)} tháng`;
  return `${(days / 365).toFixed(1).replace('.0', '').replace('.', ',')} năm`;
}

/** Thời gian coi là chậm hoặc nhanh cho một câu, theo loại thao tác. */
const PACE: Record<string, { slow: number; fast: number }> = {
  E05: { slow: 45000, fast: 9000 },
  E07: { slow: 45000, fast: 9000 },
  E03: { slow: 40000, fast: 8000 },
  E04: { slow: 40000, fast: 8000 },
  E16: { slow: 60000, fast: 8000 },
};

/**
 * Quy kết quả làm bài sang đánh giá FSRS: sai → Again; đúng nhưng dùng gợi ý hoặc quá chậm → Hard;
 * đúng → Good; tự nhớ ra rất nhanh → Easy. Câu chỉ cần nhận ra đáp án không bao giờ là Easy.
 */
export function ratingFromAnswer(input: {
  type: string;
  correct: boolean;
  hintUsed?: boolean;
  durationMs?: number;
}): RatingCode {
  if (!input.correct) return 'AGAIN';
  const pace = PACE[input.type] || { slow: 25000, fast: 3000 };
  const duration = input.durationMs || 0;
  if (input.hintUsed || duration > pace.slow) return 'HARD';
  const recognition = RECOGNITION_TYPES.includes(input.type) || SPEAKING_TYPES.includes(input.type);
  return !recognition && duration > 0 && duration < pace.fast ? 'EASY' : 'GOOD';
}

export function cardTypeOf(type: string): string {
  if (['E06', 'E07', 'E14', 'E15'].includes(type)) return 'LISTENING';
  if (['E16', 'E17', 'E18'].includes(type)) return 'WRITING';
  if (['E03', 'E05', 'E08', 'E10', 'E11', 'E20'].includes(type)) return 'RECALL';
  return 'RECOGNITION';
}
