import { randomUUID } from 'crypto';
import {
  CHOICE_TYPES,
  Exercise,
  GRADED_TYPES,
  LISTENING_TYPES,
  SPEAKING_TYPES,
  TILE_TYPES,
} from '../../exercise/core';

export type ItemView = {
  id: string;
  language: string;
  kind: string;
  text: string;
  reading?: string;
  meaningVi: string;
  audioUrl?: string;
};

/** Dạng máy chấm được ngay, dùng cho bài kiểm tra và xếp lớp. */
export const AUTO_TYPES = [...CHOICE_TYPES, ...TILE_TYPES, 'E05', 'E07'];

/** Bỏ qua được mà không tính sai: người học không nghe/nói được lúc này hoặc chưa có dịch vụ chấm. */
export const FREE_SKIP_TYPES = [...LISTENING_TYPES, ...GRADED_TYPES];

export const SKILL_OF: Record<string, string> = {
  E01: 'VOCABULARY',
  E02: 'VOCABULARY',
  E09: 'VOCABULARY',
  E18: 'VOCABULARY',
  E03: 'GRAMMAR',
  E08: 'GRAMMAR',
  E06: 'LISTENING',
  E07: 'LISTENING',
  E14: 'LISTENING',
  E15: 'LISTENING',
  E19: 'LISTENING',
  E10: 'SPEAKING',
  E11: 'SPEAKING',
  E12: 'READING',
  E04: 'READING',
  E13: 'READING',
  E05: 'WRITING',
  E16: 'WRITING',
  E17: 'WRITING',
  E20: 'WRITING',
};

export function sample<T>(items: T[], count: number, random: () => number = Math.random): T[] {
  const pool = [...items];
  const picked: T[] = [];
  while (pool.length && picked.length < count) {
    picked.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  }
  return picked;
}

/** Câu chọn nghĩa sinh từ một mục kiến thức, dùng khi mục đó chưa có câu soạn sẵn. */
export function itemExercise(item: ItemView, others: ItemView[]): Exercise | null {
  const seen = new Set([item.meaningVi.trim().toLowerCase()]);
  const wrong: ItemView[] = [];
  for (const other of sample(others, others.length)) {
    const meaning = other.meaningVi.trim().toLowerCase();
    if (other.id === item.id || other.language !== item.language || seen.has(meaning)) continue;
    seen.add(meaning);
    wrong.push(other);
    if (wrong.length === 3) break;
  }
  if (!wrong.length) return null;
  const lang = item.language as 'en' | 'zh-Hans';
  return {
    id: randomUUID(),
    type: 'E02',
    itemIds: [item.id],
    difficulty: 1,
    payload: {
      prompt: {
        text: item.text,
        lang,
        reading: item.reading,
        audioUrl: item.audioUrl,
        ttsText: item.text,
      },
      options: [item, ...wrong].map((option, i) => ({ key: 'ABCD'[i], text: option.meaningVi })),
      correctKey: 'A',
    },
  };
}

export const isHidden = (type: string, hide: { listening: boolean; speaking: boolean }) =>
  (hide.listening && LISTENING_TYPES.includes(type)) ||
  (hide.speaking && SPEAKING_TYPES.includes(type));

/** Điểm một lượt làm. Câu được phép bỏ qua thì không tính vào tổng. */
export function score(rows: { type: string; correct: boolean; skipped?: boolean }[]): {
  correct: number;
  total: number;
  accuracy: number;
} {
  const counted = rows.filter(row => !(row.skipped && FREE_SKIP_TYPES.includes(row.type)));
  const correct = counted.filter(row => row.correct).length;
  return {
    correct,
    total: counted.length,
    accuracy: counted.length ? Math.round((correct / counted.length) * 100) : 0,
  };
}
