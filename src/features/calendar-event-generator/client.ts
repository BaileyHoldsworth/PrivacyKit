import { $, $$ } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { copyText } from '../../lib/clipboard';
import { randomBytes } from '../../lib/random';
import { bytesToHex } from '../../lib/bytes';

const root = document.querySelector<HTMLElement>('[data-tool="calendar-event-generator"]');

// =============================================================================
// Time zone maths (Intl only, no tz database shipped)
// =============================================================================

interface Wall {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();

function wallIn(tz: string, t: number): Wall {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    fmtCache.set(tz, f);
  }
  const p: Record<string, number> = {};
  for (const part of f.formatToParts(t)) if (part.type !== 'literal') p[part.type] = Number(part.value);
  return { y: p.year!, mo: p.month!, d: p.day!, h: p.hour! % 24, mi: p.minute!, s: p.second! };
}

/** UTC offset of `tz` at instant `t`, in minutes (east positive). */
function offsetAt(tz: string, t: number): number {
  const w = wallIn(tz, t);
  const asUtc = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
  return Math.round((asUtc - Math.floor(t / 1000) * 1000) / 60000);
}

/** The instant at which the wall-clock time `w` occurs in `tz`. */
function wallToUtc(tz: string, w: Wall): number {
  const guess = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
  let t = guess - offsetAt(tz, guess) * 60000;
  t = guess - offsetAt(tz, t) * 60000;
  return t;
}

interface Transition {
  /** Instant of the change. */
  t: number;
  from: number;
  to: number;
}

const transitionCache = new Map<string, Transition[]>();

/** Offset changes during calendar year `year`, found by daily sampling then bisection. */
function transitions(tz: string, year: number): Transition[] {
  const key = `${tz}|${year}`;
  const hit = transitionCache.get(key);
  if (hit) return hit;
  const out: Transition[] = [];
  const DAY = 86400000;
  let t = Date.UTC(year, 0, 1) - DAY;
  let off = offsetAt(tz, t);
  const end = Date.UTC(year + 1, 0, 1);
  while (t < end) {
    const next = t + DAY;
    const offNext = offsetAt(tz, next);
    if (offNext !== off) {
      let lo = t;
      let hi = next;
      while (hi - lo > 60000) {
        const mid = Math.floor((lo + hi) / 2 / 60000) * 60000;
        if (offsetAt(tz, mid) === off) lo = mid;
        else hi = mid;
      }
      if (new Date(hi).getUTCFullYear() === year) out.push({ t: hi, from: off, to: offNext });
      off = offNext;
    }
    t = next;
  }
  transitionCache.set(key, out);
  return out;
}

function fmtOffset(min: number): string {
  const sign = min < 0 ? '-' : '+';
  const a = Math.abs(min);
  return `${sign}${String(Math.floor(a / 60)).padStart(2, '0')}${String(a % 60).padStart(2, '0')}`;
}

const pad2 = (n: number) => String(n).padStart(2, '0');
const basic = (w: Wall) => `${w.y}${pad2(w.mo)}${pad2(w.d)}T${pad2(w.h)}${pad2(w.mi)}${pad2(w.s)}`;
const basicDate = (y: number, mo: number, d: number) => `${y}${pad2(mo)}${pad2(d)}`;
const utcWall = (t: number): Wall => {
  const d = new Date(t);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() };
};
const basicUtc = (t: number) => `${basic(utcWall(t))}Z`;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function shortName(tz: string, t: number): string | null {
  try {
    const name = new Intl.DateTimeFormat('en-AU', { timeZone: tz, timeZoneName: 'short' })
      .formatToParts(t)
      .find((p) => p.type === 'timeZoneName')?.value;
    return name && /^[A-Z]{2,5}$/.test(name) ? name : null;
  } catch {
    return null;
  }
}

/**
 * A VTIMEZONE for `tz` valid from the year before `fromYear`. Where the
 * changes follow a fixed weekday rule (as nearly all do), each kind is one
 * component with a yearly RRULE; otherwise every change is listed.
 */
function vtimezone(tz: string, fromYear: number, toYear: number): string[] {
  const lines = ['BEGIN:VTIMEZONE', `TZID:${tz}`];
  // Three years are enough to recognise a yearly rule; the full span is only
  // scanned when there is no rule and every change must be listed.
  const span = (to: number) => {
    const ys: number[] = [];
    for (let y = fromYear - 1; y <= to; y++) ys.push(y);
    return ys.flatMap((y) => transitions(tz, y));
  };
  let all = span(fromYear + 1);

  if (!all.length) {
    const off = offsetAt(tz, Date.UTC(fromYear, 6, 1));
    const name = shortName(tz, Date.UTC(fromYear, 6, 1));
    lines.push('BEGIN:STANDARD', 'DTSTART:19700101T000000', `TZOFFSETFROM:${fmtOffset(off)}`, `TZOFFSETTO:${fmtOffset(off)}`);
    if (name) lines.push(`TZNAME:${name}`);
    lines.push('END:STANDARD', 'END:VTIMEZONE');
    return lines;
  }

  for (const kind of ['STANDARD', 'DAYLIGHT'] as const) {
    const group = all.filter((tr) => (kind === 'DAYLIGHT' ? tr.to > tr.from : tr.to <= tr.from));
    if (!group.length) continue;
    // The onset as local time in the offset in force before the change.
    const locals = group.map((tr) => ({ tr, w: utcWall(tr.t + tr.from * 60000) }));
    const rule = (w: Wall) => {
      const dow = new Date(Date.UTC(w.y, w.mo - 1, w.d)).getUTCDay();
      const dim = new Date(Date.UTC(w.y, w.mo, 0)).getUTCDate();
      return { mo: w.mo, dow, nth: Math.ceil(w.d / 7), last: w.d + 7 > dim, hm: w.h * 60 + w.mi };
    };
    const rules = locals.map((l) => rule(l.w));
    const r0 = rules[0]!;
    const sameShape = rules.every((r) => r.mo === r0.mo && r.dow === r0.dow && r.hm === r0.hm);
    const sameOffsets = group.every((tr) => tr.from === group[0]!.from && tr.to === group[0]!.to);
    let by: string | null = null;
    if (sameShape && sameOffsets) {
      if (rules.every((r) => r.last)) by = `-1${WEEKDAYS[r0.dow]}`;
      else if (rules.every((r) => r.nth === r0.nth) && r0.nth <= 4) by = `${r0.nth}${WEEKDAYS[r0.dow]}`;
    }
    const emit = (tr: Transition, w: Wall, rrule: string | null) => {
      lines.push(`BEGIN:${kind}`, `DTSTART:${basic(w)}`, `TZOFFSETFROM:${fmtOffset(tr.from)}`, `TZOFFSETTO:${fmtOffset(tr.to)}`);
      if (rrule) lines.push(rrule);
      const name = shortName(tz, tr.t + 60000);
      if (name) lines.push(`TZNAME:${name}`);
      lines.push(`END:${kind}`);
    };
    if (by) emit(group[0]!, locals[0]!.w, `RRULE:FREQ=YEARLY;BYMONTH=${r0.mo};BYDAY=${by}`);
    else {
      if (toYear > fromYear + 1 && all.length) {
        all = span(Math.min(toYear, fromYear + 10));
      }
      all
        .filter((tr) => (kind === 'DAYLIGHT' ? tr.to > tr.from : tr.to <= tr.from))
        .forEach((tr) => emit(tr, utcWall(tr.t + tr.from * 60000), null));
    }
  }
  lines.push('END:VTIMEZONE');
  return lines;
}

// =============================================================================
// iCalendar text rules (RFC 5545)
// =============================================================================

/** TEXT values: escape backslash, semicolon, comma and line breaks. */
function escText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

const enc = new TextEncoder();

/** Fold a content line to at most 75 octets, never splitting a UTF-8 character. */
function fold(line: string): string {
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  let limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > limit) {
      out.push(cur);
      cur = '';
      bytes = 0;
      limit = 74; // the leading space of a continuation line counts too
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}

interface Parsed {
  components: string[];
  events: Record<string, string>[];
  physicalLines: number;
  longest: number;
  problems: string[];
}

/** Parse the generated file back and check it against the rules it must follow. */
function verify(ics: string): Parsed {
  const problems: string[] = [];
  if (/\r(?!\n)|(?<!\r)\n/.test(ics)) problems.push('a line ending that is not CRLF');
  const physical = ics.split('\r\n');
  if (physical[physical.length - 1] === '') physical.pop();
  let longest = 0;
  for (const l of physical) longest = Math.max(longest, enc.encode(l).length);
  if (longest > 75) problems.push(`a line of ${longest} octets`);
  const logical = ics.replace(/\r\n[ \t]/g, '').split('\r\n').filter(Boolean);
  const stack: string[] = [];
  const components: string[] = [];
  const events: Record<string, string>[] = [];
  let ev: Record<string, string> | null = null;
  for (const line of logical) {
    const m = /^([A-Za-z0-9-]+)((?:;[^:]*)?):(.*)$/.exec(line);
    if (!m) {
      problems.push(`an unreadable line "${line.slice(0, 20)}"`);
      continue;
    }
    const [, name, params, value] = m;
    if (name === 'BEGIN') {
      stack.push(value!);
      components.push(value!);
      if (value === 'VEVENT') ev = {};
    } else if (name === 'END') {
      if (stack.pop() !== value) problems.push(`END:${value} without a matching BEGIN`);
      if (value === 'VEVENT' && ev) {
        events.push(ev);
        ev = null;
      }
    } else if (ev && stack[stack.length - 1] === 'VEVENT') {
      ev[name!] = `${params}:${value}`;
    }
  }
  if (stack.length) problems.push(`${stack[stack.length - 1]} is never closed`);
  if (components[0] !== 'VCALENDAR') problems.push('the file does not start with VCALENDAR');
  if (!/\r\nVERSION:2\.0\r\n/.test(ics)) problems.push('VERSION:2.0 is missing');
  if (!/\r\nPRODID:/.test(ics)) problems.push('PRODID is missing');
  for (const e of events) for (const req of ['UID', 'DTSTAMP', 'DTSTART']) if (!(req in e)) problems.push(`${req} is missing`);
  return { components, events, physicalLines: physical.length, longest, problems };
}

// =============================================================================
// UI
// =============================================================================

if (root) {
  const titleIn = $<HTMLInputElement>('#ics-title', root)!;
  const titleError = $('#ics-title-error', root)!;
  const allDayIn = $<HTMLInputElement>('#ics-allday', root)!;
  const startDate = $<HTMLInputElement>('#ics-start-date', root)!;
  const startTime = $<HTMLInputElement>('#ics-start-time', root)!;
  const endDate = $<HTMLInputElement>('#ics-end-date', root)!;
  const endTime = $<HTMLInputElement>('#ics-end-time', root)!;
  const zoneField = $('#ics-zone-field', root)!;
  const zoneSel = $<HTMLSelectElement>('#ics-zone', root)!;
  const whenError = $('#ics-when-error', root)!;
  const whenHint = $('#ics-when-hint', root)!;
  const locationIn = $<HTMLInputElement>('#ics-location', root)!;
  const urlIn = $<HTMLInputElement>('#ics-url', root)!;
  const descIn = $<HTMLTextAreaElement>('#ics-desc', root)!;
  const alarmSel = $<HTMLSelectElement>('#ics-alarm', root)!;
  const freqSel = $<HTMLSelectElement>('#ics-freq', root)!;
  const repeatBox = $('#ics-repeat', root)!;
  const intervalIn = $<HTMLInputElement>('#ics-interval', root)!;
  const intervalUnit = $('#ics-interval-unit', root)!;
  const endKind = $<HTMLSelectElement>('#ics-end-kind', root)!;
  const countField = $('#ics-count-field', root)!;
  const countIn = $<HTMLInputElement>('#ics-count', root)!;
  const untilField = $('#ics-until-field', root)!;
  const untilIn = $<HTMLInputElement>('#ics-until', root)!;
  const daysBox = $('#ics-days', root)!;
  const dayBoxes = $$<HTMLInputElement>('#ics-days input[type="checkbox"]', root);
  const repeatSummary = $('#ics-repeat-summary', root)!;
  const output = $<HTMLTextAreaElement>('#ics-output', root)!;
  const downloadBtn = $<HTMLButtonElement>('#ics-download', root)!;
  const copyBtn = $<HTMLButtonElement>('#ics-copy', root)!;
  const checkEl = $('#ics-check', root)!;
  const google = $<HTMLAnchorElement>('#ics-google', root)!;
  const googleUrl = $('#ics-google-url', root)!;
  const outlook = $<HTMLAnchorElement>('#ics-outlook', root)!;
  const outlookUrl = $('#ics-outlook-url', root)!;
  const office = $<HTMLAnchorElement>('#ics-office', root)!;
  const officeUrl = $('#ics-office-url', root)!;
  const linksNote = $('#ics-links-note', root)!;
  const LINKS_NOTE = linksNote.textContent?.trim() ?? '';

  /** One UID per page visit, so re-downloading after an edit updates the same event. */
  const uid = `${bytesToHex(randomBytes(16))}@privacykit.dev`;

  // ---------------------------------------------------------------------------
  // Defaults: tomorrow 10:00 to 11:00 in this device's zone
  // ---------------------------------------------------------------------------

  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  let zones: string[] = [];
  try {
    zones = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? [];
  } catch {
    zones = [];
  }
  if (!zones.length) zones = Array.from(zoneSel.options).map((o) => o.value).filter((v) => v.includes('/'));
  if (!zones.includes(localZone) && localZone !== 'UTC') zones.push(localZone);
  zones = [...new Set(zones)].filter((z) => z !== 'UTC').sort();
  zoneSel.replaceChildren(
    new Option('Floating (same clock time everywhere)', 'floating'),
    new Option('UTC', 'UTC'),
    ...zones.map((z) => new Option(z.replace(/_/g, ' '), z))
  );
  zoneSel.value = localZone;

  const iso = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  startDate.value = iso(tomorrow);
  endDate.value = iso(tomorrow);
  const later = new Date(tomorrow);
  later.setDate(later.getDate() + 35);
  untilIn.value = iso(later);

  // ---------------------------------------------------------------------------
  // Reading the form
  // ---------------------------------------------------------------------------

  const parseDate = (v: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return m ? { y: Number(m[1]), mo: Number(m[2]), d: Number(m[3]) } : null;
  };
  const parseTime = (v: string) => {
    const m = /^(\d{2}):(\d{2})/.exec(v);
    return m ? { h: Number(m[1]), mi: Number(m[2]) } : null;
  };
  const addDays = (y: number, mo: number, d: number, n: number) => {
    const x = new Date(Date.UTC(y, mo - 1, d + n));
    return { y: x.getUTCFullYear(), mo: x.getUTCMonth() + 1, d: x.getUTCDate() };
  };

  interface Event {
    title: string;
    allDay: boolean;
    zone: string;
    start: Wall;
    end: Wall;
    /** Instants (for UTC output and links); for floating events, read as UTC wall time. */
    startT: number;
    endT: number;
    location: string;
    url: string;
    desc: string;
    alarm: string;
    rrule: string | null;
    untilYear: number;
  }

  function sync(): void {
    const allDay = allDayIn.checked;
    startTime.hidden = allDay;
    endTime.hidden = allDay;
    zoneField.hidden = allDay;
    whenHint.hidden = !allDay;
    const f = freqSel.value;
    repeatBox.hidden = !f;
    daysBox.hidden = f !== 'WEEKLY';
    const n = Number(intervalIn.value) || 1;
    const unit = f === 'DAILY' ? 'day' : f === 'WEEKLY' ? 'week' : 'month';
    intervalUnit.textContent = n === 1 ? unit : `${unit}s`;
    const until = endKind.value === 'until';
    countField.hidden = until;
    untilField.hidden = !until;
  }

  function read(): Event | null {
    const problems: string[] = [];
    const title = titleIn.value.trim();
    titleError.textContent = title ? '' : 'Give the event a title; calendars show it as the event name.';
    const sd = parseDate(startDate.value);
    let ed = parseDate(endDate.value) ?? sd;
    const allDay = allDayIn.checked;
    const zone = zoneSel.value || 'UTC';
    if (!sd) problems.push('Choose a start date.');

    let start: Wall | null = null;
    let end: Wall | null = null;
    if (sd && ed) {
      if (allDay) {
        start = { ...sd, h: 0, mi: 0, s: 0 };
        const after = addDays(ed.y, ed.mo, ed.d, 1);
        end = { ...after, h: 0, mi: 0, s: 0 };
        if (Date.UTC(ed.y, ed.mo - 1, ed.d) < Date.UTC(sd.y, sd.mo - 1, sd.d)) problems.push('The end date is before the start date.');
      } else {
        const st = parseTime(startTime.value);
        let et = parseTime(endTime.value);
        if (!st) problems.push('Choose a start time, or tick All-day event.');
        if (st && !et) {
          et = { h: (st.h + 1) % 24, mi: st.mi };
          if (st.h === 23) ed = addDays(ed.y, ed.mo, ed.d, 1);
        }
        if (st && et) {
          start = { ...sd, ...st, s: 0 };
          end = { ...ed, ...et, s: 0 };
        }
      }
    }

    let startT = 0;
    let endT = 0;
    if (start && end) {
      const instant = (w: Wall) =>
        zone === 'UTC' || zone === 'floating' || allDay ? Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s) : wallToUtc(zone, w);
      startT = instant(start);
      endT = instant(end);
      if (!allDay && endT <= startT) problems.push('The end must be after the start. For an event that crosses midnight, move the end date to the next day.');
    }

    // Recurrence
    let rrule: string | null = null;
    let untilYear = start?.y ?? new Date().getFullYear();
    const freq = freqSel.value;
    if (freq && start) {
      const interval = Math.round(Number(intervalIn.value));
      const parts = [`FREQ=${freq}`];
      if (!(interval >= 1 && interval <= 99)) problems.push('Repeat every 1 to 99 units.');
      else if (interval > 1) parts.push(`INTERVAL=${interval}`);
      if (freq === 'WEEKLY') {
        const own = WEEKDAYS[new Date(Date.UTC(start.y, start.mo - 1, start.d)).getUTCDay()]!;
        const picked = dayBoxes.filter((b) => b.checked).map((b) => b.value);
        const set = [...new Set([own, ...picked])];
        const order = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
        if (set.length > 1) parts.push(`BYDAY=${set.sort((a, b) => order.indexOf(a) - order.indexOf(b)).join(',')}`);
      }
      if (endKind.value === 'count') {
        const count = Math.round(Number(countIn.value));
        if (!(count >= 1 && count <= 730)) problems.push('Occurrences must be between 1 and 730.');
        else parts.push(`COUNT=${count}`);
        const per = freq === 'DAILY' ? 1 / 365 : freq === 'WEEKLY' ? 7 / 365 : 1 / 12;
        untilYear = start.y + Math.ceil((count || 1) * (interval || 1) * per) + 1;
      } else {
        const u = parseDate(untilIn.value);
        if (!u) problems.push('Choose the last date for the repeats.');
        else if (Date.UTC(u.y, u.mo - 1, u.d) < Date.UTC(start.y, start.mo - 1, start.d)) problems.push('The last repeat date is before the start date.');
        else {
          untilYear = u.y;
          // UNTIL takes the same form as DTSTART: a date, floating time, or UTC.
          if (allDay) parts.push(`UNTIL=${basicDate(u.y, u.mo, u.d)}`);
          else if (zone === 'floating') parts.push(`UNTIL=${basicDate(u.y, u.mo, u.d)}T235959`);
          else {
            const lastMoment = { ...u, h: 23, mi: 59, s: 59 };
            parts.push(`UNTIL=${basicUtc(zone === 'UTC' ? Date.UTC(u.y, u.mo - 1, u.d, 23, 59, 59) : wallToUtc(zone, lastMoment))}`);
          }
        }
      }
      rrule = parts.join(';');
    }

    let url = urlIn.value.trim();
    if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = `https://${url}`;
    if (url) {
      try {
        url = new URL(url).href;
      } catch {
        problems.push('The link is not a valid web address.');
      }
    }

    whenError.textContent = problems.join(' ');
    if (!title || problems.length || !start || !end) return null;
    return {
      title,
      allDay,
      zone,
      start,
      end,
      startT,
      endT,
      location: locationIn.value.trim(),
      url,
      desc: descIn.value.trim(),
      alarm: alarmSel.value,
      rrule,
      untilYear,
    };
  }

  // ---------------------------------------------------------------------------
  // Building the file and the links
  // ---------------------------------------------------------------------------

  function buildIcs(e: Event): string {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PrivacyKit//Calendar Event Generator//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    const zoned = !e.allDay && e.zone !== 'UTC' && e.zone !== 'floating';
    if (zoned) lines.push(...vtimezone(e.zone, e.start.y, Math.min(e.untilYear, e.start.y + 30)));
    const when = (name: string, w: Wall, t: number) => {
      if (e.allDay) return `${name};VALUE=DATE:${basicDate(w.y, w.mo, w.d)}`;
      if (e.zone === 'UTC') return `${name}:${basicUtc(t)}`;
      if (e.zone === 'floating') return `${name}:${basic(w)}`;
      return `${name};TZID=${e.zone}:${basic(w)}`;
    };
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${basicUtc(Date.now())}`,
      when('DTSTART', e.start, e.startT),
      when('DTEND', e.end, e.endT),
      `SUMMARY:${escText(e.title)}`
    );
    if (e.location) lines.push(`LOCATION:${escText(e.location)}`);
    if (e.desc) lines.push(`DESCRIPTION:${escText(e.desc)}`);
    if (e.url) lines.push(`URL:${e.url}`);
    if (e.rrule) lines.push(`RRULE:${e.rrule}`);
    if (e.alarm) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escText(e.title)}`, `TRIGGER:${e.alarm === 'PT0M' ? 'PT0M' : `-${e.alarm}`}`, 'END:VALARM');
    }
    lines.push('END:VEVENT', 'END:VCALENDAR');
    return `${lines.map(fold).join('\r\n')}\r\n`;
  }

  function details(e: Event): string {
    return [e.desc, e.url].filter(Boolean).join('\n\n');
  }

  function googleLink(e: Event): string {
    const p = new URLSearchParams({ action: 'TEMPLATE', text: e.title });
    if (e.allDay) p.set('dates', `${basicDate(e.start.y, e.start.mo, e.start.d)}/${basicDate(e.end.y, e.end.mo, e.end.d)}`);
    else if (e.zone === 'UTC') p.set('dates', `${basicUtc(e.startT)}/${basicUtc(e.endT)}`);
    else {
      p.set('dates', `${basic(e.start)}/${basic(e.end)}`);
      if (e.zone !== 'floating') p.set('ctz', e.zone);
    }
    const d = details(e);
    if (d) p.set('details', d);
    if (e.location) p.set('location', e.location);
    if (e.rrule) p.set('recur', `RRULE:${e.rrule}`);
    return `https://calendar.google.com/calendar/render?${p.toString()}`;
  }

  function outlookLink(base: string, e: Event): string {
    const p = new URLSearchParams({ rru: 'addevent', subject: e.title });
    const isoWall = (w: Wall) => `${w.y}-${pad2(w.mo)}-${pad2(w.d)}T${pad2(w.h)}:${pad2(w.mi)}:00`;
    if (e.allDay) {
      p.set('startdt', `${e.start.y}-${pad2(e.start.mo)}-${pad2(e.start.d)}`);
      p.set('enddt', `${e.end.y}-${pad2(e.end.mo)}-${pad2(e.end.d)}`);
      p.set('allday', 'true');
    } else if (e.zone === 'floating') {
      p.set('startdt', isoWall(e.start));
      p.set('enddt', isoWall(e.end));
    } else {
      p.set('startdt', new Date(e.startT).toISOString().replace('.000Z', 'Z'));
      p.set('enddt', new Date(e.endT).toISOString().replace('.000Z', 'Z'));
    }
    const d = details(e);
    if (d) p.set('body', d);
    if (e.location) p.set('location', e.location);
    return `${base}?${p.toString()}`;
  }

  function setLink(a: HTMLAnchorElement, text: HTMLElement, href: string | null): void {
    if (href) {
      a.href = href;
      a.removeAttribute('aria-disabled');
      text.textContent = href;
    } else {
      a.removeAttribute('href');
      a.setAttribute('aria-disabled', 'true');
      text.textContent = '';
    }
  }

  function describeRepeat(e: Event): string {
    if (!e.rrule) return '';
    const unit = freqSel.value === 'DAILY' ? 'day' : freqSel.value === 'WEEKLY' ? 'week' : 'month';
    const n = Number(intervalIn.value) || 1;
    const every = n === 1 ? `every ${unit}` : `every ${n} ${unit}s`;
    const stop = endKind.value === 'count' ? `${countIn.value} times in all` : `until ${untilIn.value}`;
    const monthEnd = freqSel.value === 'MONTHLY' && e.start.d > 28 ? ` Months with no day ${e.start.d} are skipped, as the standard specifies.` : '';
    return `Repeats ${every}, ${stop}: RRULE:${e.rrule}.${monthEnd}`;
  }

  let ics = '';

  function update(): void {
    sync();
    const e = read();
    if (!e) {
      ics = '';
      output.value = '';
      downloadBtn.disabled = true;
      copyBtn.disabled = true;
      checkEl.textContent = 'Fix the highlighted fields and the file is rebuilt.';
      for (const [a, t] of [
        [google, googleUrl],
        [outlook, outlookUrl],
        [office, officeUrl],
      ] as const)
        setLink(a, t, null);
      repeatSummary.textContent = '';
      return;
    }
    ics = buildIcs(e);
    output.value = ics;
    downloadBtn.disabled = false;
    copyBtn.disabled = false;
    const v = verify(ics);
    checkEl.textContent = v.problems.length
      ? `Check failed: ${v.problems.join('; ')}.`
      : `Checked by parsing it back: ${v.events.length} event, ${v.components.length} components, ${v.physicalLines} lines, CRLF endings, longest line ${v.longest} octets (limit 75).`;
    setLink(google, googleUrl, googleLink(e));
    setLink(outlook, outlookUrl, outlookLink('https://outlook.live.com/calendar/0/action/compose', e));
    setLink(office, officeUrl, outlookLink('https://outlook.office.com/calendar/0/action/compose', e));
    linksNote.textContent = e.rrule
      ? `${LINKS_NOTE} Outlook links cannot carry a repeat rule, so they add only the first occurrence; the .ics file and the Google link keep it.`
      : e.alarm
        ? `${LINKS_NOTE} Reminders travel only in the .ics file; each calendar applies its own default reminder to linked events.`
        : LINKS_NOTE;
    repeatSummary.textContent = describeRepeat(e);
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(update, 120);
  };

  for (const el of [titleIn, locationIn, urlIn, descIn, intervalIn, countIn]) el.addEventListener('input', soon);
  for (const el of [allDayIn, endDate, endTime, zoneSel, alarmSel, freqSel, endKind, untilIn, ...dayBoxes]) {
    el.addEventListener('change', update);
  }

  // Moving the start drags the end with it, keeping the duration.
  let lastStart = { date: startDate.value, time: startTime.value };
  for (const el of [startDate, startTime]) {
    el.addEventListener('change', () => {
      const a = parseDate(lastStart.date);
      const b = parseDate(startDate.value);
      const at = parseTime(lastStart.time);
      const bt = parseTime(startTime.value);
      const ed = parseDate(endDate.value);
      const et = parseTime(endTime.value);
      if (a && b && at && bt && ed && et) {
        const delta = Date.UTC(b.y, b.mo - 1, b.d, bt.h, bt.mi) - Date.UTC(a.y, a.mo - 1, a.d, at.h, at.mi);
        const moved = new Date(Date.UTC(ed.y, ed.mo - 1, ed.d, et.h, et.mi) + delta);
        endDate.value = `${moved.getUTCFullYear()}-${pad2(moved.getUTCMonth() + 1)}-${pad2(moved.getUTCDate())}`;
        endTime.value = `${pad2(moved.getUTCHours())}:${pad2(moved.getUTCMinutes())}`;
      }
      lastStart = { date: startDate.value, time: startTime.value };
      update();
    });
  }

  // A textarea turns CRLF into LF, so copy from the built string, not the box.
  copyBtn.addEventListener('click', () => {
    if (ics) void copyText(ics);
  });

  downloadBtn.addEventListener('click', () => {
    if (!ics) return;
    const slug =
      titleIn.value
        .trim()
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^\w\s-]/g, '')
        .replace(/[\s_]+/g, '-')
        .slice(0, 50) || 'event';
    downloadText(ics, `${slug}.ics`, 'text/calendar');
  });

  update();
}
