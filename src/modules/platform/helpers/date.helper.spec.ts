import { addDays, daysBetween, localDate, mondayOf, startOfLocalDay } from './date.helper';

describe('ngày theo múi giờ', () => {
  test('sau 17:00 UTC là ngày mới ở Việt Nam', () => {
    expect(localDate(new Date('2026-12-25T16:59:59Z'))).toBe('2026-12-25');
    expect(localDate(new Date('2026-12-25T17:00:00Z'))).toBe('2026-12-26');
  });
  test('đầu ngày và đầu tuần', () => {
    expect(startOfLocalDay('2026-12-26').toISOString()).toBe('2026-12-25T17:00:00.000Z');
    expect(startOfLocalDay('2026-07-01', 'America/New_York').toISOString()).toBe(
      '2026-07-01T04:00:00.000Z',
    );
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    expect(mondayOf('2026-12-21')).toBe('2026-12-21');
  });
  test('cộng ngày qua năm mới', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
  });
});
