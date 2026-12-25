import { answerPoints, eloWindow, settleOutcomes } from './arena.rules';

describe('answerPoints', () => {
  it('cộng điểm tốc độ theo thời gian còn lại', () => {
    expect(answerPoints(false, 100, 30)).toBe(0);
    expect(answerPoints(true, 15000, 30)).toBe(75);
    expect(answerPoints(true, 3000, 30)).toBe(95);
    expect(answerPoints(true, 45000, 30)).toBe(50);
    expect(answerPoints(true, 0, 30)).toBe(50);
  });
});

describe('eloWindow', () => {
  it('nới dần theo thời gian chờ', () => {
    expect(eloWindow(0)).toBe(100);
    expect(eloWindow(20000)).toBe(400);
  });
});

describe('settleOutcomes', () => {
  const a = { userId: 'a', score: 200, elo: 1000 };
  const b = { userId: 'b', score: 100, elo: 1200 };

  it('thắng người mạnh hơn được nhiều Elo hơn, tổng bằng 0', () => {
    const [first, second] = settleOutcomes([a, b], true);
    expect(first).toEqual({ userId: 'a', result: 'WIN', eloChange: 24 });
    expect(second).toEqual({ userId: 'b', result: 'LOSS', eloChange: -24 });
  });

  it('hòa và trận không xếp hạng', () => {
    const tie = settleOutcomes([a, { ...b, score: 200, elo: 1000 }], true);
    expect(tie.map(row => [row.result, row.eloChange])).toEqual([
      ['DRAW', 0],
      ['DRAW', 0],
    ]);
    expect(settleOutcomes([a, b], false).map(row => row.eloChange)).toEqual([0, 0]);
    expect(settleOutcomes([a], true)).toEqual([{ userId: 'a', result: 'WIN', eloChange: 0 }]);
  });
});
