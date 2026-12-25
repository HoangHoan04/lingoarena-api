import { DEFAULT_SYSTEM_SETTINGS } from '../../platform/helpers/defaults';
import { rankGroup } from './league.rules';

const group = (size: number) =>
  Array.from({ length: size }, (_, i) => ({ userId: `u${i}`, weeklyXp: 1000 - i }));

describe('xếp hạng giải đấu', () => {
  test('bảng đủ 30: 7 lên, 5 xuống, thưởng 100/60/40 rồi 30', () => {
    const rows = rankGroup(group(30), 3, DEFAULT_SYSTEM_SETTINGS);
    expect(rows.filter(r => r.result === 'UP')).toHaveLength(7);
    expect(rows.filter(r => r.result === 'DOWN').map(r => r.rank)).toEqual([26, 27, 28, 29, 30]);
    expect(rows.slice(0, 8).map(r => r.gems)).toEqual([100, 60, 40, 30, 30, 30, 30, 0]);
    expect(rows[0].toTier).toBe(4);
    expect(rows[29].toTier).toBe(2);
  });
  test('hạng cao nhất không lên, thấp nhất không xuống, bảng nhỏ không ai xuống', () => {
    expect(rankGroup(group(30), 10, DEFAULT_SYSTEM_SETTINGS).some(r => r.result === 'UP')).toBe(
      false,
    );
    expect(rankGroup(group(30), 1, DEFAULT_SYSTEM_SETTINGS).some(r => r.result === 'DOWN')).toBe(
      false,
    );
    expect(rankGroup(group(12), 5, DEFAULT_SYSTEM_SETTINGS).some(r => r.result === 'DOWN')).toBe(
      false,
    );
  });
});
