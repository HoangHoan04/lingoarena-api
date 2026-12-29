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
