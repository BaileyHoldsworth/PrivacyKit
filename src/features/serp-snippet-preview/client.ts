import { $ } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';

// ------------------------------------------------------------ text widths

/**
 * Arial advance widths for printable ASCII (32-126) in thousandths of an em
 * (Arial is metric-compatible with Helvetica, so these are the Helvetica AFM
 * widths). Used at build time and on devices without Arial; whenever Arial is
 * installed, a canvas measures the real font instead.
 */
const ARIAL_ASCII = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556,
  556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778,
  722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278,
  278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const EXTRA_WIDTHS: Record<string, number> = {
  '\u2014': 1000, '\u2013': 556, '\u2026': 1000, '\u2018': 222, '\u2019': 222, '\u201C': 333,
  '\u201D': 333, '\u00A0': 278, '\u2022': 350, '\u00B7': 278, '\u00A9': 737, '\u00AE': 737,
  '\u00B0': 400, '\u203A': 333,
};

function tableCharWidth(ch: string): number {
  const code = ch.codePointAt(0) ?? 32;
  if (code >= 32 && code <= 126) return ARIAL_ASCII[code - 32]!;
  if (EXTRA_WIDTHS[ch] !== undefined) return EXTRA_WIDTHS[ch]!;
  const base = ch.normalize('NFD')[0] ?? '';
  const bc = base.codePointAt(0) ?? 0;
  if (bc >= 32 && bc <= 126) return ARIAL_ASCII[bc - 32]!;
  if (code >= 0x1100) return 1000;
  return 556;
}

function tableWidth(text: string, px: number): number {
  let units = 0;
  for (const ch of text) units += tableCharWidth(ch);
  return (units * px) / 1000;
}

let ctx: CanvasRenderingContext2D | null | undefined;
let hasArial = false;

function canvasCtx(): CanvasRenderingContext2D | null {
  if (ctx !== undefined) return ctx;
  ctx = null;
  if (typeof document === 'undefined') return ctx;
  const c = document.createElement('canvas').getContext('2d');
  if (!c) return ctx;
  const probe = 'mmmmmmmmmmlliWWw0';
  c.font = '72px monospace';
  const mono = c.measureText(probe).width;
  c.font = '72px Arial, monospace';
  hasArial = Math.abs(c.measureText(probe).width - mono) > 0.5;
  ctx = c;
  return ctx;
}

export function arialAvailable(): boolean {
  canvasCtx();
  return hasArial;
}

/** Rendered width of `text` in Arial at `px`: canvas when Arial exists, else the table. */
export function textWidth(text: string, px: number): number {
  const c = canvasCtx();
  if (!c || !hasArial) return tableWidth(text, px);
  c.font = `${px}px Arial`;
  return c.measureText(text).width;
}

export interface Cut {
  text: string;
  cut: boolean;
  width: number;
}

/**
 * Fit `text` into `budget` px (minus `reserved` px already used on the line),
 * cutting after the last whole word that fits and adding " ...".
 */
export function fit(text: string, px: number, budget: number, reserved = 0): Cut {
  const width = reserved + textWidth(text, px);
  if (width <= budget) return { text, cut: false, width };
  const fits = (s: string): boolean => reserved + textWidth(s, px) <= budget;
  // Widths grow with every word added, so binary-search the longest prefix
  // that still fits: a handful of measurements even for a pasted essay.
  const words = text.split(/\s+/);
  let lo = 0;
  let hi = words.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(`${words.slice(0, mid).join(' ')} ...`)) lo = mid;
    else hi = mid - 1;
  }
  if (lo > 0) {
    return { text: `${words.slice(0, lo).join(' ').replace(/[\s,;:.\u2013-]+$/, '')} ...`, cut: true, width };
  }
  // A single very long first word: cut by characters instead.
  const chars = [...text];
  let a = 0;
  let b = chars.length;
  while (a < b) {
    const mid = Math.ceil((a + b) / 2);
    if (fits(`${chars.slice(0, mid).join('')}...`)) a = mid;
    else b = mid - 1;
  }
  return { text: `${chars.slice(0, a).join('')}...`, cut: true, width };
}

// --------------------------------------------------------------- model

export const TITLE_PX = 20;
export const DESC_PX = 14;

export interface Budgets {
  titleDesktop: number;
  descDesktop: number;
  titleMobile: number;
  descMobile: number;
}
export const DEFAULT_BUDGETS: Budgets = { titleDesktop: 600, descDesktop: 920, titleMobile: 600, descMobile: 680 };

export interface SerpInput {
  title: string;
  url: string;
  description: string;
  siteName: string;
  date: string; // yyyy-mm-dd or ''
  dateStyle: 'dmy' | 'mdy';
  keyword: string;
}

export const DEFAULT_INPUT: SerpInput = {
  title: 'Cast Iron Pan Care: Seasoning, Cleaning and Rust Repair Guide',
  url: 'https://kitchen.example/guides/cast-iron/seasoning/',
  description:
    'Season a cast iron pan in a 230 °C oven, clean it with hot water and a stiff brush, and bring back a rusty one with steel wool and three thin coats of oil.',
  siteName: 'Kitchen Notes',
  date: '',
  dateStyle: 'dmy',
  keyword: 'cast iron pan',
};

const clean = (s: string): string => s.replace(/\s+/g, ' ').trim();

export interface Crumbs {
  ok: boolean;
  host: string;
  /** Origin then path segments, e.g. ["https://kitchen.example", "guides", "cast-iron"] */
  parts: string[];
}

export function parseCrumbs(raw: string): Crumbs {
  const v = raw.trim();
  if (!v) return { ok: false, host: '', parts: [] };
  let u: URL;
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`);
  } catch {
    return { ok: false, host: '', parts: [] };
  }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return { ok: false, host: '', parts: [] };
  const segs = u.pathname
    .split('/')
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
  return { ok: true, host: u.hostname, parts: [`${u.protocol}//${u.host}`, ...segs] };
}

/** Fit breadcrumb parts into a width, dropping trailing segments for "...". */
export function fitCrumbs(parts: string[], budget: number): string[] {
  const sepW = textWidth(' › ', DESC_PX);
  const out: string[] = [];
  let used = 0;
  for (let i = 0; i < parts.length; i++) {
    const w = textWidth(parts[i]!, DESC_PX) + (i ? sepW : 0);
    if (used + w > budget) {
      out.push('...');
      break;
    }
    out.push(parts[i]!);
    used += w;
  }
  return out;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function formatDate(iso: string, style: 'dmy' | 'mdy'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return style === 'mdy' ? `${MONTHS[mo - 1]} ${d}, ${y}` : `${d} ${MONTHS[mo - 1]} ${y}`;
}

/** Split text into runs, bolding whole-word matches of the keyword's words (as Google does). */
export function boldRuns(text: string, keyword: string): { t: string; b: boolean }[] {
  const words = clean(keyword)
    .toLowerCase()
    .split(' ')
    .filter((w) => w.length > 1)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length || !text) return [{ t: text, b: false }];
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${words.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  const runs: { t: string; b: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) runs.push({ t: text.slice(last, i), b: false });
    runs.push({ t: m[0], b: true });
    last = i + m[0].length;
  }
  if (last < text.length) runs.push({ t: text.slice(last), b: false });
  return runs;
}

export interface Preview {
  siteName: string;
  initial: string;
  crumbsDesktop: string[];
  crumbsMobile: string[];
  titleDesktop: Cut;
  titleMobile: Cut;
  date: string;
  descDesktop: Cut;
  descMobile: Cut;
  titleChars: number;
  descChars: number;
  urlOk: boolean;
}

// Google puts the date and a dash before the snippet; measured as part of the snippet budget.
const dateLead = (date: string): string => (date ? `${date} \u2014 ` : '');

export function computePreview(inp: SerpInput, b: Budgets): Preview {
  const title = clean(inp.title);
  const desc = clean(inp.description);
  const crumbs = parseCrumbs(inp.url);
  const host = crumbs.host.replace(/^www\./, '');
  const siteName = clean(inp.siteName) || host || 'example.com';
  const date = formatDate(inp.date, inp.dateStyle);
  const lead = date ? textWidth(dateLead(date), DESC_PX) : 0;
  return {
    siteName,
    initial: ([...siteName][0] ?? 'E').toUpperCase(),
    crumbsDesktop: crumbs.ok ? fitCrumbs(crumbs.parts, 480) : ['https://example.com'],
    crumbsMobile: crumbs.ok ? fitCrumbs(crumbs.parts, 260) : ['https://example.com'],
    titleDesktop: fit(title || 'Untitled page', TITLE_PX, b.titleDesktop),
    titleMobile: fit(title || 'Untitled page', TITLE_PX, b.titleMobile),
    date,
    descDesktop: fit(desc, DESC_PX, b.descDesktop, lead),
    descMobile: fit(desc, DESC_PX, b.descMobile, lead),
    titleChars: [...title].length,
    descChars: [...desc].length,
    urlOk: crumbs.ok,
  };
}

export type Level = 'problem' | 'check' | 'tip';
export interface Finding {
  level: Level;
  text: string;
}

const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function checks(inp: SerpInput, p: Preview, b: Budgets): Finding[] {
  const out: Finding[] = [];
  const title = clean(inp.title);
  const desc = clean(inp.description);
  const kw = clean(inp.keyword);

  if (!title) {
    out.push({ level: 'problem', text: 'No title. Google would build a title link from the page’s headings or from links pointing to it.' });
  } else {
    if (p.titleDesktop.cut) {
      out.push({
        level: 'check',
        text: `The title is about ${Math.round(p.titleDesktop.width)} px wide, so desktop results cut it after "${p.titleDesktop.text.replace(/ \.\.\.$/, '')}".`,
      });
    } else if (p.titleMobile.cut) {
      out.push({ level: 'check', text: 'The title fits desktop but is likely cut on mobile.' });
    }
    if (p.titleChars < 25) {
      out.push({ level: 'tip', text: `The title is only ${p.titleChars} characters. There is room to describe the page more precisely.` });
    }
    if (title.length > 8 && title === title.toUpperCase() && /\p{Lu}/u.test(title)) {
      out.push({ level: 'tip', text: 'An all-capitals title is wider (capitals take more pixels) and Google may rewrite it.' });
    }
    const counts = new Map<string, number>();
    for (const w of norm(title).split(' ')) if (w.length > 3) counts.set(w, (counts.get(w) ?? 0) + 1);
    const repeated = [...counts].find(([, n]) => n >= 3);
    if (repeated) {
      out.push({ level: 'check', text: `"${repeated[0]}" appears ${repeated[1]} times in the title, which reads as keyword stuffing and invites a rewrite.` });
    }
  }

  if (!desc) {
    out.push({ level: 'check', text: 'No meta description. Google will quote text from the page instead, which may or may not be the part you would choose.' });
  } else {
    if (p.descDesktop.cut) {
      out.push({ level: 'check', text: `The description (${p.date ? 'with the date, ' : ''}about ${Math.round(p.descDesktop.width)} px) runs past the ${b.descDesktop} px desktop limit.` });
    } else if (p.descMobile.cut) {
      out.push({ level: 'tip', text: `The description fits desktop but passes the ${b.descMobile} px mobile limit. Keep the key point near the start.` });
    }
    if (p.descChars < 70) {
      out.push({ level: 'tip', text: 'The description is under 70 characters. Short descriptions are more often replaced by page text.' });
    }
    if (title && norm(desc) === norm(title)) {
      out.push({ level: 'check', text: 'The description repeats the title, so the result says the same thing twice.' });
    }
  }

  if (inp.url.trim() && !p.urlOk) {
    out.push({ level: 'problem', text: 'The URL is not a valid http or https address, so the preview shows a placeholder.' });
  } else if (/[?#]/.test(inp.url)) {
    out.push({ level: 'tip', text: 'Google shows the host and path in the breadcrumb; the query string and fragment are not displayed.' });
  }

  if (kw) {
    const k = norm(kw);
    const inTitle = norm(title).includes(k);
    if (!title) {
      // already reported
    } else if (!inTitle) {
      out.push({ level: 'check', text: `The keyword "${kw}" is not in the title. Searchers scan titles for the words they typed.` });
    } else if (p.titleDesktop.cut && !norm(p.titleDesktop.text).includes(k)) {
      out.push({ level: 'check', text: `The keyword "${kw}" is in the title but falls after the desktop cut. Move it earlier.` });
    }
    if (desc && !norm(desc).includes(k)) {
      out.push({ level: 'tip', text: `The keyword "${kw}" is not in the description. Google bolds words that match the search, which helps a result stand out.` });
    }
  }
  return out;
}

const LEVEL_LABEL: Record<Level, string> = { problem: 'Problem', check: 'Check', tip: 'Tip' };
const LEVEL_CLASS: Record<Level, string> = { problem: 'badge badge-danger', check: 'badge badge-warn', tip: 'badge' };
export const levelLabel = (l: Level): string => LEVEL_LABEL[l];
export const levelClass = (l: Level): string => LEVEL_CLASS[l];

// ------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="serp-snippet-preview"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => $<T>(`#serp-${id}`, root)!;
  const inTitle = el<HTMLInputElement>('title');
  const inUrl = el<HTMLInputElement>('url');
  const inDesc = el<HTMLTextAreaElement>('desc');
  const inSite = el<HTMLInputElement>('site');
  const inDateOn = el<HTMLInputElement>('date-on');
  const inDate = el<HTMLInputElement>('date');
  const inDateStyle = el<HTMLSelectElement>('date-style');
  const inKeyword = el<HTMLInputElement>('keyword');
  const budgetInputs = {
    titleDesktop: el<HTMLInputElement>('b-title-d'),
    descDesktop: el<HTMLInputElement>('b-desc-d'),
    titleMobile: el<HTMLInputElement>('b-title-m'),
    descMobile: el<HTMLInputElement>('b-desc-m'),
  };
  const budgetReset = el<HTMLButtonElement>('b-reset');
  const findingsEl = el<HTMLUListElement>('findings');
  const findingsNone = el('findings-none');
  const fontNote = el('font-note');
  const copyBtn = el<HTMLButtonElement>('copy');

  // Default the date picker to today, so ticking the box shows something.
  if (!inDate.value) {
    const d = new Date();
    inDate.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function readBudgets(): Budgets {
    const out = { ...DEFAULT_BUDGETS };
    for (const k of Object.keys(budgetInputs) as (keyof Budgets)[]) {
      const n = Number(budgetInputs[k].value);
      if (Number.isFinite(n) && n >= 100 && n <= 3000) out[k] = Math.round(n);
    }
    return out;
  }

  function read(): SerpInput {
    return {
      title: inTitle.value,
      url: inUrl.value,
      description: inDesc.value,
      siteName: inSite.value,
      date: inDateOn.checked ? inDate.value : '',
      dateStyle: inDateStyle.value === 'mdy' ? 'mdy' : 'dmy',
      keyword: inKeyword.value,
    };
  }

  function setCrumbs(target: HTMLElement, parts: string[]): void {
    target.textContent = '';
    parts.forEach((p, i) => {
      if (i) {
        const sep = document.createElement('span');
        sep.className = 'serp-sep';
        sep.setAttribute('aria-hidden', 'true');
        target.appendChild(sep);
      }
      const s = document.createElement('span');
      s.textContent = p;
      target.appendChild(s);
    });
  }

  function setDesc(target: HTMLElement, p: Preview, cut: Cut, keyword: string): void {
    target.textContent = '';
    if (p.date) {
      const d = document.createElement('span');
      d.className = 'serp-date';
      d.textContent = p.date;
      target.appendChild(d);
    }
    if (!cut.text) {
      const em = document.createElement('span');
      em.className = 'serp-empty';
      em.textContent = 'No description: Google would show text taken from the page here.';
      target.appendChild(em);
      return;
    }
    for (const r of boldRuns(cut.text, keyword)) {
      if (r.b) {
        const b = document.createElement('b');
        b.textContent = r.t;
        target.appendChild(b);
      } else target.appendChild(document.createTextNode(r.t));
    }
  }

  let last: { inp: SerpInput; p: Preview } | null = null;

  function render(): void {
    const inp = read();
    const b = readBudgets();
    inDate.disabled = !inDateOn.checked;
    inDateStyle.disabled = !inDateOn.checked;
    const p = computePreview(inp, b);
    last = { inp, p };

    for (const v of ['d', 'm'] as const) {
      el(`${v}-site`).textContent = p.siteName;
      el(`${v}-fav`).textContent = p.initial;
      setCrumbs(el(`${v}-crumbs`), v === 'd' ? p.crumbsDesktop : p.crumbsMobile);
      el(`${v}-title`).textContent = (v === 'd' ? p.titleDesktop : p.titleMobile).text;
      setDesc(el(`${v}-desc`), p, v === 'd' ? p.descDesktop : p.descMobile, inp.keyword);
    }

    el('s-title').textContent = String(p.titleChars);
    el('s-title-px').textContent = `${Math.round(p.titleDesktop.width)} px`;
    el('s-title-limit').textContent = String(b.titleDesktop);
    el('s-desc').textContent = String(p.descChars);
    el('s-desc-px').textContent = `${Math.round(p.descDesktop.width)} px`;
    el('s-desc-limit').textContent = `${b.descDesktop} / ${b.descMobile}`;

    const list = checks(inp, p, b);
    findingsEl.textContent = '';
    for (const f of list) {
      const li = document.createElement('li');
      const badge = document.createElement('span');
      badge.className = levelClass(f.level);
      badge.textContent = levelLabel(f.level);
      const msg = document.createElement('span');
      msg.className = 'serp-msg';
      msg.textContent = f.text;
      li.append(badge, msg);
      findingsEl.appendChild(li);
    }
    findingsNone.hidden = list.length > 0;
  }

  if (!arialAvailable()) {
    fontNote.textContent =
      'Arial is not installed on this device, so widths come from Arial’s published character widths and the previews are drawn in a substitute font.';
  }

  copyBtn.addEventListener('click', () => {
    if (!last) return;
    const { p } = last;
    const text = [
      `${p.siteName}`,
      p.crumbsDesktop.join(' > '),
      p.titleDesktop.text,
      `${p.date ? `${p.date}: ` : ''}${p.descDesktop.text}`,
    ].join('\n');
    void copyText(text);
  });

  budgetReset.addEventListener('click', () => {
    for (const k of Object.keys(budgetInputs) as (keyof Budgets)[]) budgetInputs[k].value = String(DEFAULT_BUDGETS[k]);
    render();
  });

  let t: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(t);
    t = setTimeout(render, 60);
  };
  root.addEventListener('input', schedule);
  root.addEventListener('change', render);
  render();
}
