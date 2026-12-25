import { advance, initialState, isFinished, MAX_QUESTIONS, probeUnit } from './placement.rules';

/** Người học làm đúng mọi câu ở đơn vị nhỏ hơn `level`, sai từ đó trở đi. */
function run(unitCount: number, level: number) {
  let state = initialState(unitCount);
  while (!isFinished(state)) {
    const unit = probeUnit(state);
    state.asked.push({ id: `${state.asked.length}`, unit, type: 'E02', correct: unit < level });
    state = advance(state);
  }
  return { start: Math.min(state.low, unitCount - 1), count: state.asked.length };
}

test('tìm đúng đơn vị bắt đầu với mọi trình độ', () => {
  for (const unitCount of [1, 2, 5, 12, 40]) {
    for (let level = 0; level <= unitCount; level++) {
      const { start, count } = run(unitCount, level);
      expect(start).toBe(Math.min(level, unitCount - 1));
      expect(count).toBeLessThanOrEqual(MAX_QUESTIONS);
    }
  }
});
