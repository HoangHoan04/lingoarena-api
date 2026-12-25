import { ExerciseType } from './types';

type Templates = Partial<Record<ExerciseType, Record<string, any>>>;
const choice = (texts: string[]) => texts.map((text, i) => ({ text, correct: i === 0 }));

/** Mẫu payload dạng soạn, dùng làm khung trong trình soạn và làm ví dụ cho AI. */
const EN: Templates = {
  E01: {
    prompt: 'apple',
    options: [
      { text: 'quả táo', icon: 'apple', correct: true },
      { text: 'quyển sách', icon: 'book', correct: false },
      { text: 'con chó', icon: 'dog', correct: false },
    ],
  },
  E02: { prompt: 'Good morning', options: choice(['Chào buổi sáng', 'Chúc ngủ ngon', 'Tạm biệt']) },
  E03: {
    prompt: 'Tôi là sinh viên.',
    acceptedAnswers: ['I am a student.'],
    distractors: ['teacher', 'is'],
  },
  E04: {
    prompt: 'I am a student.',
    acceptedAnswers: ['Tôi là sinh viên'],
    distractors: ['giáo viên'],
  },
  E05: {
    prompt: 'Tôi thích cà phê.',
    acceptedAnswers: ['I like coffee.'],
    allowTypo: true,
    aiFallback: true,
  },
  E06: { prompt: 'thirteen', options: choice(['thirteen', 'thirty', 'three']) },
  E07: { prompt: 'She is my sister.', acceptedAnswers: ['She is my sister.'], allowTypo: true },
  E08: { prompt: 'She ___ a teacher.', mode: 'choice', options: choice(['is', 'am', 'are']) },
  E09: {
    pairs: [
      { left: 'cat', right: 'con mèo' },
      { left: 'dog', right: 'con chó' },
    ],
    timeLimitSec: 60,
  },
  E10: { prompt: 'Nice to meet you.', translation: 'Rất vui được gặp bạn.', passScore: 60 },
  E11: { prompt: 'What is your name?', sampleAnswers: ['My name is Lan.'], maxSeconds: 20 },
  E12: {
    dialogue: [{ speaker: 'Anna', text: 'How are you?', translation: 'Bạn khỏe không?' }],
    options: [
      { text: "I'm fine, thank you.", correct: true, reaction: 'Great!' },
      { text: 'I am Anna.', correct: false },
    ],
  },
  E13: {
    title: 'At the café',
    lines: [
      { speaker: 'Tom', text: 'A coffee, please.', translation: 'Cho tôi một cà phê.' },
      { speaker: 'Anna', text: 'Here you are.', translation: 'Của bạn đây.' },
    ],
    questions: [{ afterLine: 1, prompt: 'Tom muốn uống gì?', options: choice(['Cà phê', 'Trà']) }],
  },
  E19: {
    prompt: 'teacher',
    mode: 'stress',
    syllables: ['teach', 'er'],
    options: choice(['teach', 'er']),
  },
  E20: {
    prompt: 'Viết vài câu giới thiệu bản thân.',
    points: ['Tên', 'Nghề nghiệp'],
    minWords: 20,
    maxWords: 60,
  },
};

const ZH: Templates = {
  E01: {
    prompt: '苹果',
    options: [
      { text: 'quả táo', icon: 'apple', correct: true },
      { text: 'quyển sách', icon: 'book', correct: false },
    ],
  },
  E02: { prompt: '你好', options: choice(['Xin chào', 'Tạm biệt', 'Cảm ơn']) },
  E03: { prompt: 'Tôi là học sinh.', acceptedAnswers: ['我 是 学生'], distractors: ['老师', '不'] },
  E04: { prompt: '我是学生。', acceptedAnswers: ['Tôi là học sinh'], distractors: ['giáo viên'] },
  E05: { prompt: 'Cảm ơn', acceptedAnswers: ['谢谢'], allowTypo: false, aiFallback: true },
  E06: { prompt: '谢谢', options: choice(['谢谢', '再见', '你好']) },
  E07: { prompt: '你好', acceptedAnswers: ['你好'], allowTypo: false },
  E08: { prompt: '我___学生。', mode: 'choice', options: choice(['是', '有', '在']) },
  E09: {
    pairs: [
      { left: '妈妈', right: 'mẹ' },
      { left: '爸爸', right: 'bố' },
    ],
    timeLimitSec: 60,
  },
  E10: { prompt: '你好吗？', translation: 'Bạn khỏe không?', passScore: 60 },
  E11: { prompt: '你叫什么名字？', sampleAnswers: ['我叫小兰。'], maxSeconds: 20 },
  E12: {
    dialogue: [{ speaker: '小王', text: '谢谢！', translation: 'Cảm ơn!' }],
    options: [
      { text: '不客气。', correct: true },
      { text: '再见。', correct: false },
    ],
  },
  E13: {
    title: '喝茶',
    lines: [
      { speaker: '小王', text: '你喝什么？', translation: 'Bạn uống gì?' },
      { speaker: '小李', text: '我喝茶。', translation: 'Tôi uống trà.' },
    ],
    questions: [{ afterLine: 1, prompt: 'Tiểu Lý uống gì?', options: choice(['Trà', 'Cà phê']) }],
  },
  E14: { prompt: '妈', options: choice(['mā', 'má', 'mǎ', 'mà']) },
  E15: { prompt: '学', options: choice(['xué', 'shué', 'xuě']) },
  E16: { char: '好', assist: 'OUTLINE', hintAfterMisses: 3 },
  E17: {
    prompt: 'Ghép thành chữ "tốt"',
    target: '好',
    acceptedAnswers: ['女 子'],
    distractors: ['口'],
    given: [],
  },
  E18: { prompt: 'Chữ nào nghĩa là "người"?', options: choice(['人', '入', '八']) },
  E20: {
    prompt: 'Viết vài câu giới thiệu bản thân bằng tiếng Trung.',
    points: ['Tên', 'Nghề nghiệp'],
    minWords: 15,
    maxWords: 60,
  },
};

export const templateOf = (type: string, language: string): Record<string, any> | undefined =>
  (language === 'zh-Hans' ? ZH : EN)[type as ExerciseType];
