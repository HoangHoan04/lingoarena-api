/** [từ, phiên âm (để trống với tiếng Trung thì tự sinh), nghĩa, từ loại] */
export type SeedWord = [string, string, string, string];
/** [câu, nghĩa]. Câu tiếng Trung viết cách theo từ để tách ô chữ. */
export type SeedSentence = [string, string];

export type SeedUnit = {
  name: string;
  canDo: string;
  words: SeedWord[];
  sentences: SeedSentence[];
  /** [câu có ___, đáp án đúng, các đáp án sai, lời giải thích] */
  gaps: [string, string, string[], string][];
  /** [câu hỏi, nghĩa, câu đáp đúng, câu đáp sai] */
  dialogue: [string, string, string, string];
  /** [câu hỏi để nói, nghĩa, câu trả lời mẫu] */
  speak: [string, string, string];
  tips: Record<string, any>[];
  /** Chữ luyện viết (tiếng Trung). */
  write?: string[];
  story?: {
    title: string;
    lines: [string, string, string][];
    /** [sau câu số, câu hỏi, đáp án đúng, các đáp án sai] */
    questions: [number, string, string, string[]][];
  };
};

export type SeedCourse = {
  slug: string;
  name: string;
  description: string;
  toLang: 'en' | 'zh-Hans';
  levelFramework: string;
  level: string;
  sections: { name: string; levelCode: string; description: string; units: SeedUnit[] }[];
};
