export type Criterion = { code: string; name: string };
type Highlight = { text: string; type: 'FIX' | 'GOOD'; suggestion?: string; note: string };
export type WritingResult = {
  overall: number;
  scaleMax: number;
  criteria: (Criterion & { score: number; comment?: string })[];
  highlights: Highlight[];
  priorities: { title: string; note: string }[];
  summary: string;
};

/** Lọc kết quả AI: điểm trong thang, trích dẫn phải có thật trong bài. */
export function readWritingResult(
  raw: any,
  input: { criteria: Criterion[]; scaleMax: number; content: string },
): WritingResult | null {
  const { scaleMax, content } = input;
  const clamp = (value: unknown) => {
    const score = Number(value);
    if (value === null || value === undefined || !Number.isFinite(score)) return null;
    return Math.round(Math.min(scaleMax, Math.max(0, score)) * 2) / 2;
  };
  const criteria = input.criteria
    .map(item => {
      const found = (Array.isArray(raw.criteria) ? raw.criteria : []).find(
        (row: any) => row?.code === item.code,
      );
      return {
        code: item.code,
        name: item.name,
        score: clamp(found?.score),
        comment: found?.comment ? String(found.comment) : undefined,
      };
    })
    .filter(item => item.score !== null);
  const average = criteria.length
    ? criteria.reduce((sum, item) => sum + item.score, 0) / criteria.length
    : null;
  const overall = clamp(raw.overall ?? average);
  if (overall === null) return null;
  return {
    overall,
    scaleMax,
    criteria,
    highlights: (Array.isArray(raw.highlights) ? raw.highlights : [])
      .filter((item: any) => item?.text && content.includes(item.text))
      .slice(0, 8)
      .map((item: any) => ({
        text: String(item.text),
        type: item.type === 'GOOD' ? 'GOOD' : 'FIX',
        suggestion: item.suggestion ? String(item.suggestion) : undefined,
        note: String(item.note || ''),
      })),
    priorities: (Array.isArray(raw.priorities) ? raw.priorities : [])
      .filter((item: any) => item?.title)
      .slice(0, 3)
      .map((item: any) => ({ title: String(item.title), note: String(item.note || '') })),
    summary: String(raw.summary || ''),
  };
}
