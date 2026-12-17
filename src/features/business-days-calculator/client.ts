import { $, $$ } from '../../lib/dom';

const DAY = 86_400_000;
const KEY = 'pk-bdc';
const MAX_N = 100_000;

// ---------- Calendar arithmetic on whole days since 1970-01-01 (UTC, so no DST) ----------

const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysInMonth = (y: number, m: number): number => [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;

/** Epoch day for a calendar date (years 1-9999), or null if the date doesn't exist. */
export function toDay(y: number, m: number, d: number): number | null {
  if (!Number.isInteger(y) || y < 1 || y > 9999 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  const dt = new Date(Date.UTC(2000, m - 1, d));
  dt.setUTCFullYear(y);
  return Math.round(dt.getTime() / DAY);
}

export function parseIso(v: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  return m ? toDay(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

/** 0 = Sunday ... 6 = Saturday (1 January 1970 was a Thursday). */
export const dow = (day: number): number => (((day + 4) % 7) + 7) % 7;

export function isoOf(day: number): string {
  const dt = new Date(day * DAY);
  const p = (n: number, w = 2): string => String(n).padStart(w, '0');
  return `${p(dt.getUTCFullYear(), 4)}-${p(dt.getUTCMonth() + 1)}-${p(dt.getUTCDate())}`;
}

export interface Holidays {
  days: Set<number>;
  bad: string[];
}

/** Every YYYY-MM-DD (or YYYY/MM/DD) date in the text; lines holding a date in some other format are reported. */
export function parseHolidays(text: string): Holidays {
  const days = new Set<number>();
  const bad: string[] = [];
  const re = /\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g;
  text.split('\n').forEach((line, i) => {
    let found = false;
    let m: RegExpExecArray | null;
    re.lastIndex = 0;
    while ((m = re.exec(line))) {
      found = true;
      const d = toDay(Number(m[1]), Number(m[2]), Number(m[3]));
      if (d === null) bad.push(`line ${i + 1} ("${m[0]}" is not a real date)`);
      else days.add(d);
    }
    // Lines that look like a date in another format (25/12/2026, 25 Dec 2026, Dec 25, 2026) are reported;
    // headings such as "Holidays 2026/27" are not.
    const dateLike = /\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}|\b\d{1,2}(st|nd|rd|th)?\s+[A-Za-z]{3,}\.?\s+\d{2,4}\b|\b[A-Za-z]{3,}\.?\s+\d{1,2}(st|nd|rd|th)?,?\s+\d{4}\b|^\s*\d{8}\b/;
    if (!found && dateLike.test(line)) {
      const shown = line.trim().length > 24 ? `${line.trim().slice(0, 24)}…` : line.trim();
      bad.push(`line ${i + 1} ("${shown}")`);
    }
  });
  return { days, bad };
}

export interface CountResult {
  calendar: number;
  weekend: number;
  holidays: number[];
  holidaysOnWeekend: number;
  working: number;
}

/** Count over the inclusive day range [a, b]. */
export function countRange(a: number, b: number, weekend: boolean[], hols: Set<number>): CountResult {
  if (b < a) return { calendar: 0, weekend: 0, holidays: [], holidaysOnWeekend: 0, working: 0 };
  const calendar = b - a + 1;
  const perWeek = weekend.filter(Boolean).length;
  let wk = Math.floor(calendar / 7) * perWeek;
  for (let i = 0; i < calendar % 7; i++) if (weekend[dow(a + i)]) wk++;
  const holidays: number[] = [];
  let holidaysOnWeekend = 0;
  for (const h of hols) {
    if (h < a || h > b) continue;
    if (weekend[dow(h)]) holidaysOnWeekend++;
    else holidays.push(h);
  }
  holidays.sort((x, y) => x - y);
  return { calendar, weekend: wk, holidays, holidaysOnWeekend, working: calendar - wk - holidays.length };
}

export interface AddResult {
  day: number;
  weekendSkipped: number;
  holidaysSkipped: number[];
}

/** The nth working day after (dir 1) or before (dir -1) the start; the start itself is not counted. */
export function addWorking(start: number, n: number, dir: 1 | -1, weekend: boolean[], hols: Set<number>): AddResult {
  let d = start;
  let count = 0;
  let weekendSkipped = 0;
  const holidaysSkipped: number[] = [];
  while (count < n) {
    d += dir;
    if (weekend[dow(d)]) weekendSkipped++;
    else if (hols.has(d)) holidaysSkipped.push(d);
    else count++;
  }
  return { day: d, weekendSkipped, holidaysSkipped };
}

// ------------------------------------------------------------------ DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="business-days-calculator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string): T => $<T>(`#${id}`, root)!;
  const tabCount = el<HTMLButtonElement>('bdc-tab-count');
  const tabAdd = el<HTMLButtonElement>('bdc-tab-add');
  const panelCount = el('bdc-panel-count');
  const panelAdd = el('bdc-panel-add');
  const fromIn = el<HTMLInputElement>('bdc-from');
  const toIn = el<HTMLInputElement>('bdc-to');
  const incStart = el<HTMLInputElement>('bdc-inc-start');
  const incEnd = el<HTMLInputElement>('bdc-inc-end');
  const countErr = el('bdc-count-error');
  const cWork = el('bdc-c-work');
  const cCal = el('bdc-c-cal');
  const cWkd = el('bdc-c-wkd');
  const cHol = el('bdc-c-hol');
  const cDetail = el('bdc-c-detail');
  const startIn = el<HTMLInputElement>('bdc-start');
  const opSel = el<HTMLSelectElement>('bdc-op');
  const nIn = el<HTMLInputElement>('bdc-n');
  const addErr = el('bdc-add-error');
  const aDate = el('bdc-a-date');
  const aIso = el('bdc-a-iso');
  const aCal = el('bdc-a-cal');
  const aWkd = el('bdc-a-wkd');
  const aHol = el('bdc-a-hol');
  const aDetail = el('bdc-a-detail');
  const dayBoxes = $$<HTMLInputElement>('[data-bdc-day]', root);
  const weekendErr = el('bdc-weekend-error');
  const holsIn = el<HTMLTextAreaElement>('bdc-hols');
  const holsErr = el('bdc-hols-error');
  const holsNote = el('bdc-hols-note');

  const longFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const shortFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const fmtLong = (d: number): string => longFmt.format(d * DAY);
  const fmtShort = (d: number): string => shortFmt.format(d * DAY);
  const n = (x: number): string => x.toLocaleString();
  const plural = (x: number, w: string): string => `${n(x)} ${w}${x === 1 ? '' : 's'}`;

  let mode: 'count' | 'add' = 'count';

  // ---------- Settings (persisted) ----------
  function weekendMask(): boolean[] {
    const mask = Array<boolean>(7).fill(false);
    for (const b of dayBoxes) mask[Number(b.dataset.bdcDay)] = b.checked;
    return mask;
  }

  function save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify({ weekend: weekendMask(), holidays: holsIn.value.slice(0, 20000) }));
    } catch {
      /* storage unavailable */
    }
  }

  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { weekend?: unknown; holidays?: unknown } | null;
    if (v && Array.isArray(v.weekend) && v.weekend.length === 7 && v.weekend.every((x) => typeof x === 'boolean')) {
      for (const b of dayBoxes) b.checked = (v.weekend as boolean[])[Number(b.dataset.bdcDay)]!;
    }
    if (v && typeof v.holidays === 'string') holsIn.value = v.holidays;
  } catch {
    /* defaults */
  }

  /** Shared validation; null means the settings can't produce an answer. */
  function settings(): { weekend: boolean[]; hols: Set<number> } | null {
    const weekend = weekendMask();
    const hol = parseHolidays(holsIn.value);
    holsErr.textContent = hol.bad.length
      ? `Skipped ${hol.bad.slice(0, 3).join(', ')}${hol.bad.length > 3 ? ` and ${hol.bad.length - 3} more` : ''}. Write dates as YYYY-MM-DD.`
      : '';
    holsNote.textContent = hol.days.size
      ? `${plural(hol.days.size, 'holiday date')} read. Text after a date on the same line is ignored.`
      : 'Text after a date on the same line is ignored, so labelled lists can be pasted as they are.';
    if (weekend.every(Boolean)) {
      weekendErr.textContent = 'At least one day of the week has to be a working day.';
      return null;
    }
    weekendErr.textContent = '';
    return { weekend, hols: hol.days };
  }

  // ---------- Count ----------
  function clearCount(msg: string): void {
    for (const e of [cWork, cCal, cWkd, cHol]) e.textContent = '–';
    cDetail.textContent = msg;
  }

  function renderCount(): void {
    countErr.textContent = '';
    const s = settings();
    const a0 = parseIso(fromIn.value);
    const b0 = parseIso(toIn.value);
    if (a0 === null || b0 === null) {
      if ((fromIn.value && a0 === null) || (toIn.value && b0 === null)) countErr.textContent = 'Enter dates between the years 1 and 9999.';
      clearCount('Pick two dates to count the working days between them.');
      return;
    }
    if (!s) return clearCount('Untick at least one weekend day.');
    const swapped = b0 < a0;
    const [lo, hi] = swapped ? [b0, a0] : [a0, b0];
    // "Start" and "end" follow the order the user typed them in.
    const includeLo = swapped ? incEnd.checked : incStart.checked;
    const includeHi = swapped ? incStart.checked : incEnd.checked;
    const a = includeLo ? lo : lo + 1;
    const b = includeHi ? hi : hi - 1;
    const r = countRange(a, b, s.weekend, s.hols);

    cWork.textContent = n(r.working);
    cCal.textContent = n(r.calendar);
    cWkd.textContent = n(r.weekend);
    cHol.textContent = n(r.holidays.length);

    const ends =
      includeLo && includeHi ? 'both dates included' : !includeLo && !includeHi ? 'both dates left out' : includeLo ? 'end date left out' : 'start date left out';
    const parts = [
      `${plural(r.working, 'working day')} from ${fmtShort(lo)} to ${fmtShort(hi)} (${swapped ? 'dates taken in order, ' : ''}${ends}).`,
    ];
    if (r.holidays.length) {
      const list = r.holidays.slice(0, 12).map(fmtShort).join('; ');
      parts.push(`Holidays excluded: ${list}${r.holidays.length > 12 ? ` and ${r.holidays.length - 12} more` : ''}.`);
    }
    if (r.holidaysOnWeekend) {
      parts.push(`${plural(r.holidaysOnWeekend, 'holiday')} fell on a weekend day and ${r.holidaysOnWeekend === 1 ? 'was' : 'were'} not counted twice.`);
    }
    cDetail.textContent = parts.join(' ');
  }

  // ---------- Add / subtract ----------
  function clearAdd(msg: string): void {
    for (const e of [aDate, aIso, aCal, aWkd, aHol]) e.textContent = '–';
    aDetail.textContent = msg;
  }

  function renderAdd(): void {
    addErr.textContent = '';
    const s = settings();
    const start = parseIso(startIn.value);
    if (start === null) {
      if (startIn.value) addErr.textContent = 'Enter a start date between the years 1 and 9999.';
      return clearAdd('Pick a start date.');
    }
    const raw = nIn.value.trim();
    const count = raw === '' ? NaN : Number(raw);
    if (!Number.isInteger(count) || count < 0) {
      addErr.textContent = 'Working days must be a whole number of zero or more.';
      return clearAdd('');
    }
    if (count > MAX_N) {
      addErr.textContent = `Up to ${n(MAX_N)} working days at a time.`;
      return clearAdd('');
    }
    if (!s) return clearAdd('Untick at least one weekend day.');
    const dir = opSel.value === 'sub' ? -1 : 1;
    const r = addWorking(start, count, dir, s.weekend, s.hols);
    if (toDay(1, 1, 1)! > r.day || r.day > toDay(9999, 12, 31)!) {
      addErr.textContent = 'That lands outside the years 1 to 9999.';
      return clearAdd('');
    }
    aDate.textContent = fmtLong(r.day);
    aIso.textContent = isoOf(r.day);
    aCal.textContent = n(Math.abs(r.day - start));
    aWkd.textContent = n(r.weekendSkipped);
    aHol.textContent = n(r.holidaysSkipped.length);
    const parts = [
      count === 0
        ? 'Zero working days returns the start date unchanged.'
        : `${plural(count, 'working day')} ${dir === 1 ? 'after' : 'before'} ${fmtShort(start)}, not counting the start date itself.`,
    ];
    if (count === 0 && (s.weekend[dow(start)] || s.hols.has(start))) parts.push('Note that the start date is not itself a working day.');
    if (r.holidaysSkipped.length) {
      const list = r.holidaysSkipped.slice(0, 12).map(fmtShort).join('; ');
      parts.push(`Holidays skipped: ${list}${r.holidaysSkipped.length > 12 ? ` and ${r.holidaysSkipped.length - 12} more` : ''}.`);
    }
    aDetail.textContent = parts.join(' ');
  }

  function render(): void {
    if (mode === 'count') renderCount();
    else renderAdd();
  }

  // ---------- Wiring ----------
  function setMode(next: 'count' | 'add'): void {
    mode = next;
    for (const [tab, panel, m] of [
      [tabCount, panelCount, 'count'],
      [tabAdd, panelAdd, 'add'],
    ] as const) {
      const on = m === next;
      tab.classList.toggle('btn-primary', on);
      tab.setAttribute('aria-pressed', String(on));
      panel.hidden = !on;
    }
    render();
  }
  tabCount.addEventListener('click', () => setMode('count'));
  tabAdd.addEventListener('click', () => setMode('add'));

  for (const input of [fromIn, toIn, startIn, nIn]) {
    input.addEventListener('input', render);
    input.addEventListener('change', render);
  }
  for (const input of [incStart, incEnd, opSel]) input.addEventListener('change', render);
  for (const b of dayBoxes)
    b.addEventListener('change', () => {
      save();
      render();
    });
  let holTimer = 0;
  holsIn.addEventListener('input', () => {
    window.clearTimeout(holTimer);
    holTimer = window.setTimeout(() => {
      save();
      render();
    }, 150);
  });

  // ---------- Defaults: today, and four weeks on ----------
  const now = new Date();
  const today = toDay(now.getFullYear(), now.getMonth() + 1, now.getDate())!;
  fromIn.value = isoOf(today);
  toIn.value = isoOf(today + 28);
  startIn.value = isoOf(today);
  tabCount.disabled = false;
  tabAdd.disabled = false;
  setMode('count');
}
