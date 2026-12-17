/**
 * Build-time analysis of five-field cron expressions for the /cron/<preset>/
 * pages: a small matcher (classic Vixie semantics, including the day-of-month
 * OR day-of-week rule), yearly run statistics, the same schedule written for
 * GitHub Actions, Kubernetes, EventBridge and systemd, and the runs that a
 * local-time server would skip or repeat at daylight-saving changes.
 */

export interface FieldSpec {
  name: string;
  min: number;
  max: number;
}
export const FIELDS: FieldSpec[] = [
  { name: 'Minute', min: 0, max: 59 },
  { name: 'Hour', min: 0, max: 23 },
  { name: 'Day of month', min: 1, max: 31 },
  { name: 'Month', min: 1, max: 12 },
  { name: 'Day of week', min: 0, max: 6 },
];

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const DAY_ABBR = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Expand one field ("*", "*\/5", "1-5", "6,0", "0-30/10") into its sorted values. */
export function expandField(field: string, spec: FieldSpec): number[] {
  const out = new Set<number>();
  for (const part of field.split(',')) {
    const [range, stepText] = part.split('/');
    const step = stepText ? parseInt(stepText, 10) : 1;
    let lo = spec.min;
    let hi = spec.max;
    if (range !== '*') {
      const [a, b] = range!.split('-');
      lo = parseInt(a!, 10);
      hi = b !== undefined ? parseInt(b, 10) : stepText ? spec.max : lo;
    }
    for (let v = lo; v <= hi; v += step) out.add(spec.name === 'Day of week' && v === 7 ? 0 : v);
  }
  return [...out].sort((x, y) => x - y);
}

export interface Cron {
  expr: string;
  fields: string[];
  minutes: number[];
  hours: number[];
  doms: number[];
  months: number[];
  dows: number[];
  domStar: boolean;
  dowStar: boolean;
  /** Vixie cron treats jobs with "*" in the minute or hour field as wildcard jobs at DST changes. */
  wildcardTime: boolean;
}

export function parseCron(expr: string): Cron {
  const fields = expr.trim().split(/\s+/);
  const [mi, ho, dm, mo, dw] = fields.map((f, i) => expandField(f, FIELDS[i]!));
  return {
    expr,
    fields,
    minutes: mi!,
    hours: ho!,
    doms: dm!,
    months: mo!,
    dows: dw!,
    domStar: fields[2]!.startsWith('*'),
    dowStar: fields[4]!.startsWith('*'),
    wildcardTime: fields[0]!.includes('*') || fields[1]!.includes('*'),
  };
}

/** Does the schedule fire on this calendar day? (Classic OR rule when both day fields are restricted.) */
export function dayMatches(c: Cron, year: number, month: number, day: number): boolean {
  if (!c.months.includes(month)) return false;
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const domOk = c.doms.includes(day);
  const dowOk = c.dows.includes(dow);
  if (!c.domStar && !c.dowStar) return domOk || dowOk;
  return domOk && dowOk;
}

/** Minutes of the day (0-1439) at which the schedule fires on a matching day. */
export const timesOfDay = (c: Cron) => c.hours.flatMap((h) => c.minutes.map((m) => h * 60 + m));

export interface YearStats {
  year: number;
  runs: number;
  runDays: number;
  perMonth: { month: number; days: number[]; runs: number }[];
  minGap: number;
  maxGap: number;
  /** Start of the first longest gap, epoch ms (UTC wall clock). */
  maxGapFrom: number;
  maxGapTo: number;
  first: number[];
}

/** Statistics for one calendar year, reading the schedule as UTC wall-clock time. */
export function yearStats(c: Cron, year: number): YearStats {
  const times = timesOfDay(c);
  const perMonth = MONTH_NAMES.map((_, i) => ({ month: i + 1, days: [] as number[], runs: 0 }));
  let runs = 0;
  let runDays = 0;
  let prev: number | null = null;
  let minGap = Infinity;
  let maxGap = 0;
  let maxGapFrom = 0;
  let maxGapTo = 0;
  const first: number[] = [];
  // Run a little past the year end so a yearly job still has a gap to measure.
  for (let t = Date.UTC(year, 0, 1); t <= Date.UTC(year + 1, 0, 2); t += 86400000) {
    const d = new Date(t);
    const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, day = d.getUTCDate();
    if (!dayMatches(c, y, mo, day)) continue;
    const inYear = y === year;
    if (inYear) {
      runDays++;
      runs += times.length;
      perMonth[mo - 1]!.days.push(day);
      perMonth[mo - 1]!.runs += times.length;
    }
    for (const m of times) {
      const at = t + m * 60000;
      if (inYear && first.length < 5) first.push(at);
      if (prev !== null) {
        const gap = at - prev;
        if (gap < minGap) minGap = gap;
        if (gap > maxGap) {
          maxGap = gap;
          maxGapFrom = prev;
          maxGapTo = at;
        }
      }
      prev = at;
    }
    if (!inYear) break;
  }
  return { year, runs, runDays, perMonth, minGap: minGap / 60000, maxGap: maxGap / 60000, maxGapFrom, maxGapTo, first };
}

/** Count matching days in a year for a variant expression (used for the OR-rule example). */
export function runDaysIn(expr: string, year: number): number {
  const c = parseCron(expr);
  let n = 0;
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += 86400000) {
    const d = new Date(t);
    if (dayMatches(c, year, d.getUTCMonth() + 1, d.getUTCDate())) n++;
  }
  return n;
}

// ----------------------------------------------------------- other platforms

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Day-of-week field in names, collapsing a contiguous run into a range. */
function dowNames(c: Cron, sep: string, range: string, names: string[]): string {
  const d = c.dows;
  const contiguous = d.length > 2 && d.every((v, i) => i === 0 || v === d[i - 1]! + 1);
  if (contiguous) return `${names[d[0]!]}${range}${names[d[d.length - 1]!]}`;
  // Cron writes weekends as "6,0"; list Saturday first so it reads naturally.
  const order = [...d].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  return order.map((v) => names[v]).join(sep);
}

/** AWS EventBridge rule: six fields, "?" in one day field, Sunday = 1, names for clarity. */
export function eventBridge(c: Cron): { expr: string; supported: boolean } {
  const [mi, ho, dm, mo] = c.fields;
  const step = (f: string) => f.replace(/^\*\//, '0/');
  if (!c.domStar && !c.dowStar) return { expr: '', supported: false };
  const dom = c.dowStar ? dm! : '?';
  const dow = c.dowStar ? '?' : dowNames(c, ',', '-', DAY_ABBR);
  return { expr: `cron(${step(mi!)} ${step(ho!)} ${dom} ${mo} ${dow} *)`, supported: true };
}

/** What the cron day-of-week numbers would mean if pasted unchanged into EventBridge (1 = Sunday). */
export function eventBridgeMisread(c: Cron): string | null {
  if (c.dowStar) return null;
  const raw = c.fields[4]!;
  const nums = raw.split(/[,-]/).map(Number);
  if (nums.some((n) => n === 0)) return `${raw} is not even valid there, because EventBridge numbers days 1 to 7 and has no 0`;
  const shifted = expandField(raw, FIELDS[4]!).map((v) => DAY_NAMES[(v - 1 + 7) % 7]!);
  return `${raw} pasted straight in would mean ${shifted.length > 2 ? `${shifted[0]} to ${shifted[shifted.length - 1]}` : shifted.join(' and ')}, because EventBridge counts Sunday as 1`;
}

/** systemd OnCalendar= equivalent (same wall clock; systemd ANDs every component). */
export function systemdCalendar(c: Cron): string {
  const [mi, ho, dm, mo] = c.fields;
  const conv = (f: string) =>
    f === '*' ? '*' : f.startsWith('*/') ? `00/${f.slice(2)}` : f.split(',').map((p) => p.split('-').map((v) => pad2(Number(v))).join('..')).join(',');
  const dow = c.dowStar ? '' : `${dowNames(c, ',', '..', DAY_NAMES.map((d) => d.slice(0, 3)))} `;
  return `${dow}*-${conv(mo!)}-${conv(dm!)} ${conv(ho!)}:${conv(mi!)}:00`;
}

// ----------------------------------------------------------- daylight saving

export interface DstChange {
  zone: string;
  city: string;
  kind: 'skip' | 'repeat';
  /** Local date of the change, YYYY-MM-DD. */
  date: string;
  /** Local wall-clock window [from, to) in minutes of the day. */
  from: number;
  to: number;
}

const offsetCache = new Map<string, Intl.DateTimeFormat>();
export function offsetMinutes(zone: string, t: number): number {
  let f = offsetCache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' });
    offsetCache.set(zone, f);
  }
  const name = f.formatToParts(t).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
}

/** Clock changes in a zone during a year (scanning hourly; these zones change on the hour). */
export function dstChanges(zone: string, city: string, year: number): DstChange[] {
  const out: DstChange[] = [];
  let prevOff = offsetMinutes(zone, Date.UTC(year, 0, 1));
  for (let t = Date.UTC(year, 0, 1, 1); t < Date.UTC(year + 1, 0, 1); t += 3600000) {
    const off = offsetMinutes(zone, t);
    if (off === prevOff) continue;
    const oldLocal = new Date(t + prevOff * 60000);
    const minuteOfDay = oldLocal.getUTCHours() * 60 + oldLocal.getUTCMinutes();
    const date = oldLocal.toISOString().slice(0, 10);
    if (off > prevOff) out.push({ zone, city, kind: 'skip', date, from: minuteOfDay, to: minuteOfDay + (off - prevOff) });
    else out.push({ zone, city, kind: 'repeat', date, from: minuteOfDay - (prevOff - off), to: minuteOfDay });
    prevOff = off;
  }
  return out;
}

/** Scheduled minutes that fall inside a change's window on its date (local wall clock). */
export function runsInWindow(c: Cron, ch: DstChange): number[] {
  const [y, m, d] = ch.date.split('-').map(Number);
  if (!dayMatches(c, y!, m!, d!)) return [];
  return timesOfDay(c).filter((t) => t >= ch.from && t < ch.to);
}

export const hhmm = (minutes: number) => `${pad2(Math.floor(minutes / 60) % 24)}:${pad2(minutes % 60)}`;

/** "5 minutes", "2 hours", "3 days 4 hours". */
export function gapText(minutes: number): string {
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  const parts: string[] = [];
  if (d) parts.push(`${d} ${d === 1 ? 'day' : 'days'}`);
  if (h) parts.push(`${h} ${h === 1 ? 'hour' : 'hours'}`);
  if (m) parts.push(`${m} ${m === 1 ? 'minute' : 'minutes'}`);
  return parts.join(' ') || '0 minutes';
}
