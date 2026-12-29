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
export type ContentBatch =
  | Base<'vocabulary', VocabularyRow>
  | Base<'deck', DeckRow>
  | Base<'grammar', GrammarRow>
  | Base<'story', StoryRow>
  | UnitBatch;
