import { $ } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { randomInt, shuffle } from '../../lib/random';

interface SortOptions {
  mode: string;
  ignoreCase: boolean;
  trim: boolean;
  removeEmpty: boolean;
  removeDupes: boolean;
}

interface SortResult {
  /** Sorted lines (for "shuffle", the filtered lines still in input order). */
  lines: string[];
  linesIn: number;
  emptyRemoved: number;
  dupesRemoved: number;
  /** Lines with no number in them (numeric modes only); they sort last. */
  noNumber: number;
}

/**
 * The whole filter-and-sort job. It is deliberately self-contained (no
 * references outside its own body) because it is also stringified into an
 * inline Web Worker: Intl.Collator sorts 60,000 lines in about 100 ms, too
 * long to block typing on the main thread.
 */
function processLines(text: string, o: SortOptions): SortResult {
  const raw = text.includes('\n') ? text.split('\n') : text.split('\r');
  if (raw.length > 1 && raw[raw.length - 1] === '') raw.pop();
  const linesIn = text === '' ? 0 : raw.length;

  const lines: string[] = [];
  const seen = new Set<string>();
  let emptyRemoved = 0;
  let dupesRemoved = 0;
  for (let line of raw) {
    if (line.endsWith('\r')) line = line.slice(0, -1);
    if (o.trim) line = line.trim();
    if (o.removeEmpty && line.trim() === '') {
      emptyRemoved++;
      continue;
    }
    if (o.removeDupes) {
      const key = o.ignoreCase ? line.toLowerCase() : line;
      if (seen.has(key)) {
        dupesRemoved++;
        continue;
      }
      seen.add(key);
    }
    lines.push(line);
  }

  const byCode = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  const alpha = o.ignoreCase ? new Intl.Collator(undefined, { sensitivity: 'base' }).compare : byCode;

  // Case-sensitive natural order: digit runs compare by value, everything
  // else by character code. Lines are split into chunks once, up front.
  const naturalCs = (x: string[], y: string[]): number => {
    const n = Math.min(x.length, y.length);
    for (let i = 0; i < n; i++) {
      const a = x[i]!;
      const b = y[i]!;
      if (a === b) continue;
      if (i % 2 === 1) {
        const da = a.replace(/^0+(?=\d)/, '');
        const db = b.replace(/^0+(?=\d)/, '');
        if (da.length !== db.length) return da.length - db.length;
        if (da !== db) return da < db ? -1 : 1;
        continue;
      }
      return a < b ? -1 : 1;
    }
    return x.length - y.length;
  };

  const desc = o.mode.endsWith('desc') || o.mode === 'za';
  const sign = desc ? -1 : 1;
  let noNumber = 0;
  let out: string[] = lines;

  if (o.mode === 'az' || o.mode === 'za') {
    out = lines.slice().sort((a, b) => sign * alpha(a, b));
  } else if (o.mode === 'nat-asc' || o.mode === 'nat-desc') {
    if (o.ignoreCase) {
      const nat = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
      out = lines.slice().sort((a, b) => sign * nat(a, b));
    } else {
      const keyed = lines.map((line) => ({ line, parts: line.split(/(\d+)/) }));
      keyed.sort((a, b) => sign * (naturalCs(a.parts, b.parts) || byCode(a.line, b.line)));
      out = keyed.map((k) => k.line);
    }
  } else if (o.mode === 'num-asc' || o.mode === 'num-desc') {
    // The first number on each line: digits with optional thousands commas,
    // decimals and exponent. A leading - or + counts as a sign only when it
    // does not follow a letter or digit, so "item-5" reads as 5, not -5.
    const re = /(?:(?<![\w.])[-+])?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:e[-+]?\d+)?/i;
    const keyed = lines.map((line) => {
      const m = re.exec(line);
      const value = m ? Number(m[0].replace(/,/g, '')) : NaN;
      if (Number.isNaN(value)) noNumber++;
      return { line, value };
    });
    keyed.sort((a, b) => {
      const an = Number.isNaN(a.value);
      const bn = Number.isNaN(b.value);
      if (an || bn) return an && bn ? alpha(a.line, b.line) : an ? 1 : -1;
      return sign * (a.value - b.value) || alpha(a.line, b.line);
    });
    out = keyed.map((k) => k.line);
  } else if (o.mode === 'len-asc' || o.mode === 'len-desc') {
    const keyed = lines.map((line) => {
      let len = 0;
      for (const _ of line) len++;
      return { line, len };
    });
    keyed.sort((a, b) => sign * (a.len - b.len) || alpha(a.line, b.line));
    out = keyed.map((k) => k.line);
  } else if (o.mode === 'reverse') {
    out = lines.slice().reverse();
  }

  return { lines: out, linesIn, emptyRemoved, dupesRemoved, noNumber };
}

const WORKER_SOURCE = `const processLines = ${processLines.toString()};
self.onmessage = (e) => {
  const d = e.data;
  try {
    const r = processLines(d.text, d.opts);
    self.postMessage({ id: d.id, result: { ...r, lines: [], output: r.lines.join('\\n'), linesOut: r.lines.length } });
  } catch (err) {
    self.postMessage({ id: d.id, error: err && err.message ? err.message : String(err) });
  }
};`;

/** Inputs at least this long are sorted in the worker; shorter ones inline. */
const WORKER_THRESHOLD = 20_000;
/** Longer results are previewed in the box; Copy and Download use them in full. */
const PREVIEW_CHARS = 60_000;
const BIG_INPUT = 400_000;

const SAMPLE = [
  'Track 10 - Harbour Lights',
  'track 2 - Wattle Season',
  'Track 1 - Cold Snap',
  '',
  'Track 21 - Ferry Home',
  'Track 3 - Paper Kites',
  'track 2 - Wattle Season',
  'Track 100 - Encore',
].join('\n');

interface Rendered {
  output: string;
  linesIn: number;
  linesOut: number;
  emptyRemoved: number;
  dupesRemoved: number;
  noNumber: number;
}

const root = document.querySelector<HTMLElement>('[data-tool="sort-lines"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#srt-input', root)!;
  const output = $<HTMLTextAreaElement>('#srt-output', root)!;
  const fullEl = $('#srt-full', root)!;
  const modeSel = $<HTMLSelectElement>('#srt-mode', root)!;
  const caseBox = $<HTMLInputElement>('#srt-case', root)!;
  const emptyBox = $<HTMLInputElement>('#srt-empty', root)!;
  const dupesBox = $<HTMLInputElement>('#srt-dupes', root)!;
  const trimBox = $<HTMLInputElement>('#srt-trim', root)!;
  const errorEl = $('#srt-error', root)!;
  const inEl = $('#srt-in', root)!;
  const outEl = $('#srt-out', root)!;
  const emptyEl = $('#srt-empty-n', root)!;
  const dupesEl = $('#srt-dupes-n', root)!;
  const statusEl = $('#srt-status', root)!;
  const copyBtn = $<HTMLButtonElement>('#srt-copy', root)!;
  const downloadBtn = $<HTMLButtonElement>('#srt-download', root)!;
  const reshuffleBtn = $<HTMLButtonElement>('#srt-reshuffle', root)!;
  const sampleBtn = $<HTMLButtonElement>('#srt-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#srt-clear', root)!;

  const nf = new Intl.NumberFormat('en-AU');
  let runId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest: Rendered | null = null;

  let worker: Worker | null = null;
  let workerBroken = false;
  const pending = new Map<number, (r: { result?: Rendered; error?: string }) => void>();

  function getWorker(): Worker | null {
    if (worker || workerBroken) return worker;
    try {
      const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = (e: MessageEvent<{ id: number; result?: Rendered; error?: string }>) => {
        pending.get(e.data.id)?.(e.data);
        pending.delete(e.data.id);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        workerBroken = true;
        worker = null;
        for (const resolve of pending.values()) resolve({ error: 'worker' });
        pending.clear();
      };
    } catch {
      workerBroken = true;
      worker = null;
    }
    return worker;
  }

  function inline(text: string, opts: SortOptions): Rendered {
    const r = processLines(text, opts);
    return { ...r, output: r.lines.join('\n'), linesOut: r.lines.length };
  }

  async function sortText(text: string, opts: SortOptions, id: number): Promise<Rendered> {
    const w = text.length >= WORKER_THRESHOLD ? getWorker() : null;
    if (!w) return inline(text, opts);
    const reply = await new Promise<{ result?: Rendered; error?: string }>((resolve) => {
      pending.set(id, resolve);
      w.postMessage({ id, text, opts });
    });
    if (reply.error === 'worker') return inline(text, opts);
    if (reply.error !== undefined) throw new Error(reply.error);
    return reply.result!;
  }

  /** Fisher-Yates with randomInt, in time slices so 100,000 lines never stall input. */
  async function shuffleSliced(lines: string[], id: number): Promise<boolean> {
    if (lines.length < 20_000) {
      shuffle(lines);
      return true;
    }
    let deadline = performance.now() + 10;
    for (let i = lines.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      const t = lines[i]!;
      lines[i] = lines[j]!;
      lines[j] = t;
      if ((i & 2047) === 0 && performance.now() > deadline) {
        await new Promise((r) => setTimeout(r, 0));
        if (id !== runId) return false;
        deadline = performance.now() + 10;
      }
    }
    return true;
  }

  function readOptions(): SortOptions {
    return {
      mode: modeSel.value,
      ignoreCase: caseBox.checked,
      trim: trimBox.checked,
      removeEmpty: emptyBox.checked,
      removeDupes: dupesBox.checked,
    };
  }

  const MODE_TEXT: Record<string, string> = {
    az: 'sorted A to Z',
    za: 'sorted Z to A',
    'nat-asc': 'sorted in natural order, A to Z',
    'nat-desc': 'sorted in natural order, Z to A',
    'num-asc': 'sorted by numeric value, smallest first',
    'num-desc': 'sorted by numeric value, largest first',
    'len-asc': 'sorted shortest first',
    'len-desc': 'sorted longest first',
    reverse: 'in reverse order',
    shuffle: 'shuffled into a random order',
  };

  function render(r: Rendered | null): void {
    latest = r;
    if (!r) {
      inEl.textContent = outEl.textContent = emptyEl.textContent = dupesEl.textContent = '–';
      output.value = '';
      fullEl.textContent = '';
      statusEl.textContent = '';
      copyBtn.disabled = downloadBtn.disabled = true;
      return;
    }
    inEl.textContent = nf.format(r.linesIn);
    outEl.textContent = nf.format(r.linesOut);
    emptyEl.textContent = nf.format(r.emptyRemoved);
    dupesEl.textContent = nf.format(r.dupesRemoved);
    fullEl.textContent = r.output;
    copyBtn.disabled = downloadBtn.disabled = r.linesOut === 0;

    let note = `${nf.format(r.linesOut)} ${r.linesOut === 1 ? 'line' : 'lines'} ${MODE_TEXT[modeSel.value] ?? 'sorted'}.`;
    if (r.noNumber > 0) {
      note += ` ${nf.format(r.noNumber)} ${r.noNumber === 1 ? 'line has' : 'lines have'} no number and ${r.noNumber === 1 ? 'is' : 'are'} listed last.`;
    }
    if (r.output.length > PREVIEW_CHARS) {
      const cut = r.output.lastIndexOf('\n', PREVIEW_CHARS);
      const shown = r.output.slice(0, cut > 0 ? cut : PREVIEW_CHARS);
      let shownLines = 1;
      for (let i = shown.indexOf('\n'); i !== -1; i = shown.indexOf('\n', i + 1)) shownLines++;
      output.value = shown;
      note += ` The box previews the first ${nf.format(shownLines)} lines; Copy and Download include all of them.`;
    } else {
      output.value = r.output;
    }
    statusEl.textContent = note;
  }

  async function run(): Promise<void> {
    clearTimeout(timer);
    const id = ++runId;
    const text = input.value;
    const opts = readOptions();
    reshuffleBtn.hidden = opts.mode !== 'shuffle';
    errorEl.textContent = '';
    if (text === '') {
      render(null);
      return;
    }
    try {
      const r = await sortText(text, opts, id);
      if (id !== runId) return;
      if (opts.mode === 'shuffle' && r.linesOut > 1) {
        const lines = r.output.split('\n');
        if (!(await shuffleSliced(lines, id))) return;
        r.output = lines.join('\n');
      }
      if (id === runId) render(r);
    } catch (e) {
      if (id !== runId) return;
      render(null);
      errorEl.textContent = `Could not sort this text: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), input.value.length > BIG_INPUT ? 400 : 150);
  }

  input.addEventListener('input', schedule);
  for (const el of [modeSel, caseBox, emptyBox, dupesBox, trimBox]) el.addEventListener('change', () => void run());
  reshuffleBtn.addEventListener('click', () => void run());

  sampleBtn.addEventListener('click', () => {
    input.value = SAMPLE;
    void run();
    input.focus();
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    void run();
    input.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (latest && latest.output) downloadText(`${latest.output}\n`, 'sorted-lines.txt');
  });

  void run();
}
