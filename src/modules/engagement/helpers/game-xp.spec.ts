import { gameXp } from './game-xp';

describe('XP trò chơi', () => {
  it.each([
    [10, 60, 0, 5],
    [40, 60, 0, 10],
    [40, 60, 25, 5],
    [40, 60, 30, 0],
    [40, 5, 0, 0],
    [1, 60, 0, 0],
  ])('đúng %i, %i giây, đã có %i', (correct, seconds, earned, xp) => {
    expect(gameXp(correct, seconds, earned)).toBe(xp);
  });
});
