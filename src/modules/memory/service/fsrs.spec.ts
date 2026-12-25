import {
  cardTypeOf,
  describe as label,
  intervals,
  memoryPercent,
  ratingFromAnswer,
  schedule,
} from './fsrs';

const now = new Date('2026-12-25T10:00:00Z');

describe('lịch ôn FSRS', () => {
  test('thẻ mới: đánh giá càng tốt hẹn càng xa', () => {
    const due = (['AGAIN', 'HARD', 'GOOD', 'EASY'] as const).map(r =>
      schedule({}, r, now).due.getTime(),
    );
    expect([...due].sort((a, b) => a - b)).toEqual(due);
    expect(Object.values(intervals({}, now))).toHaveLength(4);
  });
  test('khả năng nhớ giảm theo thời gian', () => {
    const card = schedule({}, 'EASY', now);
    const later = new Date(now.getTime() + 60 * 86400000);
    expect(memoryPercent(card, now)).toBeGreaterThan(95);
    expect(memoryPercent(card, later)).toBeLessThan(memoryPercent(card, now));
  });
  test('quy đổi kết quả làm bài', () => {
    expect(ratingFromAnswer({ type: 'E02', correct: false })).toBe('AGAIN');
    expect(ratingFromAnswer({ type: 'E02', correct: true, durationMs: 900 })).toBe('GOOD');
    expect(ratingFromAnswer({ type: 'E05', correct: true, durationMs: 4000 })).toBe('EASY');
    expect(ratingFromAnswer({ type: 'E05', correct: true, durationMs: 4000, hintUsed: true })).toBe(
      'HARD',
    );
    expect(ratingFromAnswer({ type: 'E05', correct: true, durationMs: 90000 })).toBe('HARD');
    expect(cardTypeOf('E06')).toBe('LISTENING');
  });
  test('nhãn khoảng cách', () => {
    expect([label(600000), label(86400000 * 3), label(86400000 * 60)]).toEqual([
      '10 phút',
      '3 ngày',
      '2 tháng',
    ]);
  });
});
