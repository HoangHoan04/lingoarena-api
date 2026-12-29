import { readBatches } from './read';
import { ContentBatch } from './types';
import { baseForms, validateBatches } from './validate';

const word = (over = {}) => ({
  headword: 'cat',
  partOfSpeech: 'noun',
  cefrLevel: 'A1',
  meaningVi: 'con mèo',
  ...over,
});
const batch = (items: any[], over = {}) =>
  ({
    code: 'lo-thu',
    kind: 'vocabulary',
    title: 'Lô thử',
    level: 'A1',
    source: 'tự soạn',
    license: 'LingoArena',
    items,
    ...over,
  }) as ContentBatch;
const messages = (...batches: ContentBatch[]) =>
  validateBatches(batches).errors.map(item => item.message);

test('các lô trong kho không có lỗi', () => {
  expect(validateBatches(readBatches()).errors).toEqual([]);
});

test('bắt mục trùng, thiếu nghĩa, từ loại lạ và thiếu nguồn', () => {
  expect(messages(batch([word()]))).toEqual([]);
  expect(messages(batch([word(), word({ headword: 'Cat' })]))).toEqual(['Trùng "cat|noun"']);
  expect(messages(batch([word({ meaningVi: ' ' })]))).toEqual(['Thiếu nghĩa tiếng Việt']);
  expect(messages(batch([word({ partOfSpeech: 'x' })]))).toEqual(['Từ loại lạ: x']);
  expect(messages(batch([word()], { source: '' }))).toEqual(['Thiếu nguồn']);
});

test('bắt câu hỏi truyện không có đúng một đáp án', () => {
  const story = (right: number) =>
    batch(
      [
        {
          title: 'A cat',
          titleVi: 'Con mèo',
          level: 'A1',
          icon: 'cat',
          minutes: 1,
          words: ['cat'],
          pages: [{ sentences: [{ text: 'A cat.', translation: 'Một con mèo.' }] }],
          questions: [
            {
              question: 'Con gì?',
              options: ['a', 'b', 'c'].map((text, i) => ({ text, correct: i < right })),
            },
          ],
        },
      ],
      { code: 'truyen', kind: 'story' },
    );
  expect(messages(batch([word()]), story(1))).toEqual([]);
  expect(messages(batch([word()]), story(0))).toEqual(['Câu hỏi sai dạng: Con gì?']);
  expect(messages(batch([word()]), story(2))).toEqual(['Câu hỏi sai dạng: Con gì?']);
});

test('dạng gốc của từ đã chia', () => {
  expect(baseForms('stopped')).toContain('stop');
  expect(baseForms('studies')).toContain('study');
  expect(baseForms('making')).toContain('make');
});

test('bắt đề thi thiếu câu, đáp án sai và lựa chọn trùng', () => {
  const question = (over = {}) => ({
    prompt: 'She ___ tea.',
    options: ['likes', 'like', 'liking', 'liked to'],
    answer: 0,
    explanation: 'Chủ ngữ số ít.',
    ...over,
  });
  const exam = (questions: any[]) =>
    batch(
      [
        {
          slug: 'de-thu',
          title: 'Đề thử',
          description: 'Đề thử',
          durationSeconds: 60,
          groups: [{ part: 'P1', cefrLevel: 'B1', questions }],
        },
      ],
      {
        kind: 'exam',
        exam: 'TOEIC',
        skill: { code: 'READING' },
        parts: [{ code: 'P1', name: 'Part 1', questionCount: 1 }],
      },
    );
  expect(messages(exam([question()]))).toEqual([]);
  expect(messages(exam([question(), question()]))).toEqual(['Part 1 có 2 câu, cần 1']);
  expect(messages(exam([question({ answer: 4 })]))).toEqual(['Đáp án nằm ngoài các lựa chọn']);
  expect(messages(exam([question({ options: ['a', 'A', 'b', 'c'] })]))).toEqual([
    'Cần đúng 4 lựa chọn khác nhau',
  ]);
  expect(messages(exam([question({ explanation: '' })]))).toEqual(['Thiếu giải thích']);
});
