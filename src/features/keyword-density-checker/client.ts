import { $, $$ } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import { downloadText } from '../../lib/download';

// ============================================================ language

/** English function words, bundled so filtering never needs a network call. */
export const STOP_WORDS = new Set(
  (
    'a about above after again against all almost also am an and another any anyone anything are aren\'t around as at ' +
    'be because been before being below between both but by can can\'t cannot could couldn\'t did didn\'t do does ' +
    'doesn\'t doing don\'t down during each either else enough etc even ever every few for from further get gets got ' +
    'had hadn\'t has hasn\'t have haven\'t having he he\'d he\'ll he\'s her here here\'s hers herself him himself his how ' +
    'how\'s however i i\'d i\'ll i\'m i\'ve if in into is isn\'t it it\'s its itself just least less let\'s like made make ' +
    'many may me might more most much must mustn\'t my myself neither never no nor not now of off often on once one ' +
    'only or other others ought our ours ourselves out over own per perhaps quite rather really same see seen ' +
    'shall shan\'t she she\'d she\'ll she\'s should shouldn\'t since so some something still such than that that\'s ' +
    'the their theirs them themselves then there there\'s these they they\'d they\'ll they\'re they\'ve this those ' +
    'though through thus to too under until up upon us use used using very via was wasn\'t way we we\'d we\'ll we\'re ' +
    'we\'ve well were weren\'t what what\'s when when\'s where where\'s whether which while who who\'s whom whose why ' +
    'why\'s will with within without won\'t would wouldn\'t yet you you\'d you\'ll you\'re you\'ve your yours yourself ' +
    'yourselves'
  ).split(' ')
);

export const SAMPLE = [
  'Beeswax wraps are squares of cotton coated in a mix of beeswax, pine resin and jojoba oil. The warmth of your hands',
  'softens the coating, so a beeswax wrap moulds around a bowl, half a lemon or a block of cheese and holds its shape as',
  'it cools. To clean a beeswax wrap, rinse it in cool water with a little mild soap; hot water melts the wax. A',
  'well-kept wrap lasts about a year.\n\nWhen the coating wears thin, refresh it in a low oven: sprinkle grated beeswax',
  'over the cloth, warm it at 80 degrees Celsius for four minutes and spread the wax with a brush. Do not use a beeswax',
  'wrap for raw meat or fish, because the wrap cannot be washed hot enough to be safe. At the end of its life, cut the',
  'wrap into strips and add it to the compost, or use it as a fire starter.',
].join(' ');
export const SAMPLE_TARGET = 'beeswax wrap';

// ============================================================ analysis

const WORD = /[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/gu;
/** Phrases never run across sentence or clause punctuation, or line breaks. */
const BREAK = /[.!?;:,()[\]{}"\u201C\u201D\u2018\u2026|/\u2013\u2014]+|\r?\n/;

export interface Gram {
  phrase: string;
  count: number;
  density: number;
}

export interface Analysis {
  words: number;
  unique: number;
  grams: [Gram[], Gram[], Gram[]];
  clauses: string[][];
  truncated: boolean;
}

export const MAX_WORDS = 200_000;

export function tokenise(text: string): string[] {
  return (text.match(WORD) ?? []).map((w) => w.toLowerCase().replace(/\u2019/g, "'"));
}

const isNumber = (w: string): boolean => /^[\p{N}'-]+$/u.test(w);

/** Tokens counted between pauses, so each slice of work stays well under 50 ms. */
const SLICE = 4000;

/**
 * The counting work as a generator that pauses every SLICE tokens. `analyse`
 * runs it straight through (build time, small inputs); `analyseInSlices`
 * hands control back to the browser between slices so typing stays smooth.
 */
export function* analyseSteps(text: string, filterStops: boolean): Generator<void, Analysis> {
  let words = 0;
  let truncated = false;
  let sinceYield = 0;
  const clauses: string[][] = [];
  const maps = [new Map<string, number>(), new Map<string, number>(), new Map<string, number>()];
  const uniq = new Set<string>();

  for (const part of text.split(BREAK)) {
    if (words >= MAX_WORDS) {
      truncated = true;
      break;
    }
    let toks = tokenise(part);
    if (!toks.length) continue;
    if (words + toks.length > MAX_WORDS) {
      toks = toks.slice(0, MAX_WORDS - words);
      truncated = true;
    }
    words += toks.length;
    clauses.push(toks);

    for (let i = 0; i < toks.length; i++) {
      uniq.add(toks[i]!);
      for (let n = 1; n <= 3 && i + n <= toks.length; n++) {
        const first = toks[i]!;
        const last = toks[i + n - 1]!;
        if (filterStops) {
          if (STOP_WORDS.has(first) || STOP_WORDS.has(last)) continue;
          if (n === 1 && (isNumber(first) || first.length < 2)) continue;
        }
        let phrase = first;
        let allNumbers = isNumber(first);
        for (let k = 1; k < n; k++) {
          phrase += ` ${toks[i + k]}`;
          allNumbers &&= isNumber(toks[i + k]!);
        }
        if (n > 1 && allNumbers) continue;
        const m = maps[n - 1]!;
        m.set(phrase, (m.get(phrase) ?? 0) + 1);
      }
      // Pause inside long clauses too: a pasted keyword list may have no punctuation at all.
      if (++sinceYield >= SLICE) {
        sinceYield = 0;
        yield;
      }
    }
  }

  const toList = (m: Map<string, number>, n: number): Gram[] =>
    [...m]
      .filter(([, c]) => n === 1 || c > 1)
      .map(([phrase, count]) => ({ phrase, count, density: words ? (count / words) * 100 : 0 }))
      .sort((a, b) => b.count - a.count || (a.phrase < b.phrase ? -1 : a.phrase > b.phrase ? 1 : 0));
  const grams: [Gram[], Gram[], Gram[]] = [toList(maps[0]!, 1), [], []];
  yield;
  grams[1] = toList(maps[1]!, 2);
  grams[2] = toList(maps[2]!, 3);
  return { words, unique: uniq.size, grams, clauses, truncated };
}

export function analyse(text: string, filterStops: boolean): Analysis {
  const it = analyseSteps(text, filterStops);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

/** Runs the analysis in slices; resolves null if `stale()` turns true midway. */
export async function analyseInSlices(text: string, filterStops: boolean, stale: () => boolean): Promise<Analysis | null> {
  const it = analyseSteps(text, filterStops);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
    await new Promise((res) => setTimeout(res, 0));
    if (stale()) return null;
  }
}

export interface TargetResult {
  tokens: string[];
  count: number;
  density: number;
  firstAt: number;
}

export function findTarget(a: Analysis, target: string): TargetResult | null {
  const t = tokenise(target);
  if (!t.length) return null;
  let count = 0;
  let firstAt = -1;
  let offset = 0;
  for (const toks of a.clauses) {
    for (let i = 0; i + t.length <= toks.length; i++) {
      let ok = true;
      for (let k = 0; k < t.length; k++) {
        if (toks[i + k] !== t[k]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        count++;
        if (firstAt < 0) firstAt = offset + i + 1;
      }
    }
    offset += toks.length;
  }
  return { tokens: t, count, density: a.words ? (count / a.words) * 100 : 0, firstAt };
}

// ================================================================ HTML

export interface Extracted {
  text: string;
  title: string;
  description: string;
  h1: string[];
}

const BLOCK = 'p,div,li,ul,ol,h1,h2,h3,h4,h5,h6,br,tr,td,th,section,article,header,footer,aside,nav,blockquote,pre,dt,dd,figcaption,table,main,form,option';

/** Parse HTML without running it: DOMParser documents never execute scripts. */
export function extractHtml(html: string): Extracted {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const title = doc.querySelector('title')?.textContent?.trim() ?? '';
  const description = doc.querySelector('meta[name="description" i]')?.getAttribute('content')?.trim() ?? '';
  doc.querySelectorAll('script,style,noscript,template,svg,iframe,object').forEach((n) => n.remove());
  const h1 = [...doc.querySelectorAll('h1')].map((h) => h.textContent?.trim() ?? '').filter(Boolean);
  // Separate block elements so "<p>one</p><p>two</p>" does not become "onetwo".
  doc.body?.querySelectorAll(BLOCK).forEach((el) => el.append(doc.createTextNode('\n')));
  const text = doc.body?.textContent ?? '';
  return { text, title, description, h1 };
}

export const looksLikeHtml = (s: string): boolean => /<\/?(html|head|body|p|div|h[1-6]|span|a|ul|li|article|section|title|meta|br)\b/i.test(s);

export const fmtPct = (n: number): string => `${n < 0.005 && n > 0 ? '<0.01' : n.toFixed(2)}%`;

// ================================================================= DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="keyword-density-checker"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string) => $<T>(`#kwd-${id}`, root)!;
  const input = el<HTMLTextAreaElement>('input');
  const format = el<HTMLSelectElement>('format');
  const stops = el<HTMLInputElement>('stops');
  const rowsSel = el<HTMLSelectElement>('rows');
  const target = el<HTMLInputElement>('target');
  const error = el('error');
  const formatNote = el('format-note');
  const sWords = el('s-words');
  const sUnique = el('s-unique');
  const sTargetCount = el('s-target-count');
  const sTargetDensity = el('s-target-density');
  const targetList = el<HTMLUListElement>('target-list');
  const tabs = $$<HTMLButtonElement>('[data-kwd-n]', root);
  const tbody = el('tbody');
  const thPhrase = el('th-phrase');
  const tableEmpty = el('table-empty');
  const copyBtn = el<HTMLButtonElement>('copy');
  const csvBtn = el<HTMLButtonElement>('csv');
  const clearBtn = el<HTMLButtonElement>('clear');
  const sampleBtn = el<HTMLButtonElement>('sample');

  let n = 1;
  let last: Analysis | null = null;

  function renderTable(): void {
    tbody.textContent = '';
    if (!last) return;
    const limit = Number(rowsSel.value) || 20;
    const list = last.grams[n - 1]!;
    thPhrase.textContent = n === 1 ? 'Word' : `${n}-word phrase`;
    const frag = document.createDocumentFragment();
    list.slice(0, limit).forEach((g, i) => {
      const tr = document.createElement('tr');
      const cells = [String(i + 1), g.phrase, String(g.count), fmtPct(g.density)];
      cells.forEach((c, j) => {
        const td = document.createElement(j === 1 ? 'th' : 'td');
        if (j === 1) td.setAttribute('scope', 'row');
        td.textContent = c;
        tr.appendChild(td);
      });
      frag.appendChild(tr);
    });
    tbody.appendChild(frag);
    tableEmpty.hidden = list.length > 0;
    tableEmpty.textContent =
      n === 1 ? 'No words to count yet.' : `No ${n}-word phrase appears more than once${stops.checked ? ' once common words are set aside' : ''}.`;
    copyBtn.disabled = list.length === 0;
  }

  function addTargetRow(label: string, value: string, ok?: boolean): void {
    const li = document.createElement('li');
    const k = document.createElement('span');
    k.textContent = label;
    const v = document.createElement('span');
    v.className = ok === undefined ? 'badge' : ok ? 'badge badge-ok' : 'badge badge-warn';
    v.textContent = value;
    li.append(k, v);
    targetList.appendChild(li);
  }

  let runId = 0;
  let lastKey = '';

  async function render(): Promise<void> {
    const id = ++runId;
    const raw = input.value;
    const html = format.value === 'html' || (format.value === 'auto' && looksLikeHtml(raw));
    let text = raw;
    let ex: Extracted | null = null;
    if (html) {
      ex = extractHtml(raw);
      text = ex.text;
    }
    formatNote.textContent = html
      ? 'Reading this as HTML: tags, scripts and styles are stripped and only the visible text is counted.'
      : 'Reading this as plain text.';

    // Re-use the last analysis when only the target phrase changed.
    const key = `${stops.checked ? 1 : 0}|${text}`;
    const a = key === lastKey && last ? last : await analyseInSlices(text, stops.checked, () => id !== runId);
    if (!a) return;
    lastKey = key;
    error.textContent = '';
    last = a;
    if (a.truncated) error.textContent = `Only the first ${MAX_WORDS.toLocaleString('en-AU')} words are analysed.`;
    sWords.textContent = a.words.toLocaleString('en-AU');
    sUnique.textContent = a.unique.toLocaleString('en-AU');
    csvBtn.disabled = a.words === 0;

    targetList.textContent = '';
    const t = findTarget(a, target.value);
    if (!t) {
      sTargetCount.textContent = '\u2013';
      sTargetDensity.textContent = '\u2013';
    } else {
      sTargetCount.textContent = String(t.count);
      sTargetDensity.textContent = fmtPct(t.density);
      const phrase = t.tokens.join(' ');
      const has = (s: string) => ` ${tokenise(s).join(' ')} `.includes(` ${phrase} `);
      addTargetRow('First appears at word', t.firstAt > 0 ? String(t.firstAt) : 'not found', t.firstAt > 0 && t.firstAt <= 100);
      if (ex) {
        addTargetRow('In the <title>', ex.title ? (has(ex.title) ? 'Yes' : 'No') : 'No title', !!ex.title && has(ex.title));
        addTargetRow('In the meta description', ex.description ? (has(ex.description) ? 'Yes' : 'No') : 'No description', !!ex.description && has(ex.description));
        addTargetRow('In an <h1>', ex.h1.length ? (ex.h1.some(has) ? 'Yes' : 'No') : 'No h1', ex.h1.some(has));
      }
      if (!t.count) addTargetRow('Exact phrase', 'Not in the text', false);
    }
    renderTable();
  }

  function tsv(): string {
    if (!last) return '';
    const list = last.grams[n - 1]!.slice(0, Number(rowsSel.value) || 20);
    return [`Phrase\tCount\tDensity`, ...list.map((g) => `${g.phrase}\t${g.count}\t${g.density.toFixed(2)}%`)].join('\n');
  }

  function csv(): string {
    if (!last) return '';
    const rows = ['words,phrase,count,density_percent'];
    last.grams.forEach((list, i) => {
      for (const g of list) rows.push(`${i + 1},"${g.phrase.replace(/"/g, '""')}",${g.count},${g.density.toFixed(3)}`);
    });
    return `${rows.join('\r\n')}\r\n`;
  }

  for (const b of tabs) {
    b.addEventListener('click', () => {
      n = Number(b.dataset.kwdN);
      for (const x of tabs) {
        const on = x === b;
        x.classList.toggle('btn-primary', on);
        x.setAttribute('aria-pressed', String(on));
      }
      renderTable();
    });
  }

  copyBtn.addEventListener('click', () => void copyText(tsv()));
  csvBtn.addEventListener('click', () => downloadText(csv(), 'keyword-density.csv', 'text/csv'));
  clearBtn.addEventListener('click', () => {
    input.value = '';
    void render();
    input.focus();
  });
  sampleBtn.addEventListener('click', () => {
    input.value = SAMPLE;
    target.value = SAMPLE_TARGET;
    format.value = 'auto';
    void render();
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => void render(), input.value.length > 20000 ? 300 : 150);
  });
  target.addEventListener('input', () => void render());
  stops.addEventListener('change', () => void render());
  format.addEventListener('change', () => void render());
  rowsSel.addEventListener('change', renderTable);

  void render();
}
