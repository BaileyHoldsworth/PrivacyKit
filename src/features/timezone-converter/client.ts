import { $, onInput } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import {
  TZ_ABBRS,
  fmtOffset,
  offsetMinutes,
  partsToUTC,
  wallParts,
  type WallParts,
} from '../../data/timezone-pairs';

/**
 * The instant whose wall clock in `zone` reads `wallUTC` (the wall time
 * encoded with Date.UTC). Tries the offsets in force a day either side: a
 * time repeated by a fall-back takes its first occurrence, and a time skipped
 * by a spring-forward lands past the gap (01:30 on London's change night
 * becomes 02:30 BST). Works the same east and west of UTC.
 */
function wallToEpoch(wallUTC: number, zone: string): number {
  const before = offsetMinutes(zone, wallUTC - 86_400_000);
  const after = offsetMinutes(zone, wallUTC + 86_400_000);
  const valid = [...new Set([before, after])]
    .map((o) => wallUTC - o * 60_000)
    .filter((e) => wallUTC - offsetMinutes(zone, e) * 60_000 === e)
    .sort((a, b) => a - b);
  return valid[0] ?? wallUTC - before * 60_000;
}

const root = document.querySelector<HTMLElement>('[data-tool="timezone-converter"]');

if (root) {
  const dtInput = $<HTMLInputElement>('#tz-datetime', root)!;
  const nowBtn = $<HTMLButtonElement>('#tz-now', root)!;
  const sourceInput = $<HTMLInputElement>('#tz-source', root)!;
  const sourceList = $<HTMLUListElement>('#tz-source-list', root)!;
  const timeHint = $('#tz-time-hint', root)!;
  const timeError = $('#tz-time-error', root)!;
  const searchInput = $<HTMLInputElement>('#tz-zone-search', root)!;
  const searchList = $<HTMLUListElement>('#tz-zone-list', root)!;
  const addBtn = $<HTMLButtonElement>('#tz-add', root)!;
  const addError = $('#tz-add-error', root)!;
  const results = $<HTMLUListElement>('#tz-results', root)!;
  const copyAllBtn = $<HTMLButtonElement>('#tz-copy-all', root)!;
  const linkBtn = $<HTMLButtonElement>('#tz-link', root)!;
  const strip = $<HTMLTableElement>('#tz-strip', root)!;
  const overlapEl = $('#tz-overlap', root)!;

  const STORAGE_KEY = 'pk-tz-zones';
  const MAX_ZONES = 20;
  const DT_RE = /^(\d{4,6})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
  const pad = (n: number, w = 2): string => String(n).padStart(w, '0');

  /** For browsers without Intl.supportedValuesOf (pre-2022). */
  const FALLBACK_ZONES = [
    'UTC', 'America/Los_Angeles', 'America/Denver', 'America/Chicago', 'America/New_York',
    'America/Sao_Paulo', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid',
    'Europe/Moscow', 'Africa/Johannesburg', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore',
    'Asia/Shanghai', 'Asia/Tokyo', 'Asia/Seoul', 'Australia/Perth', 'Australia/Sydney', 'Pacific/Auckland',
  ];

  /** Places people search for that are not the city an IANA zone is named after. */
  const CITY_ALIASES: Record<string, string> = {
    'New York City': 'America/New_York', NYC: 'America/New_York', Boston: 'America/New_York',
    Washington: 'America/New_York', 'Washington DC': 'America/New_York', Atlanta: 'America/New_York',
    Miami: 'America/New_York', Philadelphia: 'America/New_York', Montreal: 'America/Toronto',
    Ottawa: 'America/Toronto', Dallas: 'America/Chicago', Houston: 'America/Chicago', Austin: 'America/Chicago',
    'San Francisco': 'America/Los_Angeles', 'Silicon Valley': 'America/Los_Angeles', 'San Diego': 'America/Los_Angeles',
    Seattle: 'America/Los_Angeles', 'Las Vegas': 'America/Los_Angeles', Portland: 'America/Los_Angeles',
    LA: 'America/Los_Angeles', 'Salt Lake City': 'America/Denver', Hawaii: 'Pacific/Honolulu',
    'Rio de Janeiro': 'America/Sao_Paulo', Mumbai: 'Asia/Kolkata', Bombay: 'Asia/Kolkata', Delhi: 'Asia/Kolkata',
    'New Delhi': 'Asia/Kolkata', Bangalore: 'Asia/Kolkata', Bengaluru: 'Asia/Kolkata', Chennai: 'Asia/Kolkata',
    Hyderabad: 'Asia/Kolkata', Pune: 'Asia/Kolkata', India: 'Asia/Kolkata', Beijing: 'Asia/Shanghai',
    Shenzhen: 'Asia/Shanghai', Guangzhou: 'Asia/Shanghai', China: 'Asia/Shanghai', Osaka: 'Asia/Tokyo',
    Kyoto: 'Asia/Tokyo', Japan: 'Asia/Tokyo', Hanoi: 'Asia/Bangkok', Saigon: 'Asia/Ho_Chi_Minh',
    'Abu Dhabi': 'Asia/Dubai', 'Tel Aviv': 'Asia/Jerusalem', 'Cape Town': 'Africa/Johannesburg',
    Melbourne: 'Australia/Melbourne', Canberra: 'Australia/Sydney', 'Gold Coast': 'Australia/Brisbane',
    Wellington: 'Pacific/Auckland', 'New Zealand': 'Pacific/Auckland', Munich: 'Europe/Berlin',
    Frankfurt: 'Europe/Berlin', Hamburg: 'Europe/Berlin', Germany: 'Europe/Berlin', Barcelona: 'Europe/Madrid',
    Milan: 'Europe/Rome', Geneva: 'Europe/Zurich', Manchester: 'Europe/London', Edinburgh: 'Europe/London',
    UK: 'Europe/London', England: 'Europe/London', 'St Petersburg': 'Europe/Moscow', Kiev: 'Europe/Kyiv',
  };

  /** Abbreviations beyond the ones the /time/ pages cover. */
  const EXTRA_ABBRS: Record<string, [string, string]> = {
    ET: ['America/New_York', 'Eastern Time'],
    CT: ['America/Chicago', 'Central Time'],
    MT: ['America/Denver', 'Mountain Time'],
    PT: ['America/Los_Angeles', 'Pacific Time'],
    AKST: ['America/Anchorage', 'Alaska Time'],
    AKDT: ['America/Anchorage', 'Alaska Time'],
    HST: ['Pacific/Honolulu', 'Hawaii Time'],
    AST: ['America/Halifax', 'Atlantic Time'],
    ADT: ['America/Halifax', 'Atlantic Time'],
    NST: ['America/St_Johns', 'Newfoundland Time'],
    BRT: ['America/Sao_Paulo', 'Brasília Time'],
    ART: ['America/Argentina/Buenos_Aires', 'Argentina Time'],
    WET: ['Europe/Lisbon', 'Western European Time'],
    EET: ['Europe/Athens', 'Eastern European Time'],
    EEST: ['Europe/Athens', 'Eastern European Summer Time'],
    MSK: ['Europe/Moscow', 'Moscow Time'],
    WAT: ['Africa/Lagos', 'West Africa Time'],
    CAT: ['Africa/Maputo', 'Central Africa Time'],
    EAT: ['Africa/Nairobi', 'East Africa Time'],
    SAST: ['Africa/Johannesburg', 'South Africa Time'],
    GST: ['Asia/Dubai', 'Gulf Time'],
    PKT: ['Asia/Karachi', 'Pakistan Time'],
    NPT: ['Asia/Kathmandu', 'Nepal Time'],
    ICT: ['Asia/Bangkok', 'Indochina Time'],
    WIB: ['Asia/Jakarta', 'Western Indonesia Time'],
    KST: ['Asia/Seoul', 'Korea Time'],
    ACST: ['Australia/Adelaide', 'Australian Central Time'],
    ACDT: ['Australia/Adelaide', 'Australian Central Time'],
    AEDT: ['Australia/Sydney', 'Australian Eastern Daylight Time'],
  };

  const validCache = new Map<string, boolean>();
  function isValidZone(zone: string): boolean {
    let ok = validCache.get(zone);
    if (ok === undefined) {
      try {
        new Intl.DateTimeFormat('en-US', { timeZone: zone });
        ok = true;
      } catch {
        ok = false;
      }
      validCache.set(zone, ok);
    }
    return ok;
  }

  function listZones(): string[] {
    const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'timeZone') => string[] };
    if (typeof intl.supportedValuesOf === 'function') {
      try {
        return intl.supportedValuesOf('timeZone');
      } catch {
        /* fall through to the static list */
      }
    }
    return FALLBACK_ZONES.slice();
  }

  /**
   * Chromium's Intl still reports some zones by their pre-rename IANA ids
   * (Asia/Calcutta for Asia/Kolkata). Show the current names, and keep the
   * old city names searchable as aliases.
   */
  const RENAMED: Record<string, string> = {
    'Asia/Calcutta': 'Asia/Kolkata',
    'Asia/Katmandu': 'Asia/Kathmandu',
    'Asia/Saigon': 'Asia/Ho_Chi_Minh',
    'Asia/Rangoon': 'Asia/Yangon',
    'Asia/Dacca': 'Asia/Dhaka',
    'Asia/Thimbu': 'Asia/Thimphu',
    'Asia/Ulan_Bator': 'Asia/Ulaanbaatar',
    'Europe/Kiev': 'Europe/Kyiv',
    'Atlantic/Faeroe': 'Atlantic/Faroe',
    'America/Godthab': 'America/Nuuk',
    'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
    'America/Indianapolis': 'America/Indiana/Indianapolis',
    'America/Louisville': 'America/Kentucky/Louisville',
    'Pacific/Enderbury': 'Pacific/Kanton',
    'Pacific/Ponape': 'Pacific/Pohnpei',
    'Pacific/Truk': 'Pacific/Chuuk',
  };
  const modern = (zone: string): string => {
    const m = RENAMED[zone];
    return m && isValidZone(m) ? m : zone;
  };

  const localZone = ((): string => {
    try {
      return modern(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    } catch {
      return 'UTC';
    }
  })();

  const zones = [...new Set(listZones().map(modern))];
  for (const z of [localZone, 'UTC']) if (!zones.includes(z)) zones.push(z);
  zones.sort();

  // ---------------------------------------------------------- naming & search

  function zoneName(zone: string): string {
    if (zone === 'UTC' || zone === 'Etc/UTC') return 'UTC';
    const etc = /^Etc\/GMT([+-])(\d{1,2})$/.exec(zone);
    if (etc) return fmtOffset((etc[1] === '+' ? -1 : 1) * Number(etc[2]) * 60);
    if (zone === 'Etc/GMT') return 'GMT';
    return (zone.split('/').pop() ?? zone).replace(/_/g, ' ');
  }

  function zoneLabel(zone: string): string {
    const name = zoneName(zone);
    return name === zone ? name : `${name} (${zone})`;
  }

  interface Option {
    zone: string;
    name: string;
    detail: string;
    /** Abbreviation entries match by code first. */
    code?: string;
    norm: string;
    normZone: string;
  }

  const norm = (s: string): string => s.toLowerCase().replace(/[_/]+/g, ' ').replace(/\s+/g, ' ').trim();

  const options: Option[] = [];
  const seen = new Set<string>();
  function addOption(o: Omit<Option, 'norm' | 'normZone'>): void {
    if (!isValidZone(o.zone)) return;
    const key = `${o.code ?? o.name}|${o.zone}`;
    if (seen.has(key)) return;
    seen.add(key);
    options.push({ ...o, norm: norm(o.name), normZone: norm(o.zone) });
  }

  for (const abbr of Object.values(TZ_ABBRS)) {
    addOption({ zone: abbr.zone, name: abbr.code, code: abbr.code, detail: `${abbr.titleName}, ${abbr.zone}` });
    for (const c of [abbr.std, abbr.dst]) {
      if (c && !(c in TZ_ABBRS)) addOption({ zone: abbr.zone, name: c, code: c, detail: `${abbr.titleName}, ${abbr.zone}` });
    }
  }
  for (const [code, [zone, title]] of Object.entries(EXTRA_ABBRS)) {
    if (!(code in TZ_ABBRS)) addOption({ zone, name: code, code, detail: `${title}, ${zone}` });
  }
  for (const zone of zones) {
    addOption({ zone, name: zoneName(zone), detail: zone === 'UTC' ? 'Coordinated Universal Time' : zone });
  }
  for (const [name, zone] of Object.entries(CITY_ALIASES)) addOption({ zone, name, detail: zone });
  for (const [old, zone] of Object.entries(RENAMED)) addOption({ zone: modern(old), name: zoneName(old), detail: modern(zone) });

  /** "UTC+5:30", "GMT-8", "+10": zones currently at that offset, plus a fixed Etc zone for whole hours. */
  function offsetOptions(q: string): Option[] {
    const m = /^(?:utc|gmt)?\s*([+-−])\s*(\d{1,2})(?::?(\d{2}))?$/i.exec(q.trim());
    if (!m) return [];
    const sign = m[1] === '+' ? 1 : -1;
    const min = sign * (Number(m[2]) * 60 + Number(m[3] ?? 0));
    if (Math.abs(min) > 14 * 60) return [];
    const out: Option[] = [];
    if (min % 60 === 0) {
      const etc = min === 0 ? 'UTC' : `Etc/GMT${min > 0 ? '-' : '+'}${Math.abs(min / 60)}`;
      if (isValidZone(etc)) {
        out.push({ zone: etc, name: fmtOffset(min), detail: 'Fixed offset, never changes for daylight saving', norm: '', normZone: '' });
      }
    }
    const now = Date.now();
    for (const zone of zones) {
      if (out.length >= 8) break;
      if (zone.startsWith('Etc/') || zone === 'UTC') continue;
      if (offsetMinutes(zone, now) === min) out.push({ zone, name: zoneName(zone), detail: `${zone}, ${fmtOffset(min)} today`, norm: '', normZone: '' });
    }
    return out;
  }

  function search(query: string): Option[] {
    const q = norm(query);
    if (!q) return [];
    const offs = offsetOptions(query);
    if (offs.length) return offs;
    const up = query.trim().toUpperCase();
    const scored: [number, Option][] = [];
    for (const o of options) {
      let s = -1;
      if (o.code) {
        if (o.code === up) s = 0;
        else if (up.length >= 2 && o.code.startsWith(up)) s = 4;
        else if (q.length >= 3 && norm(o.detail).includes(q)) s = 6;
      } else if (o.norm === q || o.normZone === q) s = 1;
      else if (o.norm.startsWith(q)) s = 2;
      else if (o.norm.includes(` ${q}`)) s = 3;
      else if (o.normZone.includes(q)) s = 5;
      if (s >= 0) scored.push([s, o]);
    }
    scored.sort((a, b) => a[0] - b[0] || a[1].name.length - b[1].name.length || a[1].name.localeCompare(b[1].name));
    const out: Option[] = [];
    const zonesShown = new Set<string>();
    for (const [, o] of scored) {
      // One row per zone, except that an abbreviation and its city may both appear.
      const k = `${o.code ? 'c' : 'z'}|${o.zone}`;
      if (zonesShown.has(k)) continue;
      zonesShown.add(k);
      out.push(o);
      if (out.length >= 8) break;
    }
    return out;
  }

  // ---------------------------------------------------------------- combobox

  interface Combo {
    current(): Option | undefined;
    open(): void;
    close(): void;
    items(): Option[];
  }

  let comboSeq = 0;
  function combo(input: HTMLInputElement, list: HTMLUListElement, onPick: (o: Option) => void): Combo {
    let items: Option[] = [];
    let active = -1;
    const prefix = `tz-opt-${++comboSeq}`;

    function close(): void {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }

    function render(): void {
      list.replaceChildren(
        ...items.map((o, i) => {
          const li = document.createElement('li');
          li.id = `${prefix}-${i}`;
          li.setAttribute('role', 'option');
          li.setAttribute('aria-selected', String(i === active));
          const name = document.createElement('span');
          name.className = 'tz-s-name';
          name.textContent = o.name;
          const detail = document.createElement('span');
          detail.className = 'tz-s-detail';
          const off = fmtOffset(offsetMinutes(o.zone, Date.now()));
          detail.textContent = o.detail.includes('UTC') || o.detail.startsWith('Fixed') ? o.detail : `${o.detail}, ${off} now`;
          li.append(name, detail);
          li.addEventListener('click', () => pick(i));
          return li;
        })
      );
      const open = items.length > 0;
      list.hidden = !open;
      input.setAttribute('aria-expanded', String(open));
      if (open && active >= 0) {
        input.setAttribute('aria-activedescendant', `${prefix}-${active}`);
        list.children[active]?.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    }

    function pick(i: number): void {
      const o = items[i];
      if (!o) return;
      close();
      onPick(o);
    }

    input.addEventListener('input', () => {
      items = search(input.value);
      active = items.length ? 0 : -1;
      render();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (list.hidden) {
          items = search(input.value);
          active = items.length ? 0 : -1;
        } else if (items.length) {
          active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        }
        render();
      } else if (e.key === 'Escape' && !list.hidden) {
        e.preventDefault();
        close();
      } else if (e.key === 'Enter' && !list.hidden && active >= 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        pick(active);
      }
    });
    // Keep focus in the input while an option is clicked.
    list.addEventListener('mousedown', (e) => e.preventDefault());
    input.addEventListener('blur', () => close());

    function open(): void {
      items = search(input.value);
      active = items.length ? 0 : -1;
      render();
    }

    return { current: () => (list.hidden ? undefined : items[active]), close, open, items: () => items };
  }

  // ------------------------------------------------------------- state & URL

  function defaultZones(): string[] {
    const base = localZone === 'UTC' ? ['UTC', 'America/New_York', 'Europe/London'] : [localZone, 'UTC'];
    return [...new Set(base)].filter(isValidZone);
  }

  function cleanList(list: unknown): string[] {
    if (!Array.isArray(list)) return [];
    return [...new Set(list.filter((z): z is string => typeof z === 'string' && isValidZone(z)).map(modern))].slice(0, MAX_ZONES);
  }

  function loadZones(): string[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const valid = cleanList(JSON.parse(raw));
        if (valid.length > 0) return valid;
      }
    } catch {
      /* corrupt JSON or storage blocked: fall back to defaults */
    }
    return defaultZones();
  }

  function saveZones(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(targetZones));
    } catch {
      /* private mode or quota: the list just won't persist */
    }
  }

  const params = new URLSearchParams(location.search);
  const urlTo = cleanList((params.get('to') ?? '').split(',').filter(Boolean));
  const urlFrom = params.get('from');
  const urlTime = params.get('t');

  let targetZones = urlTo.length ? urlTo : loadZones();
  let source = urlFrom && isValidZone(urlFrom) ? modern(urlFrom) : localZone;
  /** The address bar only starts tracking the selection once someone changes it (or arrived with a shared link). */
  let syncUrl = params.has('to') || params.has('from') || params.has('t');

  // Slashes and colons are legal in a query string; leaving them readable keeps shared links tidy.
  const enc = (s: string): string => encodeURIComponent(s).replace(/%2F/gi, '/').replace(/%3A/gi, ':');

  function writeUrl(): void {
    const q = [`t=${enc(dtInput.value)}`, `from=${enc(source)}`, `to=${targetZones.map(enc).join(',')}`].join('&');
    try {
      history.replaceState(history.state, '', `${location.pathname}?${q}${location.hash}`);
    } catch {
      /* sandboxed frames can refuse replaceState; the link button still copies */
    }
  }

  function touched(): void {
    syncUrl = true;
  }

  // ---------------------------------------------------------------- display

  const displayFmtCache = new Map<string, Intl.DateTimeFormat>();
  function displayFormatter(zone: string): Intl.DateTimeFormat {
    let fmt = displayFmtCache.get(zone);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat(undefined, {
        timeZone: zone,
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZoneName: 'short',
      });
      displayFmtCache.set(zone, fmt);
    }
    return fmt;
  }

  const shortZoneFmt = new Map<string, Intl.DateTimeFormat>();
  function abbrAt(zone: string, epoch: number): string {
    let fmt = shortZoneFmt.get(zone);
    if (!fmt) {
      fmt = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'short' });
      shortZoneFmt.set(zone, fmt);
    }
    const name = fmt.formatToParts(epoch).find((p) => p.type === 'timeZoneName')?.value ?? '';
    const off = fmtOffset(offsetMinutes(zone, epoch));
    return /^(GMT|UTC)/.test(name) || !name ? off : `${name}, ${off}`;
  }

  /** Whole days since the epoch for a wall-clock date, for the +1d/−1d badge. */
  function dayNumber(p: Pick<WallParts, 'year' | 'month' | 'day'>): number {
    const d = new Date(Date.UTC(2000, p.month - 1, p.day));
    d.setUTCFullYear(p.year);
    return Math.floor(d.getTime() / 86_400_000);
  }

  function setSourceField(): void {
    sourceInput.value = zoneLabel(source) + (source === localZone ? ', your zone' : '');
  }

  // --------------------------------------------------------------- rendering

  interface Converted {
    zone: string;
    formatted: string;
    dayDiff: number;
  }

  let lastConverted: Converted[] = [];

  function renderRows(epoch: number | null, srcDay: number): void {
    lastConverted = [];
    const items: HTMLLIElement[] = [];
    for (const zone of targetZones) {
      const li = document.createElement('li');
      const place = document.createElement('span');
      place.className = 'tz-place';
      const strong = document.createElement('strong');
      strong.textContent = zoneName(zone);
      const small = document.createElement('small');
      const bits = [zoneName(zone) === zone ? '' : zone, epoch === null ? '' : abbrAt(zone, epoch), zone === source ? 'source' : ''];
      small.textContent = bits.filter(Boolean).join(' · ');
      place.append(strong, small);

      const time = document.createElement('code');
      li.append(place, time);
      let row: Converted | null = null;
      if (epoch !== null) {
        row = { zone, formatted: displayFormatter(zone).format(epoch), dayDiff: dayNumber(wallParts(epoch, zone)) - srcDay };
        lastConverted.push(row);
        time.textContent = row.formatted;
        if (row.dayDiff !== 0) {
          const badge = document.createElement('span');
          badge.className = row.dayDiff > 0 ? 'badge badge-warn' : 'badge';
          badge.textContent = `${row.dayDiff > 0 ? '+' : '−'}${Math.abs(row.dayDiff)}d`;
          badge.title = `${Math.abs(row.dayDiff)} calendar day${Math.abs(row.dayDiff) === 1 ? '' : 's'} ${row.dayDiff > 0 ? 'ahead of' : 'behind'} the source date`;
          li.append(badge);
        }
      } else time.textContent = '–';

      const actions = document.createElement('span');
      actions.className = 'tz-row-actions';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-ghost btn-sm';
      copyBtn.textContent = 'Copy';
      copyBtn.setAttribute('aria-label', `Copy the time in ${zone}`);
      copyBtn.disabled = !row;
      copyBtn.addEventListener('click', () => {
        if (row) void copyText(`${row.formatted} (${zone})`);
      });
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'btn btn-ghost btn-sm';
      removeBtn.textContent = 'Remove';
      removeBtn.setAttribute('aria-label', `Remove ${zone} from the list`);
      removeBtn.addEventListener('click', () => {
        targetZones = targetZones.filter((z) => z !== zone);
        saveZones();
        touched();
        convert();
      });
      actions.append(copyBtn, removeBtn);
      li.append(actions);
      items.push(li);
    }
    if (items.length === 0) {
      const li = document.createElement('li');
      li.textContent = 'No zones yet. Add one above.';
      items.push(li);
    }
    results.replaceChildren(...items);
  }

  const WEEKDAY = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' });

  function hourClass(minOfDay: number): string {
    if (minOfDay >= 9 * 60 && minOfDay < 17 * 60) return 'tz-h-work';
    if ((minOfDay >= 7 * 60 && minOfDay < 9 * 60) || (minOfDay >= 17 * 60 && minOfDay < 22 * 60)) return 'tz-h-edge';
    return '';
  }

  function hhmm(h: number): string {
    return `${pad(h)}:00`;
  }

  function renderStrip(wall: WallParts | null): void {
    const body = document.createElement('tbody');
    if (!wall) {
      strip.replaceChildren(body);
      overlapEl.textContent = '';
      return;
    }
    const rows = [...new Set([source, ...targetZones])];
    const instants: number[] = [];
    for (let h = 0; h < 24; h++) instants.push(wallToEpoch(partsToUTC({ ...wall, hour: h, minute: 0, second: 0 }), source));
    const okAll = new Array<boolean>(24).fill(true);
    const srcName = zoneName(source);

    rows.forEach((zone, r) => {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = zoneName(zone);
      th.title = zone;
      tr.append(th);
      let prevDay = -1;
      instants.forEach((epoch, h) => {
        const p = wallParts(epoch, zone);
        const min = p.hour * 60 + p.minute;
        // A one-hour meeting must start and end inside 9 to 5.
        if (!(min >= 9 * 60 && min + 60 <= 17 * 60)) okAll[h] = false;
        const td = document.createElement('td');
        const cls = [hourClass(min)];
        if (h === wall.hour) cls.push('tz-h-pick');
        td.className = cls.filter(Boolean).join(' ');
        const btn = document.createElement('button');
        btn.type = 'button';
        if (r > 0) btn.tabIndex = -1;
        btn.setAttribute('aria-label', `Set the time to ${hhmm(h)} ${srcName} time (${pad(p.hour)}:${pad(p.minute)} in ${zoneName(zone)})`);
        const day = dayNumber(p);
        if (day !== prevDay) {
          const label = document.createElement('small');
          label.textContent = `${WEEKDAY.format(new Date(day * 86_400_000))} ${p.day}`;
          btn.append(label);
          if (prevDay !== -1) td.classList.add('tz-h-day');
        }
        prevDay = day;
        btn.append(p.minute ? `${p.hour}:${pad(p.minute)}` : String(p.hour));
        btn.addEventListener('click', () => {
          dtInput.value = `${pad(wall.year, 4)}-${pad(wall.month)}-${pad(wall.day)}T${pad(h)}:00`;
          touched();
          convert();
        });
        td.append(btn);
        tr.append(td);
      });
      body.append(tr);
    });
    strip.replaceChildren(body);

    // On a narrow screen the strip scrolls sideways: bring the chosen hour into view.
    const wrap = strip.parentElement!;
    const pickCell = body.querySelector<HTMLElement>('.tz-h-pick');
    const head = body.querySelector<HTMLElement>('th');
    if (pickCell && head && wrap.scrollWidth > wrap.clientWidth) {
      const visibleWidth = wrap.clientWidth - head.offsetWidth;
      const target = pickCell.offsetLeft - head.offsetWidth - (visibleWidth - pickCell.offsetWidth) / 2;
      wrap.scrollLeft = Math.max(0, target);
    }

    if (rows.length < 2) {
      overlapEl.textContent = 'Add another zone to see which hours suit everyone.';
      return;
    }
    const ranges: string[] = [];
    for (let h = 0; h < 24; h++) {
      if (!okAll[h]) continue;
      let end = h;
      while (end + 1 < 24 && okAll[end + 1]) end++;
      ranges.push(end === h ? hhmm(h) : `${hhmm(h)}–${hhmm(end)}`);
      h = end;
    }
    overlapEl.textContent = ranges.length
      ? `A one-hour meeting fits inside 9 am to 5 pm in every zone if it starts at ${ranges.join(' or ')} ${srcName} time.`
      : 'No one-hour slot on this day falls inside 9 am to 5 pm in every zone; the amber cells (7 to 9 am and 5 to 10 pm) are the next best.';
  }

  function convert(): void {
    timeError.textContent = '';
    timeHint.textContent = '';
    setSourceField();
    if (syncUrl) writeUrl();
    const raw = dtInput.value;
    if (raw === '') {
      renderRows(null, 0);
      renderStrip(null);
      timeHint.textContent = 'Pick a date and time above (or press "Set to now").';
      return;
    }
    const m = DT_RE.exec(raw);
    if (!m) {
      renderRows(null, 0);
      renderStrip(null);
      timeError.textContent = 'Enter a complete date and time, including the year.';
      return;
    }
    const year = parseInt(m[1]!, 10);
    if (year < 1 || year > 9999) {
      renderRows(null, 0);
      renderStrip(null);
      timeError.textContent = 'Enter a year between 1 and 9999.';
      return;
    }
    const wall: WallParts = {
      year,
      month: parseInt(m[2]!, 10),
      day: parseInt(m[3]!, 10),
      hour: parseInt(m[4]!, 10),
      minute: parseInt(m[5]!, 10),
      second: m[6] ? parseInt(m[6], 10) : 0,
    };

    const wallUTC = partsToUTC(wall);
    const epoch = wallToEpoch(wallUTC, source);
    // Spring-forward gap: the requested wall time never appears on the clock.
    if (partsToUTC(wallParts(epoch, source)) !== wallUTC) {
      timeHint.textContent =
        `Daylight saving skips that local time in ${zoneName(source)}, so it was ` +
        `converted from the moment the clock actually reaches, ${displayFormatter(source).format(epoch)}.`;
    }
    renderRows(epoch, dayNumber(wall));
    renderStrip(wall);
  }

  // ---------------------------------------------------------------- actions

  function addZone(zone: string): void {
    addError.textContent = '';
    if (targetZones.includes(zone)) {
      addError.textContent = `${zoneLabel(zone)} is already in the list.`;
      return;
    }
    if (targetZones.length >= MAX_ZONES) {
      addError.textContent = `The list is capped at ${MAX_ZONES} zones, so remove one first.`;
      return;
    }
    targetZones = [...targetZones, zone];
    saveZones();
    touched();
    searchInput.value = '';
    convert();
  }

  /** Add button or Enter with no suggestion highlighted: take the best match if it is clear-cut. */
  function addFromQuery(): void {
    addError.textContent = '';
    const query = searchInput.value.trim();
    if (query === '') {
      addError.textContent = 'Type a city, an abbreviation such as PST, or a zone name; suggestions appear as you type.';
      return;
    }
    if (query.length > 64) {
      addError.textContent = 'Time zone names are short: the longest is under 40 characters.';
      return;
    }
    const hits = searchCombo.current() ? [searchCombo.current()!] : search(query);
    const best = hits[0];
    if (!best) {
      addError.textContent = `Nothing matches “${query}”. Try a city (Lisbon), an abbreviation (CET) or a zone name (Europe/Lisbon).`;
      return;
    }
    const exact = norm(best.name) === norm(query) || best.code === query.toUpperCase() || norm(best.zone) === norm(query);
    if (!exact && new Set(hits.map((h) => h.zone)).size > 1) {
      addError.textContent = `“${query}” matches ${hits.length} zones. Pick one from the suggestions.`;
      searchCombo.open();
      return;
    }
    searchCombo.close();
    addZone(best.zone);
  }

  const searchCombo = combo(searchInput, searchList, (o) => addZone(o.zone));
  const sourceCombo = combo(sourceInput, sourceList, (o) => {
    source = o.zone;
    touched();
    convert();
    sourceInput.blur();
  });
  void sourceCombo;

  sourceInput.addEventListener('focus', () => {
    sourceInput.value = '';
  });
  sourceInput.addEventListener('blur', () => setSourceField());
  sourceInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const best = search(sourceInput.value)[0];
      if (best) {
        source = best.zone;
        touched();
        convert();
      }
      sourceInput.blur();
    }
  });

  function setToNow(): void {
    const p = wallParts(Date.now(), source);
    dtInput.value = `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
    convert();
  }

  nowBtn.addEventListener('click', () => {
    touched();
    setToNow();
    dtInput.focus();
  });
  onInput(dtInput, () => {
    touched();
    convert();
  });
  dtInput.addEventListener('change', () => {
    touched();
    convert();
  });
  addBtn.addEventListener('click', addFromQuery);
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addFromQuery();
    }
  });
  searchInput.addEventListener('input', () => {
    addError.textContent = '';
  });
  copyAllBtn.addEventListener('click', () => {
    if (lastConverted.length === 0) return;
    void copyText(lastConverted.map((r) => `${r.zone}\t${r.formatted}`).join('\n'));
  });
  linkBtn.addEventListener('click', () => {
    touched();
    writeUrl();
    void copyText(location.href);
  });

  if (urlTime && DT_RE.test(urlTime)) {
    dtInput.value = urlTime.slice(0, 16);
    convert();
  } else setToNow();
}
