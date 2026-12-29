import { wordSlug } from './word-page';

describe('Địa chỉ trang từ vựng', () => {
  it.each([
    ['Achieve', 'achieve'],
    ['ice cream', 'ice-cream'],
    ["o'clock", 'oclock'],
    ['p.m.', 'pm'],
    ['well-known', 'well-known'],
    ['你好', ''],
  ])('%s', (word, slug) => expect(wordSlug(word)).toBe(slug));
});
