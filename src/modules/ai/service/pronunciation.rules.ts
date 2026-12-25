import { hasHan, normalizeText } from '../../exercise/core';

export type WordResult = {
  word: string;
  score?: number;
  status: 'GOOD' | 'CLOSE' | 'BAD';
  phonemes?: { symbol: string; score: number }[];
  tone?: { expected: string; heard?: string; score?: number };
  tip?: string;
};
export type PronResult = {
  available: boolean;
  method: 'azure' | 'transcript' | 'none';
  heard: boolean;
  score?: number;
  fluency?: number;
  passed?: boolean;
  transcript?: string;
  words?: WordResult[];
};

const units = (text: string) => {
  const clean = normalizeText(text);
  return hasHan(clean) ? [...clean] : clean.split(' ').filter(Boolean);
};

export const statusOf = (score: number): WordResult['status'] =>
  score >= 80 ? 'GOOD' : score >= 60 ? 'CLOSE' : 'BAD';

/**
 * So bản chép lời với câu mẫu theo dãy con chung dài nhất. Chỉ biết từ nào nghe ra được,
 * nên không trả điểm từng âm hay thanh điệu.
 */
export function compareTranscript(target: string, transcript: string, passScore = 60): PronResult {
  const expected = units(target);
  const heard = units(transcript);
  if (!heard.length) return { available: true, method: 'transcript', heard: false };
  const table = Array.from({ length: expected.length + 1 }, () =>
    new Array(heard.length + 1).fill(0),
  );
  for (let i = expected.length - 1; i >= 0; i--) {
    for (let j = heard.length - 1; j >= 0; j--) {
      table[i][j] =
        expected[i] === heard[j]
          ? table[i + 1][j + 1] + 1
          : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const matched = new Set<number>();
  for (let i = 0, j = 0; i < expected.length && j < heard.length;) {
    if (expected[i] === heard[j]) {
      matched.add(i);
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  const score = Math.round((100 * matched.size) / Math.max(1, expected.length));
  return {
    available: true,
    method: 'transcript',
    heard: true,
    score,
    passed: score >= passScore,
    transcript,
    words: expected.map((word, i) => ({ word, status: matched.has(i) ? 'GOOD' : 'BAD' })),
  };
}

/** Đọc kết quả Pronunciation Assessment của Azure (định dạng Detailed). */
export function readAzure(payload: any, passScore = 60): PronResult {
  const best = payload?.NBest?.[0];
  if (payload?.RecognitionStatus !== 'Success' || !best) {
    return { available: true, method: 'azure', heard: false };
  }
  const read = (node: any, key: string) => node?.PronunciationAssessment?.[key] ?? node?.[key];
  const score = Math.round(Number(read(best, 'PronScore') ?? read(best, 'AccuracyScore') ?? 0));
  const words: WordResult[] = (best.Words || [])
    .filter((word: any) => read(word, 'ErrorType') !== 'Insertion')
    .map((word: any) => {
      const wordScore = Math.round(Number(read(word, 'AccuracyScore') ?? 0));
      const phonemes = (word.Phonemes || [])
        .map((item: any) => ({
          symbol: item.Phoneme,
          score: Math.round(Number(read(item, 'AccuracyScore') ?? 0)),
        }))
        .filter((item: any) => item.symbol);
      return {
        word: word.Word,
        score: wordScore,
        status: read(word, 'ErrorType') === 'Omission' ? 'BAD' : statusOf(wordScore),
        phonemes: phonemes.length ? phonemes : undefined,
      };
    });
  return {
    available: true,
    method: 'azure',
    heard: true,
    score,
    fluency: Math.round(Number(read(best, 'FluencyScore') ?? 0)),
    passed: score >= passScore,
    transcript: best.Display || best.Lexical || payload.DisplayText,
    words,
  };
}
