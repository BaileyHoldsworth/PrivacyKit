import { $, $$ } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import { downloadText } from '../../lib/download';

/*
 * Calendar maths on plain integers ("epoch days", days since 1970-01-01 in
 * the proleptic Gregorian calendar), so no time zone or daylight-saving rule
 * can shift a date. Exported for the build-time table and for tests; DOM
 * wiring is at the bottom.
 */

export interface Ymd {
  y: number;
  /** 1-12 */
  m: number;
  d: number;
}

export type System = 'iso' | 'us';

/** Days since 1970-01-01 (Howard Hinnant's days_from_civil). */
export function toDays({ y, m, d }: Ymd): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** Inverse of toDays. */
export function fromDays(z: number): Ymd {
  const zz = z + 719468;
  const era = Math.floor(zz / 146097);
  const doe = zz - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
}

/** ISO weekday: Monday 1 ... Sunday 7. 1970-01-01 (day 0) was a Thursday. */
export const isoDow = (days: number): number => ((((days + 3) % 7) + 7) % 7) + 1;

export const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export interface WeekInfo {
  /** The year the week belongs to (ISO week-year; for US, the calendar year) */
  year: number;
  week: number;
  /** 1-7: ISO Monday=1, US Sunday=1 */
  dayOfWeek: number;
  /** First and last day of the week, as epoch days (US weeks are clipped to the year) */
  start: number;
  end: number;
}

/** ISO 8601: weeks start Monday; week 1 is the week holding the year's first Thursday. */
export function isoWeek(date: Ymd): WeekInfo {
  const days = toDays(date);
  const dow = isoDow(days);
  const thursday = days + 4 - dow;
  const year = fromDays(thursday).y;
  const week = Math.floor((thursday - toDays({ y: year, m: 1, d: 1 })) / 7) + 1;
  const start = days - (dow - 1);
  return { year, week, dayOfWeek: dow, start, end: start + 6 };
}

/** 52 or 53. A year has 53 ISO weeks when 28 December falls in week 53. */
export const isoWeeksInYear = (y: number): number => isoWeek({ y, m: 12, d: 28 }).week;

/** Monday and Sunday of ISO week `week` of week-year `y`. */
export function isoWeekRange(y: number, week: number): { start: number; end: number } {
  const jan4 = toDays({ y, m: 1, d: 4 });
  const start = jan4 - (isoDow(jan4) - 1) + (week - 1) * 7;
  return { start, end: start + 6 };
}

/**
 * US convention (as Excel's WEEKNUM with return type 1): weeks start Sunday
 * and week 1 is the week containing 1 January, so the first and last weeks of
 * a year are often partial. Ranges are clipped to the calendar year.
 */
export function usWeek(date: Ymd): WeekInfo {
  const days = toDays(date);
  const jan1 = toDays({ y: date.y, m: 1, d: 1 });
  const sun0 = jan1 - (isoDow(jan1) % 7); // the Sunday on or before 1 January
  const week = Math.floor((days - sun0) / 7) + 1;
  const { start, end } = usWeekRange(date.y, week);
  return { year: date.y, week, dayOfWeek: (isoDow(days) % 7) + 1, start, end };
}

export const usWeeksInYear = (y: number): number => usWeek({ y, m: 12, d: 31 }).week;

export function usWeekRange(y: number, week: number): { start: number; end: number } {
  const jan1 = toDays({ y, m: 1, d: 1 });
  const dec31 = toDays({ y, m: 12, d: 31 });
  const sun0 = jan1 - (isoDow(jan1) % 7);
  const start = sun0 + (week - 1) * 7;
  return { start: Math.max(start, jan1), end: Math.min(start + 6, dec31) };
}

export const weekOf = (date: Ymd, sys: System): WeekInfo => (sys === 'iso' ? isoWeek(date) : usWeek(date));
export const weeksInYear = (y: number, sys: System): number => (sys === 'iso' ? isoWeeksInYear(y) : usWeeksInYear(y));
export const weekRange = (y: number, week: number, sys: System) => (sys === 'iso' ? isoWeekRange(y, week) : usWeekRange(y, week));

// ------------------------------------------------------------ Formatting

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const pad2 = (n: number) => String(n).padStart(2, '0');

export function isoDate(days: number): string {
  const { y, m, d } = fromDays(days);
  return `${String(y).padStart(4, '0')}-${pad2(m)}-${pad2(d)}`;
}

/** "Monday 14 December 2026" */
export function longDate(days: number): string {
  const { y, m, d } = fromDays(days);
  return `${WEEKDAYS[isoDow(days) - 1]} ${d} ${MONTHS[m - 1]} ${y}`;
}

/** "Mon 14 Dec", with the year appended when it differs from `contextYear`. */
export function shortDate(days: number, contextYear: number): string {
  const { y, m, d } = fromDays(days);
  const base = `${WEEKDAYS[isoDow(days) - 1]!.slice(0, 3)} ${d} ${MONTHS[m - 1]!.slice(0, 3)}`;
  return y === contextYear ? base : `${base} ${y}`;
}

/** "2026-W51-4" for ISO; a plain sentence for US numbering, which has no standard notation. */
export function weekLabel(info: WeekInfo, sys: System): string {
  if (sys === 'iso') return `${String(info.year).padStart(4, '0')}-W${pad2(info.week)}-${info.dayOfWeek}`;
  return `Week ${info.week} of ${info.year}, day ${info.dayOfWeek} (Sunday = 1)`;
}

export interface WeekRow {
  week: number;
  start: number;
  end: number;
  days: number;
}

export function yearRows(y: number, sys: System): WeekRow[] {
  const n = weeksInYear(y, sys);
  return Array.from({ length: n }, (_, i) => {
    const { start, end } = weekRange(y, i + 1, sys);
    return { week: i + 1, start, end, days: end - start + 1 };
  });
}

/** Why a year has the number of weeks it has, in one sentence. */
export function weeksReason(y: number, sys: System): string {
  const jan1 = toDays({ y, m: 1, d: 1 });
  const day = WEEKDAYS[isoDow(jan1) - 1];
  const n = weeksInYear(y, sys);
  if (sys === 'iso') {
    if (n === 53) {
      return isoDow(jan1) === 4
        ? `${y} has 53 ISO weeks because 1 January ${y} is a Thursday.`
        : `${y} has 53 ISO weeks because it is a leap year starting on a Wednesday.`;
    }
    return `${y} has 52 ISO weeks (1 January is a ${day}; 53-week years start on a Thursday, or on a Wednesday in a leap year).`;
  }
  const first = usWeekRange(y, 1);
  const last = usWeekRange(y, n);
  const plural = (k: number) => `${k} day${k === 1 ? '' : 's'}`;
  return `${y} has ${n} numbered weeks in US style. 1 January is a ${day}, so week 1 has ${plural(first.end - first.start + 1)} and week ${n} has ${plural(last.end - last.start + 1)}.`;
}

export const SYSTEM_NOTES: Record<System, string> = {
  iso: 'ISO 8601: weeks run Monday to Sunday and week 1 is the week containing the first Thursday of the year, so every week has seven days and a few dates near New Year belong to the neighbouring year’s weeks. It is the norm across Europe and the system behind Python’s isocalendar(), PostgreSQL’s EXTRACT(WEEK) and the %V date format code.',
  us: 'US style: weeks run Sunday to Saturday and week 1 is whichever week contains 1 January, so the first and last weeks are usually partial and a year can have 53 or even 54 numbered weeks. This matches Excel and Google Sheets WEEKNUM with its default setting. It is a convention, not a formal standard, and other US systems (such as the CDC’s epidemiological weeks) count differently.',
};

export const MIN_YEAR = 1;
export const MAX_YEAR = 9999;

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="week-number"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const sysButtons = $$<HTMLButtonElement>('[data-wk-system]', root);
  const sysNote = $('#wk-system-note', root)!;
  const todayLabel = $('#wk-today-label', root)!;
  const todayNum = $('#wk-today-num', root)!;
  const todayRange = $('#wk-today-range', root)!;
  const todayMeta = $('#wk-today-meta', root)!;
  const todayCopy = $<HTMLButtonElement>('#wk-today-copy', root)!;
  const dateIn = $<HTMLInputElement>('#wk-date', root)!;
  const dateError = $('#wk-date-error', root)!;
  const dateWeek = $('#wk-date-week', root)!;
  const dateRange = $('#wk-date-range', root)!;
  const dateLabel = $('#wk-date-label', root)!;
  const dateLabelKey = $('#wk-date-label-key', root)!;
  const revYear = $<HTMLInputElement>('#wk-rev-year', root)!;
  const revWeek = $<HTMLInputElement>('#wk-rev-week', root)!;
  const revError = $('#wk-rev-error', root)!;
  const revStart = $('#wk-rev-start', root)!;
  const revEnd = $('#wk-rev-end', root)!;
  const revCount = $('#wk-rev-count', root)!;
  const tableYear = $<HTMLInputElement>('#wk-table-year', root)!;
  const tableError = $('#wk-table-error', root)!;
  const tableReason = $('#wk-table-reason', root)!;
  const tableHeadStart = $('#wk-th-start', root)!;
  const tableHeadEnd = $('#wk-th-end', root)!;
  const tableBody = $<HTMLTableSectionElement>('#wk-table-body', root)!;
  const tableWrap = $('#wk-table-wrap', root)!;
  const tableCopy = $<HTMLButtonElement>('#wk-table-copy', root)!;
  const tableDownload = $<HTMLButtonElement>('#wk-table-download', root)!;

  let sys: System = 'iso';
  let today = localToday();
  let tableRows: WeekRow[] = [];
  let tableYearShown = 0;

  function localToday(): Ymd {
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
  }


  function parseYear(el: HTMLInputElement): number | null {
    const s = el.value.trim();
    if (!/^\d{1,4}$/.test(s)) return null;
    const y = Number(s);
    return y >= MIN_YEAR && y <= MAX_YEAR ? y : null;
  }

  function parseDateInput(value: string): Ymd | null {
    const m = value.match(/^(\d{4,})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const ymd = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
    if (ymd.y < MIN_YEAR || ymd.y > MAX_YEAR) return null;
    const back = fromDays(toDays(ymd));
    return back.y === ymd.y && back.m === ymd.m && back.d === ymd.d ? ymd : null;
  }

  // -------------------------------------------------------------- Today

  function renderToday(): void {
    const info = weekOf(today, sys);
    todayLabel.textContent = sys === 'iso' ? 'This week (ISO 8601)' : 'This week (US, Sunday start)';
    todayNum.textContent = `Week ${info.week}`;
    todayRange.textContent = `${longDate(info.start)} to ${longDate(info.end)}`;
    const total = weeksInYear(info.year, sys);
    const todayDays = toDays(today);
    todayMeta.textContent =
      sys === 'iso'
        ? `Today is ${longDate(todayDays)}, ${weekLabel(info, sys)}. ${info.year} has ${total} ISO weeks; ${total - info.week === 0 ? 'this is the last one' : `${total - info.week} more after this one`}.`
        : `Today is ${longDate(todayDays)}. ${info.year} has ${total} numbered US-style weeks; ${total - info.week === 0 ? 'this is the last one' : `${total - info.week} more after this one`}.`;
    todayCopy.disabled = false;
  }

  todayCopy.addEventListener('click', () => {
    const info = weekOf(today, sys);
    void copyText(sys === 'iso' ? `${info.year}-W${pad2(info.week)}` : `Week ${info.week} of ${info.year}`);
  });

  // ------------------------------------------------------- Date lookup

  function renderDate(): void {
    const ymd = parseDateInput(dateIn.value);
    if (!ymd) {
      dateError.textContent = dateIn.value ? 'Enter a valid date between the years 1 and 9999.' : 'Pick a date to look up.';
      dateWeek.textContent = '–';
      dateRange.textContent = '–';
      dateLabel.textContent = '–';
      return;
    }
    dateError.textContent = '';
    const info = weekOf(ymd, sys);
    const crossYear = info.year !== ymd.y;
    dateWeek.textContent = `Week ${info.week} of ${info.year}${crossYear ? ` (the date is in ${ymd.y})` : ''}`;
    dateRange.textContent = `${longDate(info.start)} to ${longDate(info.end)}${sys === 'us' && info.end - info.start < 6 ? ` (partial week, ${info.end - info.start + 1} day${info.end === info.start ? '' : 's'})` : ''}`;
    dateLabelKey.textContent = sys === 'iso' ? 'ISO week date' : 'Week and day';
    dateLabel.textContent = weekLabel(info, sys);
  }

  // ---------------------------------------------------------- Reverse

  function renderReverse(): void {
    const y = parseYear(revYear);
    const show = (a: string, b: string, c: string) => {
      revStart.textContent = a;
      revEnd.textContent = b;
      revCount.textContent = c;
    };
    if (y === null) {
      revError.textContent = 'Enter a year from 1 to 9999.';
      show('–', '–', '–');
      return;
    }
    const total = weeksInYear(y, sys);
    const ws = revWeek.value.trim();
    const w = /^\d{1,2}$/.test(ws) ? Number(ws) : NaN;
    if (!Number.isInteger(w) || w < 1 || w > total) {
      revError.textContent =
        Number.isInteger(w) && w > total
          ? `${y} has ${total} ${sys === 'iso' ? 'ISO' : 'US-style'} weeks, so there is no week ${w}.`
          : `Enter a week number from 1 to ${total}.`;
      show('–', '–', `${total} weeks`);
      return;
    }
    revError.textContent = '';
    const { start, end } = weekRange(y, w, sys);
    const partial = end - start < 6 ? ` (partial week, ${end - start + 1} day${end === start ? '' : 's'})` : '';
    show(longDate(start), `${longDate(end)}${partial}`, `${total} weeks`);
  }

  // ------------------------------------------------------------- Table

  function renderTable(): void {
    const y = parseYear(tableYear);
    if (y === null) {
      tableError.textContent = 'Enter a year from 1 to 9999.';
      return;
    }
    tableError.textContent = '';
    tableRows = yearRows(y, sys);
    tableYearShown = y;
    tableReason.textContent = weeksReason(y, sys);
    tableHeadStart.textContent = sys === 'iso' ? 'Monday' : 'Starts';
    tableHeadEnd.textContent = sys === 'iso' ? 'Sunday' : 'Ends';
    const current = weekOf(today, sys);
    const frag = document.createDocumentFragment();
    let currentRow: HTMLTableRowElement | null = null;
    for (const r of tableRows) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = String(r.week);
      const td1 = document.createElement('td');
      td1.textContent = shortDate(r.start, y);
      const td2 = document.createElement('td');
      td2.textContent = shortDate(r.end, y) + (r.days < 7 ? ` (${r.days} day${r.days === 1 ? '' : 's'})` : '');
      tr.append(th, td1, td2);
      if (current.year === y && current.week === r.week) {
        tr.setAttribute('aria-current', 'date');
        tr.className = 'wk-current';
        const badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = 'This week';
        td2.append(' ', badge);
        currentRow = tr;
      }
      frag.append(tr);
    }
    tableBody.replaceChildren(frag);
    // Bring the current week into view inside the scroll box without moving the page.
    tableWrap.scrollTop = currentRow ? Math.max(0, currentRow.offsetTop - tableWrap.clientHeight / 2) : 0;
  }

  function tableCsv(): string {
    const head = sys === 'iso' ? 'week,monday,sunday,days' : 'week,start,end,days';
    return [head, ...tableRows.map((r) => `${r.week},${isoDate(r.start)},${isoDate(r.end)},${r.days}`)].join('\n') + '\n';
  }

  tableCopy.addEventListener('click', () => {
    if (tableRows.length) void copyText(tableCsv());
  });
  tableDownload.addEventListener('click', () => {
    if (tableRows.length) downloadText(tableCsv(), `${sys === 'iso' ? 'iso' : 'us'}-weeks-${tableYearShown}.csv`, 'text/csv');
  });

  // ------------------------------------------------------------ Wiring

  function setSystem(next: System): void {
    sys = next;
    for (const b of sysButtons) {
      const on = b.dataset.wkSystem === next;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    }
    sysNote.textContent = SYSTEM_NOTES[next];
    revWeek.max = next === 'iso' ? '53' : '54';
    renderAll();
  }

  function renderAll(): void {
    renderToday();
    renderDate();
    renderReverse();
    renderTable();
  }

  for (const b of sysButtons) b.addEventListener('click', () => setSystem(b.dataset.wkSystem as System));
  dateIn.addEventListener('input', renderDate);
  dateIn.addEventListener('change', renderDate);
  revYear.addEventListener('input', renderReverse);
  revWeek.addEventListener('input', renderReverse);
  tableYear.addEventListener('input', renderTable);

  // Fill everything from the device's date.
  const t = weekOf(today, 'iso');
  dateIn.value = isoDate(toDays(today));
  revYear.value = String(t.year);
  revWeek.value = String(t.week);
  tableYear.value = String(t.year);
  for (const b of [todayCopy, tableCopy, tableDownload]) b.disabled = false;
  setSystem('iso');

  // If the page stays open past midnight, roll "today" over.
  setInterval(() => {
    const now = localToday();
    if (now.y !== today.y || now.m !== today.m || now.d !== today.d) {
      today = now;
      renderToday();
      renderTable();
    }
  }, 60_000);
}
