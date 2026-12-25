import { PINYIN_CHART, withTone } from './pinyin-chart';

test('đặt dấu thanh đúng vị trí', () => {
  expect([
    withTone('hao', 3),
    withTone('gou', 3),
    withTone('liu', 4),
    withTone('gui', 4),
    withTone('xue', 2),
    withTone('nü', 3),
  ]).toEqual(['hǎo', 'gǒu', 'liù', 'guì', 'xué', 'nǚ']);
});
test('âm tiết không trùng, thanh mẫu đủ 21', () => {
  const bases = PINYIN_CHART.syllables.map(item => item.base);
  expect(new Set(bases).size).toBe(bases.length);
  expect(PINYIN_CHART.initials).toHaveLength(21);
});
