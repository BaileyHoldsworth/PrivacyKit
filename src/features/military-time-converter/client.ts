import { $, $$ } from '../../lib/dom';

export interface Parsed {
  h: number; // 0-24 (24 only as 2400, the end of a day)
  m: number;
  s: number | null;
  /** True when the input had am/pm. */
  twelve: boolean;
  /** "5:30" or "5" with no am/pm: read as 24-hour, but it may have meant pm. */
  ambiguous: boolean;
}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty'];

/** 0-59 in words: "seventeen", "forty-five". */
export function words(n: number): string {
  if (n < 20) return ONES[n]!;
  const t = TENS[Math.floor(n / 10)]!;
  return n % 10 ? `${t}-${ONES[n % 10]}` : t;
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** Read 1730, 17:30, 17.30, 17h30, 5:30pm, 5 p.m., 530pm, noon, midnight... */
export function parseTime(raw: string): Parsed | string {
  let v = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!v) return 'Type a time, such as 1730, 17:30 or 5:30 pm.';
  if (/^(12 ?)?(noon|midday)$/.test(v)) return { h: 12, m: 0, s: null, twelve: true, ambiguous: false };
  if (/^(12 ?)?midnight$/.test(v)) return { h: 0, m: 0, s: null, twelve: true, ambiguous: false };
  v = v.replace(/\s*(hours|hour|hrs|hr)$/, '').replace(/z$/, '').trim();

  let mer: 'am' | 'pm' | null = null;
  const merMatch = /\s*([ap])\.?\s*(m\.?)?$/.exec(v);
  if (merMatch && /\d/.test(v.slice(0, merMatch.index))) {
    mer = merMatch[1] === 'a' ? 'am' : 'pm';
    v = v.slice(0, merMatch.index).trim();
  }

  let h: number;
  let m = 0;
  let s: number | null = null;
  let colon = false;
  const sep = /^(\d{1,2})\s*[:.h]\s*(\d{2})(?:\s*[:.]\s*(\d{2}))?$/.exec(v);
  if (sep) {
    colon = true;
    h = Number(sep[1]);
    m = Number(sep[2]);
    if (sep[3] !== undefined) s = Number(sep[3]);
  } else if (/^\d{1,6}$/.test(v)) {
    if (v.length <= 2) h = Number(v);
    else if (v.length === 3) [h, m] = [Number(v.slice(0, 1)), Number(v.slice(1))];
    else if (v.length === 4) [h, m] = [Number(v.slice(0, 2)), Number(v.slice(2))];
    else if (v.length === 6) [h, m, s] = [Number(v.slice(0, 2)), Number(v.slice(2, 4)), Number(v.slice(4))];
    else return `"${raw.trim()}" has five digits. Military time uses four (HHMM), such as 0730 or 1945.`;
  } else {
    return `"${raw.trim().slice(0, 30)}" doesn't look like a time. Try 1730, 17:30 or 5:30 pm.`;
  }

  if (m > 59) return `Minutes run from 00 to 59, so ${pad(m)} isn't valid.`;
  if (s !== null && s > 59) return `Seconds run from 00 to 59, so ${pad(s)} isn't valid.`;

  if (mer) {
    if (h < 1 || h > 12) {
      return h === 0
        ? 'The 12-hour clock has no hour 0. Midnight is 12:00 am, which is 0000 in military time.'
        : `${h} can't take am or pm, because the 12-hour clock only runs from 1 to 12. Drop the ${mer} to read it as 24-hour time.`;
    }
    const h24 = mer === 'am' ? (h === 12 ? 0 : h) : h === 12 ? 12 : h + 12;
    return { h: h24, m, s, twelve: true, ambiguous: false };
  }
  if (h > 24 || (h === 24 && (m > 0 || (s ?? 0) > 0))) {
    return h === 24 ? '2400 is the only time with hour 24; it marks the end of a day.' : `Hours run from 00 to 23 in military time, so ${h} isn't valid.`;
  }
  return { h, m, s, twelve: false, ambiguous: (colon || v.length <= 2) && h >= 1 && h <= 12 };
}

export const military = (p: Parsed): string => `${pad(p.h)}${pad(p.m)}${p.s !== null ? pad(p.s) : ''}`;
export const clock24 = (p: Parsed): string => `${pad(p.h)}:${pad(p.m)}${p.s !== null ? `:${pad(p.s)}` : ''}`;
export function clock12(p: Parsed): string {
  const h = p.h % 24;
  const h12 = h % 12 || 12;
  return `${h12}:${pad(p.m)}${p.s !== null ? `:${pad(p.s)}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

/** How the time is said aloud in military style: "seventeen thirty hours". */
export function spoken(p: Parsed): string {
  const { h, m } = p;
  const hourPart = h === 0 ? 'zero' : h < 10 ? `zero ${ONES[h]}` : h === 24 ? 'twenty-four' : words(h);
  if (m === 0) return `${hourPart} hundred hours`;
  const hh = h === 0 ? 'zero zero' : hourPart;
  const mm = m < 10 ? `zero ${ONES[m]}` : words(m);
  return `${hh} ${mm} hours`;
}

export function describe(p: Parsed): string {
  if (p.h === 24) return 'Read as 2400, the end of the day. It is the same instant as 0000 the next day.';
  if (p.h === 0 && p.m === 0) return 'Midnight at the start of the day.';
  if (p.h === 12 && p.m === 0) return 'Noon.';
  if (p.twelve) return 'Read as a 12-hour time.';
  if (p.ambiguous) {
    const alt: Parsed = { ...p, h: p.h === 12 ? 0 : p.h + 12 };
    return `Read as 24-hour time, ${clock24(p)}. If you meant ${p.h}:${pad(p.m)} ${p.h === 12 ? 'am' : 'pm'}, that is ${military(alt)}; add am or pm to be sure.`;
  }
  return 'Read as a 24-hour (military) time.';
}

// ------------------------------------------------------------------ DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="military-time-converter"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string): T => $<T>(`#${id}`, root)!;
  const input = el<HTMLInputElement>('mil-in');
  const errorEl = el('mil-error');
  const note = el('mil-note');
  const outMil = el('mil-out-mil');
  const out24 = el('mil-out-24');
  const out12 = el('mil-out-12');
  const outSay = el('mil-out-say');
  const nowEl = el('mil-now');
  const nowBtn = el<HTMLButtonElement>('mil-now-btn');
  const examples = $$<HTMLButtonElement>('[data-mil-ex]', root);

  function render(): void {
    const p = parseTime(input.value);
    if (typeof p === 'string') {
      errorEl.textContent = input.value.trim() ? p : '';
      note.textContent = input.value.trim() ? '' : p;
      for (const o of [outMil, out24, out12, outSay]) o.textContent = '–';
      return;
    }
    errorEl.textContent = '';
    note.textContent = describe(p);
    outMil.textContent = military(p);
    out24.textContent = clock24(p);
    out12.textContent = p.h === 24 ? '12:00 AM (end of day)' : clock12(p);
    outSay.textContent = spoken(p);
  }

  function nowParsed(): Parsed {
    const d = new Date();
    return { h: d.getHours(), m: d.getMinutes(), s: null, twelve: false, ambiguous: false };
  }
  function tickNow(): void {
    const p = nowParsed();
    nowEl.textContent = `Your clock reads ${military(p)} now: ${clock12(p)}, said "${spoken(p)}".`;
  }

  input.addEventListener('input', render);
  nowBtn.addEventListener('click', () => {
    input.value = military(nowParsed());
    render();
    input.focus();
  });
  for (const b of examples) {
    b.addEventListener('click', () => {
      input.value = b.dataset.milEx ?? '';
      render();
    });
    b.disabled = false;
  }
  nowBtn.disabled = false;
  render();
  tickNow();
  window.setInterval(tickNow, 15_000);
}
