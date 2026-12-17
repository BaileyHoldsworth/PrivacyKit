import { $ } from '../../lib/dom';

/*
 * All arithmetic is on proleptic Gregorian calendar dates held as plain
 * {y, m, d} triples and day numbers (days since 1970-01-01), so no time zone
 * or daylight-saving rule can shift a count. Only "now" comes from the clock.
 */

export interface Ymd {
  y: number;
  m: number; // 1-12
  d: number;
}

/** What to do when the birth day doesn't exist in a month (29 Feb, or the 31st in a 30-day month). */
export type MissingDay = 'last' | 'next';

export function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return m === 2 ? (isLeap(y) ? 29 : 28) : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
}

/** Days since 1970-01-01 (Howard Hinnant's days_from_civil). */
export function dayNumber({ y, m, d }: Ymd): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function fromDayNumber(n: number): Ymd {
  const z = n + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: era * 400 + yoe + (m <= 2 ? 1 : 0), m, d };
}

/** 0 = Sunday. 1970-01-01 was a Thursday. */
export function weekday(n: number): number {
  return (((n + 4) % 7) + 7) % 7;
}

/** The k-th monthly anniversary of a birth date. */
export function anniversary(b: Ymd, k: number, rule: MissingDay): Ymd {
  const total = b.m - 1 + k;
  const y = b.y + Math.floor(total / 12);
  const m = (((total % 12) + 12) % 12) + 1;
  const dim = daysInMonth(y, m);
  if (b.d <= dim) return { y, m, d: b.d };
  if (rule === 'last') return { y, m, d: dim };
  return m === 12 ? { y: y + 1, m: 1, d: 1 } : { y, m: m + 1, d: 1 };
}

export interface Age {
  years: number;
  months: number;
  days: number;
  /** Whole months completed. */
  totalMonths: number;
  /** Days left over after the last monthly anniversary. */
  monthDays: number;
  totalDays: number;
}

/** Exact age of someone born on `b`, as of the date `t` (t >= b). */
export function ageOn(b: Ymd, t: Ymd, rule: MissingDay): Age {
  const tn = dayNumber(t);
  let k = (t.y - b.y) * 12 + (t.m - b.m);
  while (k > 0 && dayNumber(anniversary(b, k, rule)) > tn) k--;
  while (dayNumber(anniversary(b, k + 1, rule)) <= tn) k++;
  const monthDays = tn - dayNumber(anniversary(b, k, rule));
  return {
    years: Math.floor(k / 12),
    months: k % 12,
    days: monthDays,
    totalMonths: k,
    monthDays,
    totalDays: tn - dayNumber(b),
  };
}

export function parseYmd(s: string): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return { y, m: mo, d };
}

export function toIso({ y, m, d }: Ymd): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const longFmt = new Intl.DateTimeFormat('en-AU', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatLong(v: Ymd): string {
  const dt = new Date(0);
  dt.setUTCFullYear(v.y, v.m - 1, v.d);
  return longFmt.format(dt);
}

const nf = new Intl.NumberFormat('en-AU');

function plural(n: number, unit: string): string {
  return `${nf.format(n)} ${unit}${n === 1 ? '' : 's'}`;
}

export function describeAge(a: Age): string {
  return `${plural(a.years, 'year')}, ${plural(a.months, 'month')}, ${plural(a.days, 'day')}`;
}

function localToday(): Ymd {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

// --------------------------------------------------------------------- DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="age-calculator"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const dob = $<HTMLInputElement>('#age-dob', root)!;
  const tob = $<HTMLInputElement>('#age-time', root)!;
  const on = $<HTMLInputElement>('#age-on', root)!;
  const todayBtn = $<HTMLButtonElement>('#age-today', root)!;
  const ruleBox = $('#age-rule', root)!;
  const ruleIntro = $('#age-rule-intro', root)!;
  const error = $('#age-error', root)!;
  const big = $('#age-big', root)!;
  const sub = $('#age-sub', root)!;
  const sMonths = $('#age-months', root)!;
  const sWeeks = $('#age-weeks', root)!;
  const sDays = $('#age-days', root)!;
  const sHours = $('#age-hours', root)!;
  const hoursLabel = $('#age-hours-label', root)!;
  const born = $('#age-born', root)!;
  const next = $('#age-next', root)!;
  const nextLabel = $('#age-next-label', root)!;
  const milestone = $('#age-milestone', root)!;
  const note = $('#age-note', root)!;

  let onTracksToday = true;
  let lastToday = toIso(localToday());

  on.value = lastToday;
  dob.max = '9999-12-31';

  function rule(): MissingDay {
    return root.querySelector<HTMLInputElement>('input[name="age-rule"]:checked')?.value === 'next' ? 'next' : 'last';
  }

  function blank(message = ''): void {
    error.textContent = message;
    big.textContent = '–';
    sub.textContent = 'Enter a date of birth to see the exact age.';
    for (const el of [sMonths, sWeeks, sDays, sHours, born, next, milestone]) el.textContent = '–';
    note.textContent = '';
  }

  function render(): void {
    const b = parseYmd(dob.value);
    const t = parseYmd(on.value);
    const showRule = !!b && b.d >= 29;
    ruleBox.hidden = !showRule;
    if (showRule && b) {
      ruleIntro.textContent =
        b.m === 2 && b.d === 29
          ? 'Born on 29 February. In years without that date, count the birthday on:'
          : `Born on the ${b.d === 31 ? '31st' : `${b.d}th`}. In months without that date, count the monthly anniversary on:`;
    }
    if (!dob.value) return blank();
    if (!b) return blank('Enter a complete date of birth, with a four-digit year.');
    if (!t) return blank('Enter a complete date to measure the age on.');
    const todayYmd = localToday();
    const tIsToday = toIso(t) === toIso(todayYmd);
    if (dayNumber(t) < dayNumber(b)) {
      return blank(
        tIsToday
          ? 'That date of birth is in the future. Check the year.'
          : 'The "age on" date is before the date of birth.'
      );
    }
    const r = rule();
    const a = ageOn(b, t, r);

    // Hours, counted on wall-clock time (each day 24 hours).
    const now = new Date();
    let startMin = dayNumber(b) * 1440;
    if (tob.value) {
      const [hh, mm] = tob.value.split(':').map(Number);
      startMin += (hh ?? 0) * 60 + (mm ?? 0);
    }
    const endMin = dayNumber(t) * 1440 + (tIsToday ? now.getHours() * 60 + now.getMinutes() : 0);
    if (endMin < startMin) {
      return blank(
        tIsToday ? 'That time of birth is later than the time now.' : 'The time of birth falls after the start of the "age on" date.'
      );
    }
    error.textContent = '';

    big.textContent = describeAge(a);
    sub.textContent = tIsToday
      ? `Age today, ${formatLong(t)}`
      : `Age on ${formatLong(t)}`;

    sMonths.textContent = a.monthDays ? `${plural(a.totalMonths, 'month')}, ${plural(a.monthDays, 'day')}` : plural(a.totalMonths, 'month');
    const w = Math.floor(a.totalDays / 7);
    const wd = a.totalDays % 7;
    sWeeks.textContent = wd ? `${plural(w, 'week')}, ${plural(wd, 'day')}` : plural(w, 'week');
    sDays.textContent = plural(a.totalDays, 'day');
    const hours = Math.floor((endMin - startMin) / 60);
    sHours.textContent = plural(hours, 'hour');
    hoursLabel.textContent = 'Hours lived';
    const bn = dayNumber(b);
    born.textContent = formatLong(b);

    // Next birthday after the "age on" date (or today, if that is the birthday).
    const thisYear = anniversary(b, a.years * 12, r);
    const tn = dayNumber(t);
    if (a.totalDays > 0 && dayNumber(thisYear) === tn) {
      nextLabel.textContent = 'Birthday';
      next.textContent = `${tIsToday ? 'Today' : 'That day'}: turning ${a.years}`;
    } else {
      const nb = anniversary(b, (a.years + 1) * 12, r);
      const gap = dayNumber(nb) - tn;
      nextLabel.textContent = 'Next birthday';
      next.textContent = `${formatLong(nb)}, turning ${a.years + 1}, in ${plural(gap, 'day')}`;
    }

    const nextK = (Math.floor(a.totalDays / 1000) + 1) * 1000;
    const md = fromDayNumber(bn + nextK);
    milestone.textContent = `Day ${nf.format(nextK)}: ${formatLong(md)}, in ${plural(nextK - a.totalDays, 'day')}`;

    const notes: string[] = [];
    if (b.m === 2 && b.d === 29) {
      notes.push(
        r === 'last'
          ? 'In common years this 29 February birthday is counted on 28 February.'
          : 'In common years this 29 February birthday is counted on 1 March.'
      );
    }
    const from = tob.value ? `the ${tob.value} birth time` : 'midnight at the start of the birth date';
    notes.push(
      tIsToday
        ? `Hours run from ${from} to now, at 24 to a day.`
        : `Hours run from ${from} to the start of ${formatLong(t)}, at 24 to a day; the birthday countdown is measured from that date too.`
    );
    note.textContent = notes.join(' ');
  }

  for (const el of [dob, tob]) el.addEventListener('input', render);
  on.addEventListener('input', () => {
    onTracksToday = on.value === toIso(localToday());
    render();
  });
  root.addEventListener('change', (e) => {
    if ((e.target as HTMLElement).matches('input[name="age-rule"]')) render();
  });
  todayBtn.addEventListener('click', () => {
    on.value = toIso(localToday());
    onTracksToday = true;
    render();
  });

  // Roll over at midnight and keep the hours figure current.
  setInterval(() => {
    const today = toIso(localToday());
    if (today !== lastToday) {
      if (onTracksToday) on.value = today;
      lastToday = today;
    }
    if (dob.value) render();
  }, 30_000);

  render();
}
