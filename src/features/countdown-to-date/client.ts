import { $, $$ } from '../../lib/dom';
import { randomChars } from '../../lib/random';
import { downloadText } from '../../lib/download';

/*
 * The countdown runs on wall-clock time in the visitor's own time zone: both
 * "now" and the target are read as local calendar fields and subtracted as if
 * every day were 24 hours. A daylight-saving change in between therefore
 * doesn't turn "7 days" into "6 days 23 hours"; the real elapsed time differs
 * by that hour, and the page says so.
 */

export interface Ymd {
  y: number;
  m: number;
  d: number;
}

export function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return m === 2 ? (isLeap(y) ? 29 : 28) : [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
}

/** Days since 1970-01-01 for a proleptic Gregorian date. */
export function dayNumber({ y, m, d }: Ymd): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy - 719468;
}

/** 0 = Sunday. */
export function weekday(n: number): number {
  return (((n + 4) % 7) + 7) % 7;
}

/** Monday-to-Friday dates in the day-number range [from, to). */
export function weekdaysBetween(from: number, to: number): number {
  if (to <= from) return 0;
  const n = to - from;
  const full = Math.floor(n / 7);
  let count = full * 5;
  for (let i = from + full * 7; i < to; i++) {
    const w = weekday(i);
    if (w >= 1 && w <= 5) count++;
  }
  return count;
}

/** Western (Gregorian) Easter Sunday: the anonymous Gregorian computus (Meeus/Jones/Butcher). */
export function easterSunday(y: number): Ymd {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { y, m: month, d: day };
}

export interface Pick {
  id: string;
  name: string;
  /** Date for a given year. */
  on: (y: number) => Ymd;
  time: string;
}

export const PICKS: Pick[] = [
  { id: 'newyear', name: "New Year's Day", on: (y) => ({ y, m: 1, d: 1 }), time: '00:00' },
  { id: 'christmas', name: 'Christmas Day', on: (y) => ({ y, m: 12, d: 25 }), time: '00:00' },
  { id: 'halloween', name: 'Halloween', on: (y) => ({ y, m: 10, d: 31 }), time: '00:00' },
  { id: 'easter', name: 'Easter Sunday', on: (y) => easterSunday(y), time: '00:00' },
  { id: 'eofy-june', name: 'End of financial year (30 June)', on: (y) => ({ y, m: 6, d: 30 }), time: '23:59' },
  { id: 'eofy-march', name: 'End of financial year (31 March)', on: (y) => ({ y, m: 3, d: 31 }), time: '23:59' },
];

/** The next time a pick occurs on or after `today` (this year if not yet passed, otherwise next year). */
export function nextOccurrence(p: Pick, today: Ymd): Ymd {
  const t = dayNumber(today);
  const thisYear = p.on(today.y);
  return dayNumber(thisYear) >= t ? thisYear : p.on(today.y + 1);
}

export function parseYmd(s: string | null): Ymd | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return { y, m: mo, d };
}

export function parseTime(s: string | null): { h: number; min: number; sec: number } | null {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(s ?? '');
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3] ?? 0);
  if (h > 23 || min > 59 || sec > 59) return null;
  return { h, min, sec };
}

export function toIso({ y, m, d }: Ymd): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Wall-clock milliseconds: calendar fields as if UTC, so every day is 86,400,000 ms. */
function wallMs(v: Ymd, h: number, min: number, sec: number, ms = 0): number {
  return dayNumber(v) * 86_400_000 + ((h * 60 + min) * 60 + sec) * 1000 + ms;
}

function cleanName(s: string): string {
  return s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80);
}

/** RFC 5545 TEXT escaping plus line folding at 74 characters. */
function icsText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ' ' + rest.slice(74);
  }
  out.push(rest);
  return out.join('\r\n');
}

// --------------------------------------------------------------------- DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="countdown-to-date"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const nameIn = $<HTMLInputElement>('#cdd-name', root)!;
  const dateIn = $<HTMLInputElement>('#cdd-date', root)!;
  const timeIn = $<HTMLInputElement>('#cdd-time', root)!;
  const pickBtns = $$<HTMLButtonElement>('[data-cdd-pick]', root);
  const error = $('#cdd-error', root)!;
  const headline = $('#cdd-headline', root)!;
  const mode = $('#cdd-mode', root)!;
  const uDays = $('#cdd-days', root)!;
  const uHours = $('#cdd-hours', root)!;
  const uMins = $('#cdd-mins', root)!;
  const uSecs = $('#cdd-secs', root)!;
  const uDaysLabel = $('#cdd-days-label', root)!;
  const targetLine = $('#cdd-target', root)!;
  const calDaysEl = $('#cdd-caldays', root)!;
  const weeksEl = $('#cdd-weeks', root)!;
  const workEl = $('#cdd-work', root)!;
  const workLabel = $('#cdd-work-label', root)!;
  const hoursEl = $('#cdd-totalhours', root)!;
  const linkEl = $('#cdd-link', root)!;
  const icsBtn = $<HTMLButtonElement>('#cdd-ics', root)!;
  const dstNote = $('#cdd-dst', root)!;

  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'your time zone';
  const nf = new Intl.NumberFormat('en-AU');
  const longDate = new Intl.DateTimeFormat('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const timeFmt = new Intl.DateTimeFormat('en-AU', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });

  let timer: ReturnType<typeof setTimeout> | undefined;
  let urlTimer: ReturnType<typeof setTimeout> | undefined;
  let userChanged = false;

  function localNow(): { day: Ymd; ms: number; real: Date } {
    const now = new Date();
    const day = { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
    return { day, ms: wallMs(day, now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds()), real: now };
  }

  function plural(n: number, unit: string): string {
    return `${nf.format(n)} ${unit}${n === 1 ? '' : 's'}`;
  }

  function set(el: HTMLElement, text: string): void {
    if (el.textContent !== text) el.textContent = text;
  }

  function utcDate(v: Ymd, h = 0, min = 0): Date {
    const dt = new Date(Date.UTC(2000, 0, 1, h, min));
    dt.setUTCFullYear(v.y, v.m - 1, v.d);
    return dt;
  }

  function readTarget(): { day: Ymd; h: number; min: number; sec: number } | null {
    const day = parseYmd(dateIn.value);
    if (!day) return null;
    const t = timeIn.value ? parseTime(timeIn.value) : { h: 0, min: 0, sec: 0 };
    if (!t) return null;
    return { day, ...t };
  }

  function eventName(): string {
    return cleanName(nameIn.value) || 'Your date';
  }

  function shareUrl(): string {
    const p = new URLSearchParams();
    p.set('date', dateIn.value);
    if (timeIn.value && timeIn.value !== '00:00') p.set('time', timeIn.value.slice(0, 5));
    const n = cleanName(nameIn.value);
    if (n) p.set('name', n);
    return `${location.origin}${location.pathname}?${p.toString().replace(/%3A/g, ':')}`;
  }

  function blank(message: string): void {
    error.textContent = message;
    for (const el of [uDays, uHours, uMins, uSecs, calDaysEl, weeksEl, workEl, hoursEl, linkEl]) set(el, '–');
    set(headline, 'Pick a date to start the countdown');
    set(targetLine, '');
    dstNote.hidden = true;
    icsBtn.disabled = true;
  }

  function render(): void {
    clearTimeout(timer);
    const target = readTarget();
    if (!dateIn.value) {
      blank('');
      return;
    }
    if (!target) {
      blank('Enter a complete date (with a four-digit year) and a valid time.');
      return;
    }
    error.textContent = '';
    icsBtn.disabled = false;
    const now = localNow();
    const diff = wallMs(target.day, target.h, target.min, target.sec) - now.ms;
    const future = diff > 0;
    const abs = Math.abs(diff);
    const totalSec = Math.floor(abs / 1000);
    set(uDays, nf.format(Math.floor(totalSec / 86400)));
    set(uHours, String(Math.floor((totalSec % 86400) / 3600)).padStart(2, '0'));
    set(uMins, String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0'));
    set(uSecs, String(totalSec % 60).padStart(2, '0'));
    set(uDaysLabel, Math.floor(totalSec / 86400) === 1 ? 'day' : 'days');
    set(mode, future ? 'Time remaining' : 'Time since');

    const name = eventName();
    const cal = dayNumber(target.day) - dayNumber(now.day);
    let head: string;
    if (cal > 1) head = `${name} is ${plural(cal, 'day')} away`;
    else if (cal === 1) head = `${name} is tomorrow`;
    else if (cal === 0) head = future ? `${name} is today` : `${name} was earlier today`;
    else if (cal === -1) head = `${name} was yesterday`;
    else head = `${name} was ${plural(-cal, 'day')} ago`;
    set(headline, head);

    const when = `${longDate.format(utcDate(target.day))} at ${timeFmt.format(utcDate(target.day, target.h, target.min)).toLowerCase()}`;
    set(targetLine, `${when}, ${zone} time`);

    const c = Math.abs(cal);
    set(calDaysEl, plural(c, 'day'));
    const w = Math.floor(c / 7);
    set(weeksEl, c % 7 ? `${plural(w, 'week')}, ${plural(c % 7, 'day')}` : plural(w, 'week'));
    const a = Math.min(dayNumber(target.day), dayNumber(now.day));
    const b = Math.max(dayNumber(target.day), dayNumber(now.day));
    set(workEl, plural(weekdaysBetween(a + 1, b), 'working day'));
    set(workLabel, future ? 'Working days left' : 'Working days since');
    set(hoursEl, plural(Math.floor(abs / 3_600_000), 'hour'));
    set(linkEl, shareUrl());

    // Flag a daylight-saving change between now and the target.
    const real = new Date(2000, 0, 1, target.h, target.min, target.sec);
    real.setFullYear(target.day.y, target.day.m - 1, target.day.d);
    const shift = now.real.getTimezoneOffset() - real.getTimezoneOffset();
    dstNote.hidden = shift === 0;
    if (shift !== 0) {
      const amount = Math.abs(shift) === 60 ? 'an hour' : `${Math.abs(shift)} minutes`;
      dstNote.textContent = `A clock change falls between now and then, so the real time ${future ? 'left' : 'elapsed'} is ${amount} ${(shift > 0) === future ? 'less' : 'more'} than the wall-clock countdown shows.`;
    }

    timer = setTimeout(render, 1000 - (Date.now() % 1000) + 5);
  }

  function syncUrl(): void {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      if (!userChanged) return;
      try {
        history.replaceState(history.state, '', dateIn.value && readTarget() ? shareUrl() : location.pathname);
      } catch {
        /* sandboxed frames can refuse; the copy link still works */
      }
    }, 300);
  }

  function markPick(id: string | null): void {
    for (const b of pickBtns) b.setAttribute('aria-pressed', String(b.dataset.cddPick === id));
  }

  function applyPick(p: Pick): void {
    const day = nextOccurrence(p, localNow().day);
    nameIn.value = p.name;
    dateIn.value = toIso(day);
    timeIn.value = p.time;
    markPick(p.id);
  }

  for (const el of [nameIn, dateIn, timeIn]) {
    el.addEventListener('input', () => {
      userChanged = true;
      markPick(null);
      render();
      syncUrl();
    });
  }

  for (const b of pickBtns) {
    b.disabled = false;
    b.addEventListener('click', () => {
      const p = PICKS.find((x) => x.id === b.dataset.cddPick);
      if (!p) return;
      userChanged = true;
      applyPick(p);
      render();
      syncUrl();
    });
  }

  icsBtn.addEventListener('click', () => {
    const t = readTarget();
    if (!t) return;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const d8 = toIso(t.day).replace(/-/g, '');
    const allDay = t.h === 0 && t.min === 0 && t.sec === 0;
    const next = new Date(utcDate(t.day).getTime() + 86_400_000);
    const nextDay: Ymd = { y: next.getUTCFullYear(), m: next.getUTCMonth() + 1, d: next.getUTCDate() };
    const hms = `${String(t.h).padStart(2, '0')}${String(t.min).padStart(2, '0')}${String(t.sec).padStart(2, '0')}`;
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//PrivacyKit//Countdown to a date//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${randomChars('abcdefghijklmnopqrstuvwxyz0123456789', 20)}@privacykit.dev`,
      `DTSTAMP:${stamp}`,
      allDay ? `DTSTART;VALUE=DATE:${d8}` : `DTSTART:${d8}T${hms}`,
      allDay ? `DTEND;VALUE=DATE:${toIso(nextDay).replace(/-/g, '')}` : `DURATION:PT1H`,
      fold(`SUMMARY:${icsText(eventName())}`),
      'END:VEVENT',
      'END:VCALENDAR',
    ];
    const stem =
      eventName()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 50) || 'event';
    downloadText(lines.join('\r\n') + '\r\n', `${stem}.ics`, 'text/calendar');
  });

  // Start from the URL if it carries a date, otherwise from the nearest quick pick.
  const params = new URLSearchParams(location.search);
  const qDate = params.get('date');
  if (qDate !== null) {
    const d = parseYmd(qDate);
    const t = params.get('time');
    const tt = t === null || t === '' ? { h: 0, min: 0, sec: 0 } : parseTime(t);
    nameIn.value = cleanName(params.get('name') ?? '');
    if (d && tt) {
      dateIn.value = toIso(d);
      timeIn.value = `${String(tt.h).padStart(2, '0')}:${String(tt.min).padStart(2, '0')}`;
      render();
    } else {
      blank('The link holds a date or time this page can\'t read. Expected something like ?date=2027-06-30&time=17:00.');
    }
  } else {
    const today = localNow().day;
    const nearest = [...PICKS].sort(
      (p, q) => dayNumber(nextOccurrence(p, today)) - dayNumber(nextOccurrence(q, today))
    )[0]!;
    applyPick(nearest);
    render();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && dateIn.value) render();
  });
}
