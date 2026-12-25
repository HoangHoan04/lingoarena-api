import { isTypo, normalizeText, samePinyin } from './text';
import { Answer, CHOICE_TYPES, Exercise, Grade, GRADED_TYPES, TILE_TYPES } from './types';

function matchesAny(text: string, accepted: string[]): boolean {
  const value = normalizeText(text);
  if (!value) return false;
  return accepted.some(item => normalizeText(item) === value || samePinyin(item, text));
}

/**
 * Chấm một câu. `externalGrade` là kết quả chấm giọng nói, bài viết hoặc AI đã lưu ở server;
 * câu E10, E11, E20 bắt buộc có, câu E05 chỉ dùng khi so khớp không ra.
 */
export function gradeAnswer(
  exercise: Pick<Exercise, 'type' | 'payload'>,
  answer: Answer | null | undefined,
  externalGrade?: { correct: boolean } | null,
): Grade {
  const { type, payload } = exercise;
  if (!answer || answer.skipped) return { correct: false, skipped: Boolean(answer?.skipped) };

  if (GRADED_TYPES.includes(type)) return { correct: Boolean(externalGrade?.correct) };

  if (type === 'E08' && payload.mode === 'type') {
    return { correct: matchesAny(answer.text || '', payload.acceptedAnswers || []) };
  }
  if (CHOICE_TYPES.includes(type)) {
    return { correct: Boolean(answer.key) && answer.key === payload.correctKey };
  }
  if (TILE_TYPES.includes(type)) {
    const text = (answer.tiles || []).join(payload.joiner ?? ' ');
    return { correct: matchesAny(text, payload.acceptedAnswers || []) };
  }
  if (type === 'E05' || type === 'E07') {
    const accepted: string[] = payload.acceptedAnswers || [];
    if (matchesAny(answer.text || '', accepted)) return { correct: true };
    const value = normalizeText(answer.text);
    if (payload.allowTypo !== false && accepted.some(item => isTypo(value, normalizeText(item)))) {
      return { correct: true, typo: true };
    }
    if (externalGrade?.correct) return { correct: true };
    return { correct: false, canAskAi: type === 'E05' && Boolean(payload.aiFallback) };
  }
  if (type === 'E09') {
    const allowed = Math.floor((payload.pairs || []).length / 3);
    return { correct: !answer.timedOut && Number(answer.mistakes || 0) <= allowed };
  }
  if (type === 'E13') {
    const questions: { correctKey: string }[] = payload.questions || [];
    const right = questions.filter((q, i) => answer.keys?.[i] === q.correctKey).length;
    return { correct: right === questions.length };
  }
  if (type === 'E16') {
    return { correct: Boolean(answer.completed) && Number(answer.mistakes || 0) <= 3 };
  }
  return { correct: false };
}

const optionText = (payload: Record<string, any>, key?: string) => {
  const option = (payload.options || []).find((item: any) => item.key === key);
  return option ? option.text || option.reading || option.icon || option.key : undefined;
};

/** Đáp án đúng dạng chữ, dùng cho màn xem lại và cho AI giải thích. */
export function correctAnswerText(exercise: Pick<Exercise, 'type' | 'payload'>): string {
  const { type, payload } = exercise;
  if (payload.correctKey) return optionText(payload, payload.correctKey) || '';
  if (payload.acceptedAnswers?.length) return payload.acceptedAnswers[0];
  if (type === 'E09') {
    return (payload.pairs || []).map((p: any) => `${p.left} = ${p.right}`).join('; ');
  }
  if (type === 'E13') {
    return (payload.questions || [])
      .map((q: any) => q.options.find((o: any) => o.key === q.correctKey)?.text)
      .join('; ');
  }
  if (type === 'E16') return payload.char;
  if (type === 'E10') return payload.prompt?.text || '';
  return payload.sampleAnswers?.[0] || '';
}

export function answerText(
  exercise: Pick<Exercise, 'type' | 'payload'>,
  answer?: Answer | null,
): string | undefined {
  if (!answer || answer.skipped) return undefined;
  if (answer.key) return optionText(exercise.payload, answer.key);
  if (answer.tiles) return answer.tiles.join(exercise.payload.joiner ?? ' ');
  if (answer.text !== undefined) return answer.text;
  if (answer.keys) {
    return (exercise.payload.questions || [])
      .map((q: any, i: number) => q.options.find((o: any) => o.key === answer.keys?.[i])?.text)
      .filter(Boolean)
      .join('; ');
  }
  return undefined;
}
