/** ISO 8601 and US week-numbering helpers (pure, UTC-based dates). */
const DAY = 86_400_000;

/** Monday of ISO week 1 of `year` (the week containing 4 January). */
export function isoWeek1Monday(year: number): Date {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dow = (jan4.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(jan4.getTime() - dow * DAY);
}

/** Number of ISO weeks in `year`: 53 when 1 Jan is a Thursday, or a Wednesday in a leap year. */
export function isoWeeksInYear(year: number): number {
  return Math.round((isoWeek1Monday(year + 1).getTime() - isoWeek1Monday(year).getTime()) / (7 * DAY));
}

export interface WeekRow {
  week: number;
  start: Date;
  end: Date;
}

export function isoWeeks(year: number): WeekRow[] {
  const first = isoWeek1Monday(year).getTime();
  return Array.from({ length: isoWeeksInYear(year) }, (_, i) => ({
    week: i + 1,
    start: new Date(first + i * 7 * DAY),
    end: new Date(first + (i * 7 + 6) * DAY),
  }));
}

/** US convention: weeks start Sunday, week 1 is the week containing 1 January. */
export function usWeek1Sunday(year: number): Date {
  const jan1 = new Date(Date.UTC(year, 0, 1));
  return new Date(jan1.getTime() - jan1.getUTCDay() * DAY);
}

export function usWeeksInYear(year: number): number {
  const dec31 = new Date(Date.UTC(year, 11, 31));
  return Math.floor((dec31.getTime() - usWeek1Sunday(year).getTime()) / (7 * DAY)) + 1;
}

export function isLeap(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

const fmtLong = new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtShort = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmtShortY = new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const longDate = (d: Date) => fmtLong.format(d);
export const shortDate = (d: Date, withYear = false) => (withYear ? fmtShortY : fmtShort).format(d);
export const weekday = (d: Date) => new Intl.DateTimeFormat('en-AU', { weekday: 'long', timeZone: 'UTC' }).format(d);
