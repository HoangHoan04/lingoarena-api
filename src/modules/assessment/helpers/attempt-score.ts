/** Đổi điểm trên thang rubric sang điểm của câu, để cộng được với các câu chấm tự động. */
export function rubricToPoints(score: number, scale: number, points: number): number {
  if (!(scale > 0)) return 0;
  return Math.round((clamp(score, scale) / scale) * points * 100) / 100;
}

export function clamp(score: number, max: number): number {
  return Math.min(Math.max(Number(score) || 0, 0), max);
}

/**
 * Bảng đổi số câu đúng sang điểm của từng phần, lưu ở `exam_types.scoreSchema`. Khóa của `sections`
 * là mã node kỹ năng. `marks` gồm các cặp [số câu đúng tối thiểu, điểm].
 */
export type ScoreSchema = {
  sourceUrl?: string;
  isApproximate?: boolean;
  sections?: Record<string, { questionCount: number; marks: [number, number][] }>;
};

export type SectionScore = {
  skillCode: string;
  correct: number;
  total: number;
  /** Mức cao nhất đã đạt đủ số câu; null khi dưới mức thấp nhất mà nguồn công bố. */
  score: number | null;
  nextScore: number | null;
  nextCorrect: number | null;
  isApproximate: boolean;
  sourceUrl: string | null;
};

/** Trả null khi không có bảng, hoặc phần thi không đủ số câu như đề thật nên không so được. */
export function convertSection(
  schema: ScoreSchema | null | undefined,
  skillCode: string,
  correct: number,
  total: number,
): SectionScore | null {
  const table = schema?.sections?.[skillCode];
  if (!table?.marks?.length || table.questionCount !== total) return null;
  const marks = [...table.marks].sort((a, b) => a[0] - b[0]);
  const reached = marks.filter(([need]) => correct >= need).pop();
  const next = marks.find(([need]) => correct < need);
  return {
    skillCode,
    correct,
    total,
    score: reached ? reached[1] : null,
    nextScore: next ? next[1] : null,
    nextCorrect: next ? next[0] : null,
    isApproximate: schema.isApproximate !== false,
    sourceUrl: schema.sourceUrl || null,
  };
}
