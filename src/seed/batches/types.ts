import { SeedUnit } from '../content/types';

export type VocabularyRow = {
  headword: string;
  partOfSpeech: string;
  cefrLevel: string;
  meaningVi: string;
  ipaUs?: string;
  examples?: { sentence: string; translation: string }[];
  collocations?: { collocation: string; meaningVi: string }[];
};
export type DeckRow = {
  slug: string;
  title: string;
  titleEn?: string;
  description?: string;
  cefrLevel?: string;
  /** [từ, từ loại] */
  words: [string, string][];
};
export type GrammarRow = {
  slug: string;
  title: string;
  titleEn: string;
  description: string;
  cefrLevel: string;
  sortOrder: number;
  structures: {
    title: string;
    formula: string;
    meaningVi: string;
    usageContent: string;
    commonMistakes?: string;
    examples: {
      sentence: string;
      translation: string;
      explanation?: string;
      isNegativeExample?: boolean;
    }[];
  }[];
};
export type StoryRow = {
  title: string;
  titleVi: string;
  level: string;
  icon: string;
  minutes: number;
  credit?: string;
  sourceUrl?: string;
  /** Từ mới của truyện, phải có trong từ điển. */
  words: string[];
  pages: { imageUrl?: string; sentences: { text: string; translation: string }[] }[];
  questions: { question: string; options: { text: string; correct: boolean }[] }[];
};

export type ExamPartRow = {
  code: string;
  name: string;
  nameEn: string;
  partNumber: number;
  questionCount: number;
  instructions: string;
};
/** Một đề. Câu trong đề đánh số liên tục theo thứ tự nhóm. */
export type ExamRow = {
  slug: string;
  title: string;
  description: string;
  cefrLevel: string;
  durationSeconds: number;
  groups: {
    part: string;
    cefrLevel: string;
    /** Không có đoạn đọc thì các câu trong nhóm là câu lẻ. */
    title?: string;
    summaryVi?: string;
    passage?: string;
    questions: { prompt: string; options: string[]; answer: number; explanation: string }[];
  }[];
};

type Base<K extends string, T> = {
  code: string;
  kind: K;
  title: string;
  level: string;
  source: string;
  license: string;
  items: T[];
};
export type UnitBatch = Base<'unit', SeedUnit> & {
  course: string;
  section: { name: string; description: string };
};
export type ExamBatch = Base<'exam', ExamRow> & {
  /** Mã kỳ thi, ví dụ TOEIC. */
  exam: string;
  skill: Omit<ExamPartRow, 'partNumber' | 'instructions'> & { durationSeconds: number };
  parts: ExamPartRow[];
};
export type ContentBatch =
  | Base<'vocabulary', VocabularyRow>
  | Base<'deck', DeckRow>
  | Base<'grammar', GrammarRow>
  | Base<'story', StoryRow>
  | UnitBatch
  | ExamBatch;
