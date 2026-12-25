export const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh';
const DAY = 86400000;

/** Ngày `YYYY-MM-DD` theo múi giờ. Múi giờ sai thì dùng giờ Việt Nam. */
export function localDate(at: Date = new Date(), timezone = DEFAULT_TIMEZONE): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(at);
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: DEFAULT_TIMEZONE }).format(at);
  }
}

export function localTime(at: Date = new Date(), timezone = DEFAULT_TIMEZONE): string {
  const format = (timeZone: string) =>
    new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' }).format(at);
  try {
    return format(timezone);
  } catch {
    return format(DEFAULT_TIMEZONE);
  }
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

/** Thứ Hai của tuần chứa ngày này. */
export function mondayOf(date: string): string {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(date, -weekday);
}

/** Thời điểm UTC ứng với 00:00 của `date` theo múi giờ. */
export function startOfLocalDay(date: string, timezone = DEFAULT_TIMEZONE): Date {
  const utc = Date.parse(`${date}T00:00:00Z`);
  // Dò độ lệch bằng chính Intl để đúng cả khi múi giờ có giờ mùa hè.
  for (let offset = -14 * 4; offset <= 14 * 4; offset++) {
    const candidate = new Date(utc + offset * 15 * 60000);
    if (
      localDate(candidate, timezone) === date &&
      localDate(new Date(candidate.getTime() - 1), timezone) !== date
    ) {
      return candidate;
    }
  }
  return new Date(utc);
}
