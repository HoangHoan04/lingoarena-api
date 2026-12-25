export const EXERCISE_TYPES = [
  { code: 'E01', name: 'Chọn tranh đúng nghĩa', group: 'choice', languages: ['en', 'zh-Hans'] },
  { code: 'E02', name: 'Chọn bản dịch đúng', group: 'choice', languages: ['en', 'zh-Hans'] },
  {
    code: 'E03',
    name: 'Sắp xếp ô chữ sang ngôn ngữ đang học',
    group: 'tiles',
    languages: ['en', 'zh-Hans'],
  },
  {
    code: 'E04',
    name: 'Sắp xếp ô chữ sang tiếng Việt',
    group: 'tiles',
    languages: ['en', 'zh-Hans'],
  },
  { code: 'E05', name: 'Gõ bản dịch', group: 'typing', languages: ['en', 'zh-Hans'] },
  { code: 'E06', name: 'Nghe và chọn', group: 'choice', languages: ['en', 'zh-Hans'] },
  { code: 'E07', name: 'Nghe và gõ lại', group: 'typing', languages: ['en', 'zh-Hans'] },
  { code: 'E08', name: 'Điền vào chỗ trống', group: 'choice', languages: ['en', 'zh-Hans'] },
  { code: 'E09', name: 'Ghép cặp', group: 'pairs', languages: ['en', 'zh-Hans'] },
  { code: 'E10', name: 'Nói lại câu', group: 'speaking', languages: ['en', 'zh-Hans'] },
  { code: 'E11', name: 'Trả lời bằng lời nói', group: 'speaking', languages: ['en', 'zh-Hans'] },
  { code: 'E12', name: 'Hội thoại, chọn câu đáp', group: 'choice', languages: ['en', 'zh-Hans'] },
  { code: 'E13', name: 'Câu chuyện có câu hỏi', group: 'story', languages: ['en', 'zh-Hans'] },
  { code: 'E14', name: 'Chọn thanh điệu đúng', group: 'choice', languages: ['zh-Hans'] },
  { code: 'E15', name: 'Nghe và chọn pinyin', group: 'choice', languages: ['zh-Hans'] },
  { code: 'E16', name: 'Viết chữ theo nét', group: 'hanzi', languages: ['zh-Hans'] },
  { code: 'E17', name: 'Ghép bộ thủ thành chữ', group: 'tiles', languages: ['zh-Hans'] },
  { code: 'E18', name: 'Chọn chữ giữa các chữ dễ nhầm', group: 'choice', languages: ['zh-Hans'] },
  { code: 'E19', name: 'Chọn âm IPA hoặc trọng âm', group: 'choice', languages: ['en'] },
  { code: 'E20', name: 'Viết đoạn ngắn', group: 'writing', languages: ['en', 'zh-Hans'] },
] as const;

export type ExerciseType = (typeof EXERCISE_TYPES)[number]['code'];
export type Lang = 'vi' | 'en' | 'zh-Hans';

export type Text = {
  text: string;
  lang: Lang;
  reading?: string;
  translation?: string;
  audioUrl?: string;
  ttsText?: string;
  imageUrl?: string;
};

export type Option = {
  key: string;
  text?: string;
  reading?: string;
  imageUrl?: string;
  icon?: string;
  audioUrl?: string;
  ttsText?: string;
  reaction?: string;
};

export type Exercise = {
  id: string;
  type: ExerciseType;
  itemIds: string[];
  difficulty: number;
  payload: Record<string, any>;
};

export type Answer = {
  key?: string;
  keys?: string[];
  tiles?: string[];
  text?: string;
  mistakes?: number;
  timedOut?: boolean;
  completed?: boolean;
  gradeId?: string;
  skipped?: boolean;
};

export type Grade = {
  correct: boolean;
  /** Đúng nhưng có lỗi gõ nhẹ. */
  typo?: boolean;
  skipped?: boolean;
  /** Gõ lệch đáp án, có thể nhờ AI xét thêm. */
  canAskAi?: boolean;
};

export const CHOICE_TYPES = ['E01', 'E02', 'E06', 'E08', 'E12', 'E14', 'E15', 'E18', 'E19'];
export const TILE_TYPES = ['E03', 'E04', 'E17'];
export const LISTENING_TYPES = ['E06', 'E07', 'E14', 'E15'];
export const SPEAKING_TYPES = ['E10', 'E11'];
/** Dạng cần dịch vụ chấm ngoài, trả lời bằng `gradeId`. */
export const GRADED_TYPES = ['E10', 'E11', 'E20'];
/** Dạng chỉ cần nhận ra đáp án: không bao giờ được đánh giá "Easy". */
export const RECOGNITION_TYPES = [...CHOICE_TYPES, 'E09', 'E13'];
