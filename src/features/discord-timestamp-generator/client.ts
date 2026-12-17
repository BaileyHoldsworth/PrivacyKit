import { $, $$ } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';

export const STYLES = [
  { id: 'st', code: 't', name: 'Short time' },
  { id: 'lt', code: 'T', name: 'Long time' },
  { id: 'sd', code: 'd', name: 'Short date' },
  { id: 'ld', code: 'D', name: 'Long date' },
  { id: 'sf', code: 'f', name: 'Short date/time' },
  { id: 'lf', code: 'F', name: 'Long date/time' },
  { id: 'rel', code: 'R', name: 'Relative time' },
] as const;

const DATE_OPTS: Record<string, Intl.DateTimeFormatOptions> = {
  d: { day: '2-digit', month: '2-digit', year: 'numeric' },
  D: { day: 'numeric', month: 'long', year: 'numeric' },
  F: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
};

/** 24-hour locales show "09:30" in Discord, 12-hour ones "9:30 AM". */
function timeOpts(locale: string | undefined, seconds: boolean): Intl.DateTimeFormatOptions {
  let hc: string | undefined;
  try {
    hc = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle;
  } catch {
    hc = undefined;
  }
  const hour = hc === 'h23' || hc === 'h24' ? '2-digit' : 'numeric';
  return seconds ? { hour, minute: '2-digit', second: '2-digit' } : { hour, minute: '2-digit' };
}

/** JavaScript dates reach ±8.64e15 ms; anything beyond can't be shown. */
const MAX_SEC = 8.64e12;

/** Render one Discord style the way a client in `locale` would. */
export function formatStyle(ms: number, code: string, locale?: string): string {
  if (code === 'R') return relative(ms, Date.now(), locale);
  const time = (sec: boolean): string => new Intl.DateTimeFormat(locale, timeOpts(locale, sec)).format(ms);
  const date = (k: string): string => new Intl.DateTimeFormat(locale, DATE_OPTS[k]).format(ms);
  if (code === 't') return time(false);
  if (code === 'T') return time(true);
  if (code === 'd' || code === 'D') return date(code);
  // f and F put the date and the short time side by side, as Discord's documentation shows them.
  return `${date(code === 'F' ? 'F' : 'D')} ${time(false)}`;
}

/** Relative wording with the same thresholds as moment.js, which Discord's relative style follows. */
export function relative(ms: number, now: number, locale?: string): string {
  const diff = (ms - now) / 1000;
  const sign = diff < 0 ? -1 : 1;
  const s = Math.abs(diff);
  const m = s / 60;
  const h = m / 60;
  const d = h / 24;
  let v: number;
  let unit: Intl.RelativeTimeFormatUnit;
  if (s < 45) [v, unit] = [Math.round(s), 'second'];
  else if (s < 90) [v, unit] = [1, 'minute'];
  else if (m < 45) [v, unit] = [Math.round(m), 'minute'];
  else if (m < 90) [v, unit] = [1, 'hour'];
  else if (h < 22) [v, unit] = [Math.round(h), 'hour'];
  else if (h < 36) [v, unit] = [1, 'day'];
  else if (d < 26) [v, unit] = [Math.round(d), 'day'];
  else if (d < 45) [v, unit] = [1, 'month'];
  else if (d < 320) [v, unit] = [Math.round(d / 30.4375), 'month'];
  else if (d < 548) [v, unit] = [1, 'year'];
  else [v, unit] = [Math.round(d / 365.25), 'year'];
  if (v === 0) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, 'second');
  return new Intl.RelativeTimeFormat(locale, { numeric: 'always' }).format(sign * v, unit);
}

export interface FoundTag {
  raw: string;
  sec: number;
  code: string | null;
  note?: string;
}

/** Every <t:…> tag in a message; a lone number is read as a bare Unix time. */
export function findTags(text: string): FoundTag[] {
  const out: FoundTag[] = [];
  const re = /<t:(-?\d{1,16})(?::([tTdDfFR]))?>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) && out.length < 50) {
    out.push({ raw: m[0], sec: Number(m[1]), code: m[2] ?? null });
  }
  if (!out.length) {
    const bare = /^\s*(-?\d{1,16})\s*$/.exec(text);
    if (bare) {
      const n = Number(bare[1]);
      if (Math.abs(n) >= 1e11) out.push({ raw: bare[1]!, sec: Math.floor(n / 1000), code: null, note: 'read as milliseconds' });
      else out.push({ raw: bare[1]!, sec: n, code: null });
    }
  }
  return out;
}

// ------------------------------------------------------------------ zones

interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsCache = new Map<string, Intl.DateTimeFormat>();
function partsFmt(zone: string): Intl.DateTimeFormat {
  let f = partsCache.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    partsCache.set(zone, f);
  }
  return f;
}

function wallParts(ms: number, zone: string): Wall {
  const p: Record<string, number> = {};
  for (const part of partsFmt(zone).formatToParts(ms)) if (part.type !== 'literal') p[part.type] = parseInt(part.value, 10);
  return { year: p.year ?? 1970, month: p.month ?? 1, day: p.day ?? 1, hour: (p.hour ?? 0) % 24, minute: p.minute ?? 0, second: p.second ?? 0 };
}

function wallToUTC(w: Wall): number {
  const d = new Date(Date.UTC(2000, w.month - 1, w.day, w.hour, w.minute, w.second));
  d.setUTCFullYear(w.year);
  return d.getTime();
}

const offsetMs = (ms: number, zone: string): number => wallToUTC(wallParts(ms, zone)) - ms;

/**
 * The instant whose wall clock in `zone` reads `w`. Tries the offsets in force
 * a day either side; a time repeated by a clock change takes its first
 * occurrence, and a time skipped by one lands just after the gap.
 */
function wallToEpoch(w: Wall, zone: string): number {
  const target = wallToUTC(w);
  const day = 86_400_000;
  const cands = [target - offsetMs(target, zone), target - offsetMs(target - day, zone), target - offsetMs(target + day, zone)];
  const exact = cands.filter((e) => wallToUTC(wallParts(e, zone)) === target);
  return exact.length ? Math.min(...exact) : Math.max(...cands);
}

function listZones(): string[] {
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] };
  try {
    if (typeof intl.supportedValuesOf === 'function') return intl.supportedValuesOf('timeZone');
  } catch {
    /* fall back below */
  }
  return ['UTC', 'America/Los_Angeles', 'America/Chicago', 'America/New_York', 'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland'];
}

// ------------------------------------------------------------------ DOM

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="discord-timestamp-generator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string): T => $<T>(`#${id}`, root)!;
  const dateIn = el<HTMLInputElement>('dts-date');
  const timeIn = el<HTMLInputElement>('dts-time');
  const zoneSel = el<HTMLSelectElement>('dts-zone');
  const errorEl = el('dts-error');
  const noteEl = el('dts-note');
  const localeSel = el<HTMLSelectElement>('dts-locale');
  const unixEl = el('dts-unix');
  const unixNote = el('dts-unix-note');
  const parseIn = el<HTMLTextAreaElement>('dts-parse');
  const parseErr = el('dts-parse-error');
  const parseOut = el<HTMLUListElement>('dts-parse-out');
  const quick = $$<HTMLButtonElement>('[data-dts-quick]', root);

  const pad = (n: number, w = 2): string => String(n).padStart(w, '0');
  const isoWall = (w: Wall): string =>
    `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)} ${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}`;

  // ---------- Zones ----------
  let localZone = 'UTC';
  try {
    localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    /* keep UTC */
  }
  const zones = listZones();
  if (!zones.includes('UTC')) zones.unshift('UTC');
  if (!zones.includes(localZone)) zones.push(localZone);
  zones.sort((a, b) => (a === 'UTC' ? -1 : b === 'UTC' ? 1 : a.localeCompare(b)));
  zoneSel.replaceChildren(
    ...zones.map((z) => {
      const o = document.createElement('option');
      o.value = z;
      o.textContent = z === localZone ? `${z.replace(/_/g, ' ')} (your time zone)` : z.replace(/_/g, ' ');
      return o;
    })
  );
  zoneSel.value = localZone;

  const locale = (): string | undefined => localeSel.value || undefined;

  // ---------- Generator ----------
  let current: number | null = null; // epoch ms of the chosen moment

  function readWall(): Wall | string {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIn.value);
    if (!d) return dateIn.value ? 'Enter a valid date.' : 'Pick a date.';
    const t = /^(\d{2}):(\d{2})(?::(\d{2}))?/.exec(timeIn.value);
    if (!t) return timeIn.value ? 'Enter a valid time.' : 'Pick a time.';
    return {
      year: Number(d[1]),
      month: Number(d[2]),
      day: Number(d[3]),
      hour: Number(t[1]),
      minute: Number(t[2]),
      second: Number(t[3] ?? 0),
    };
  }

  function writeWall(ms: number): void {
    const w = wallParts(ms, zoneSel.value);
    dateIn.value = `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}`;
    timeIn.value = `${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}`;
  }

  function setRows(sec: number | null): void {
    unixEl.textContent = sec === null ? '–' : String(sec);
    for (const s of STYLES) {
      $(`#dts-tag-${s.id}`, root)!.textContent = sec === null ? '–' : `<t:${sec}:${s.code}>`;
      $(`#dts-prev-${s.id}`, root)!.textContent = sec === null ? '–' : formatStyle(sec * 1000, s.code, locale());
    }
  }

  function render(): void {
    errorEl.textContent = '';
    noteEl.textContent = '';
    const w = readWall();
    if (typeof w === 'string') {
      errorEl.textContent = w;
      current = null;
      setRows(null);
      return;
    }
    const zone = zoneSel.value;
    const epoch = wallToEpoch(w, zone);
    if (!Number.isFinite(epoch)) {
      errorEl.textContent = 'That date is outside the range this tool can convert.';
      current = null;
      setRows(null);
      return;
    }
    const sec = Math.floor(epoch / 1000);
    current = sec * 1000;
    setRows(sec);
    unixNote.textContent = `${isoWall(wallParts(current, 'UTC'))} UTC`;

    // A wall time that DST skips (clocks jump forward) doesn't exist; say what was used instead.
    const back = wallParts(current, zone);
    const notes: string[] = [];
    if (back.hour !== w.hour || back.minute !== w.minute || back.day !== w.day) {
      notes.push(
        `${pad(w.hour)}:${pad(w.minute)} doesn't exist on that date in ${zone.replace(/_/g, ' ')} because the clocks jump forward, so the tags use ${pad(back.hour)}:${pad(back.minute)} instead.`
      );
    }
    if (sec < 0) notes.push('Dates before 1970 give a negative timestamp. Discord accepts them, but some bots and older clients do not.');
    noteEl.textContent = notes.join(' ');
  }

  function tickRelative(): void {
    if (current === null) return;
    $('#dts-prev-rel', root)!.textContent = relative(current, Date.now(), locale());
    for (const node of $$('[data-dts-rel]', parseOut)) node.textContent = relative(Number(node.dataset.dtsRel), Date.now(), locale());
  }

  for (const input of [dateIn, timeIn]) {
    input.addEventListener('input', render);
    input.addEventListener('change', render);
  }
  zoneSel.addEventListener('change', render);
  localeSel.addEventListener('change', () => {
    render();
    renderParse();
  });

  for (const b of quick) {
    b.addEventListener('click', () => {
      const kind = b.dataset.dtsQuick;
      const base = kind === 'now' || current === null ? Date.now() : current;
      const add = kind === 'hour' ? 3600e3 : kind === 'day' ? 86400e3 : kind === 'week' ? 7 * 86400e3 : 0;
      writeWall(kind === 'now' ? Math.floor(Date.now() / 1000) * 1000 : base + add);
      render();
    });
    b.disabled = false;
  }

  // ---------- Parser ----------
  const longFmt = (ms: number): string =>
    new Intl.DateTimeFormat(locale(), { dateStyle: 'full', timeStyle: 'long' }).format(ms);

  function renderParse(): void {
    parseErr.textContent = '';
    parseOut.replaceChildren();
    const text = parseIn.value;
    if (!text.trim()) return;
    const tags = findTags(text);
    if (!tags.length) {
      parseErr.textContent = 'No timestamp found. A Discord tag looks like <t:1798761600:R>, or paste the number on its own.';
      return;
    }
    for (const tag of tags) {
      const li = document.createElement('li');
      const cell = document.createElement('span');
      cell.className = 'dts-cell';
      const name = document.createElement('span');
      name.className = 'dts-name';
      const style = STYLES.find((s) => s.code === tag.code);
      name.textContent = style ? `${style.name} (${style.code})` : tag.note ? `Unix time, ${tag.note}` : tag.raw.startsWith('<') ? 'No style letter: short date/time (f)' : 'Unix time in seconds';
      const code = document.createElement('code');
      code.textContent = tag.raw;
      cell.append(name, code);

      const prev = document.createElement('span');
      prev.className = 'dts-preview';
      if (!Number.isFinite(tag.sec) || Math.abs(tag.sec) > MAX_SEC) {
        prev.textContent = 'Outside the range a date can show, so Discord would display the raw tag.';
        li.append(cell, prev);
        parseOut.append(li);
        continue;
      }
      const ms = tag.sec * 1000;
      const main = document.createElement('span');
      main.textContent = `${longFmt(ms)}, `;
      const rel = document.createElement('span');
      rel.dataset.dtsRel = String(ms);
      rel.textContent = relative(ms, Date.now(), locale());
      const utc = document.createElement('span');
      utc.textContent = ` (${isoWall(wallParts(ms, 'UTC'))} UTC)`;
      prev.append(main, rel, utc);

      const actions = document.createElement('span');
      actions.className = 'action-row';
      const load = document.createElement('button');
      load.type = 'button';
      load.className = 'btn btn-ghost btn-sm';
      load.textContent = 'Load';
      load.setAttribute('aria-label', `Load ${tag.raw} into the generator`);
      load.addEventListener('click', () => {
        writeWall(ms);
        render();
        dateIn.focus();
      });
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.className = 'btn btn-ghost btn-sm';
      copy.textContent = 'Copy';
      copy.setAttribute('aria-label', `Copy the date for ${tag.raw}`);
      copy.addEventListener('click', () => void copyText(prev.textContent ?? ''));
      actions.append(load, copy);
      li.append(cell, prev, actions);
      parseOut.append(li);
    }
  }
  parseIn.addEventListener('input', renderParse);

  // ---------- Start: the next whole hour in the visitor's zone ----------
  const startMs = Math.ceil(Date.now() / 3600e3) * 3600e3;
  writeWall(startMs);
  render();
  window.setInterval(tickRelative, 1000);
}
