import {
  compileExercise,
  EXERCISE_TYPES,
  gradeAnswer,
  isTypo,
  normalizeText,
  samePinyin,
  shuffleExercise,
  tokenize,
  validatePayload,
  withoutAnswers,
} from './index';

const en = { toLang: 'en' as const };
const zh = {
  toLang: 'zh-Hans' as const,
  reading: (text: string) => (text.replace(/\s/g, '') === '你好' ? 'nǐ hǎo' : undefined),
};
const compile = (type: string, payload: any, ctx: any = en) =>
  compileExercise({ id: 'x', type, payload }, ctx);
const options = [{ text: 'mèo', correct: true }, { text: 'chó' }, { text: 'chim' }];

describe('chuẩn hóa văn bản', () => {
  test('bỏ dấu câu, hoa thường, dạng rút gọn', () => {
    expect(normalizeText("I'm  fine, thanks!")).toBe('i am fine thanks');
    expect(normalizeText('Don’t go.')).toBe('do not go');
    expect(normalizeText('你 好！')).toBe('你好');
  });
  test('pinyin dấu, pinyin số, viết liền là một', () => {
    expect(samePinyin('nǐ hǎo', 'ni3 hao3')).toBe(true);
    expect(samePinyin('nǐ hǎo', 'ni3hao3')).toBe(true);
    expect(samePinyin('lǜ', 'lv4')).toBe(true);
    expect(samePinyin('nǐ hǎo', 'ni2 hao3')).toBe(false);
    expect(samePinyin('nǐ hǎo', 'ni hao')).toBe(false);
  });
  test('lỗi gõ nhẹ chỉ nhận ở từ dài', () => {
    expect(isTypo('i like cofee', 'i like coffee')).toBe(true);
    expect(isTypo('i like cta', 'i like cat')).toBe(false);
  });
  test('tách ô chữ', () => {
    expect(tokenize('I like tea.')).toEqual(['I', 'like', 'tea']);
    expect(tokenize('我 喜欢 茶。')).toEqual(['我', '喜欢', '茶']);
    expect(tokenize('你好')).toEqual(['你', '好']);
  });
});

describe('kiểm tra payload soạn', () => {
  test('thiếu đáp án đúng, trùng lựa chọn', () => {
    const issues = validatePayload('E02', {
      prompt: 'cat',
      options: [{ text: 'mèo' }, { text: 'mèo' }],
    });
    expect(issues.map(i => i.path)).toEqual(['options', 'options.1.text']);
  });
  test('dạng không tồn tại', () => {
    expect(validatePayload('E99', {})).toHaveLength(1);
  });
  test('đủ 20 dạng', () => {
    expect(EXERCISE_TYPES).toHaveLength(20);
  });
});

describe('biên dịch và chấm', () => {
  test('trắc nghiệm: xáo thứ tự vẫn đúng khóa', () => {
    const ex = shuffleExercise(compile('E02', { prompt: 'cat', options }), () => 0);
    const right = ex.payload.options.find((o: any) => o.text === 'mèo').key;
    expect(gradeAnswer(ex, { key: right }).correct).toBe(true);
    expect(gradeAnswer(ex, { key: 'C' }).correct).toBe(false);
    expect(gradeAnswer(ex, { skipped: true })).toEqual({ correct: false, skipped: true });
    expect(ex.payload.prompt).toMatchObject({ lang: 'en', ttsText: 'cat' });
  });
  test('ô chữ nhận mọi đáp án', () => {
    const ex = compile('E03', {
      prompt: 'Tôi thích trà',
      acceptedAnswers: ['I like tea', 'I love tea'],
      distractors: ['love'],
    });
    expect(ex.payload.tiles).toHaveLength(4);
    expect(gradeAnswer(ex, { tiles: ['I', 'love', 'tea'] }).correct).toBe(true);
    expect(gradeAnswer(ex, { tiles: ['tea', 'like', 'I'] }).correct).toBe(false);
  });
  test('tiếng Trung gõ chữ, pinyin dấu hoặc số', () => {
    const ex = compile('E05', { prompt: 'Xin chào', acceptedAnswers: ['你好'] }, zh);
    for (const text of ['你好。', 'nǐ hǎo', 'ni3hao3']) {
      expect(gradeAnswer(ex, { text }).correct).toBe(true);
    }
    expect(gradeAnswer(ex, { text: '您好' })).toEqual({ correct: false, canAskAi: true });
    expect(gradeAnswer(ex, { text: '您好' }, { correct: true }).correct).toBe(true);
  });
  test('ghép cặp chữ với pinyin không lộ pinyin', () => {
    const ex = compile(
      'E09',
      {
        pairs: [
          { left: '你好', right: 'nǐhǎo' },
          { left: '茶', right: 'trà' },
        ],
      },
      zh,
    );
    expect(ex.payload.pairs[0].leftReading).toBeUndefined();
    expect(gradeAnswer(ex, { mistakes: 0, timedOut: false }).correct).toBe(true);
    expect(gradeAnswer(ex, { mistakes: 0, timedOut: true }).correct).toBe(false);
  });
  test('câu nói, bài viết chỉ tin kết quả server', () => {
    const ex = compile('E10', { prompt: 'Good morning' });
    expect(gradeAnswer(ex, { gradeId: 'g' }).correct).toBe(false);
    expect(gradeAnswer(ex, { gradeId: 'g' }, { correct: true }).correct).toBe(true);
  });
  test('truyện: đúng hết câu hỏi mới tính đúng', () => {
    const ex = compile('E13', {
      title: 'At the cafe',
      lines: [
        { speaker: 'A', text: 'Hi' },
        { speaker: 'B', text: 'Hello' },
      ],
      questions: [
        {
          afterLine: 1,
          prompt: 'Ai chào trước?',
          options: [{ text: 'A', correct: true }, { text: 'B' }],
        },
      ],
    });
    expect(gradeAnswer(ex, { keys: ['A'] }).correct).toBe(true);
    expect(gradeAnswer(ex, { keys: ['B'] }).correct).toBe(false);
    expect(withoutAnswers(ex).payload.questions[0].correctKey).toBeUndefined();
  });
});
