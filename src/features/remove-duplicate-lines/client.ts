import { $ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

type KeepMode = 'first' | 'last';
type BlankMode = 'remove' | 'keep' | 'dedupe';

interface Options {
  ignoreCase: boolean;
  trim: boolean;
  keep: KeepMode;
  blank: BlankMode;
}

interface Repeat {
  /** The line as it appears in the output (the occurrence that was kept). */
  line: string;
  /** How many times the line (under the comparison rules) appeared. */
  count: number;
  /** Position of the first occurrence, used to break ties in the list. */
  first: number;
}

interface Result {
  output: string;
  linesIn: number;
  linesOut: number;
  dupes: number;
  blanksRemoved: number;
  repeats: Repeat[];
}

/** Work in slices of this many milliseconds, then yield so typing stays smooth. */
const SLICE_MS = 10;
/** Check the clock every this many lines (performance.now() is not free). */
const CHECK_EVERY = 4096;
/** Inputs above this size wait longer after the last keystroke. */
const BIG_INPUT = 400_000;
/** Rows rendered in the removed-duplicates list. */
const LIST_LIMIT = 200;
/**
 * The result box shows at most this many characters. A textarea holding 1 MB
 * takes about 200 ms to lay out, so long results are previewed and Copy and
 * Download read the full text from a hidden element instead.
 */
const PREVIEW_CHARS = 60_000;

const SAMPLE = [
  'tomatoes',
  'Basil',
  'olive oil',
  'garlic',
  'basil',
  'tomatoes',
  '',
  'parmesan  ',
  'garlic',
  'parmesan',
  'pine nuts',
  'tomatoes',
].join('\n');

const root = document.querySelector<HTMLElement>('[data-tool="remove-duplicate-lines"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#rdl-input', root)!;
  const output = $<HTMLTextAreaElement>('#rdl-output', root)!;
  const fullEl = $('#rdl-full', root)!;
  const inputInfo = $('#rdl-input-info', root)!;
  const caseBox = $<HTMLInputElement>('#rdl-case', root)!;
  const trimBox = $<HTMLInputElement>('#rdl-trim', root)!;
  const keepSel = $<HTMLSelectElement>('#rdl-keep', root)!;
  const blankSel = $<HTMLSelectElement>('#rdl-blank', root)!;
  const errorEl = $('#rdl-error', root)!;
  const inEl = $('#rdl-in', root)!;
  const outEl = $('#rdl-out', root)!;
  const dupesEl = $('#rdl-dupes', root)!;
  const blanksEl = $('#rdl-blanks', root)!;
  const statusEl = $('#rdl-status', root)!;
  const copyBtn = $<HTMLButtonElement>('#rdl-copy', root)!;
  const downloadBtn = $<HTMLButtonElement>('#rdl-download', root)!;
  const sampleBtn = $<HTMLButtonElement>('#rdl-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#rdl-clear', root)!;
  const removedDetails = $<HTMLDetailsElement>('#rdl-removed', root)!;
  const removedList = $('#rdl-removed-list', root)!;
  const removedEmpty = $('#rdl-removed-empty', root)!;
  const removedMore = $('#rdl-removed-more', root)!;

  const nf = new Intl.NumberFormat('en-AU');
  let runId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest: Result | null = null;

  const yieldToBrowser = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  function readOptions(): Options {
    return {
      ignoreCase: caseBox.checked,
      trim: trimBox.checked,
      keep: keepSel.value === 'last' ? 'last' : 'first',
      blank: (['remove', 'keep', 'dedupe'] as const).find((m) => m === blankSel.value) ?? 'remove',
    };
  }

  /** Split on LF (textarea values are LF-normalised), tolerating stray CRs. */
  function splitLines(text: string): string[] {
    const lines = text.includes('\n') ? text.split('\n') : text.split('\r');
    // A trailing newline ends the last line; it does not start an empty one.
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    return lines;
  }

  /**
   * One pass with a Map keyed by the comparison form of each line, so the
   * whole job is O(n) whatever the order. Returns null if a newer run started.
   */
  async function dedupe(text: string, opts: Options, id: number): Promise<Result | null> {
    const raw = splitLines(text);
    const n = raw.length;
    // Per line: its comparison key, or null for an empty line handled by
    // the blank-line rule (kept or removed without deduplication).
    const keys: (string | null)[] = new Array(n);
    const stats = new Map<string, Repeat>();
    let blanksRemoved = 0;
    let deadline = performance.now() + SLICE_MS;

    for (let i = 0; i < n; i++) {
      let line = raw[i]!;
      if (line.endsWith('\r')) raw[i] = line = line.slice(0, -1);
      const isBlank = line.trim() === '';
      if (isBlank && opts.blank !== 'dedupe') {
        keys[i] = null;
        if (opts.blank === 'remove') blanksRemoved++;
      } else {
        let key = opts.trim ? line.trim() : line;
        if (opts.ignoreCase) key = key.toLowerCase();
        keys[i] = key;
        const seen = stats.get(key);
        if (seen) {
          seen.count++;
          if (opts.keep === 'last') seen.line = line;
        } else {
          stats.set(key, { line, count: 1, first: i });
        }
      }
      if (i % CHECK_EVERY === CHECK_EVERY - 1 && performance.now() > deadline) {
        await yieldToBrowser();
        if (id !== runId) return null;
        deadline = performance.now() + SLICE_MS;
      }
    }

    // Second pass: emit each key at the occurrence we keep. For "first" that
    // is the first time the key is met; for "last" it is when the remaining
    // count for that key drops to its final occurrence.
    const out: string[] = [];
    const remaining = new Map<string, number>();
    let dupes = 0;
    for (let i = 0; i < n; i++) {
      const key = keys[i];
      if (key === null) {
        if (opts.blank === 'keep') out.push(raw[i]!);
      } else {
        const total = stats.get(key)!.count;
        const left = (remaining.get(key) ?? total) - 1;
        remaining.set(key, left);
        const keepIt = opts.keep === 'first' ? left === total - 1 : left === 0;
        if (keepIt) out.push(raw[i]!);
        else dupes++;
      }
      if (i % CHECK_EVERY === CHECK_EVERY - 1 && performance.now() > deadline) {
        await yieldToBrowser();
        if (id !== runId) return null;
        deadline = performance.now() + SLICE_MS;
      }
    }

    const repeats: Repeat[] = [];
    for (const r of stats.values()) if (r.count > 1) repeats.push(r);
    repeats.sort((a, b) => b.count - a.count || a.first - b.first);

    return {
      output: out.join('\n'),
      linesIn: text === '' ? 0 : n,
      linesOut: out.length,
      dupes,
      blanksRemoved,
      repeats,
    };
  }

  function renderRepeats(result: Result | null): void {
    removedList.textContent = '';
    const repeats = result?.repeats ?? [];
    removedEmpty.hidden = repeats.length > 0;
    removedMore.hidden = repeats.length <= LIST_LIMIT;
    if (!removedDetails.open || repeats.length === 0) return;

    const frag = document.createDocumentFragment();
    for (const r of repeats.slice(0, LIST_LIMIT)) {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.className = 'rdl-line';
      text.textContent = r.line.trim() === '' ? '(empty line)' : r.line;
      const badge = document.createElement('span');
      badge.className = 'badge';
      const removed = r.count - 1;
      badge.textContent = `${nf.format(r.count)}× seen, ${nf.format(removed)} removed`;
      li.append(text, badge);
      frag.append(li);
    }
    removedList.append(frag);
    if (repeats.length > LIST_LIMIT) {
      removedMore.textContent = `Showing the ${LIST_LIMIT} most repeated of ${nf.format(repeats.length)} lines that had duplicates.`;
    }
  }

  function render(result: Result | null, text: string): void {
    latest = result;
    if (!result || text === '') {
      inEl.textContent = outEl.textContent = dupesEl.textContent = blanksEl.textContent = '–';
      output.value = '';
      fullEl.textContent = '';
      statusEl.textContent = '';
      inputInfo.textContent = 'Works on pastes of several megabytes. Line order is kept.';
      copyBtn.disabled = downloadBtn.disabled = true;
      renderRepeats(null);
      return;
    }
    inEl.textContent = nf.format(result.linesIn);
    outEl.textContent = nf.format(result.linesOut);
    dupesEl.textContent = nf.format(result.dupes);
    blanksEl.textContent = nf.format(result.blanksRemoved);
    fullEl.textContent = result.output;
    let previewNote = '';
    if (result.output.length > PREVIEW_CHARS) {
      const cut = result.output.lastIndexOf('\n', PREVIEW_CHARS);
      const shown = result.output.slice(0, cut > 0 ? cut : PREVIEW_CHARS);
      let shownLines = 1;
      for (let i = shown.indexOf('\n'); i !== -1; i = shown.indexOf('\n', i + 1)) shownLines++;
      output.value = shown;
      previewNote = ` The box previews the first ${nf.format(shownLines)} lines; Copy and Download include all ${nf.format(result.linesOut)}.`;
    } else {
      output.value = result.output;
    }
    copyBtn.disabled = downloadBtn.disabled = result.linesOut === 0;
    inputInfo.textContent = `${nf.format(result.linesIn)} ${result.linesIn === 1 ? 'line' : 'lines'}, ${nf.format(text.length)} characters`;

    const distinct = result.repeats.length;
    statusEl.textContent =
      result.dupes === 0
        ? 'No duplicate lines found under the current comparison rules.'
        : `${nf.format(distinct)} ${distinct === 1 ? 'line was' : 'different lines were'} repeated; ${nf.format(result.dupes)} extra ${result.dupes === 1 ? 'copy' : 'copies'} removed.`;
    statusEl.textContent += previewNote;
    renderRepeats(result);
  }

  async function run(): Promise<void> {
    clearTimeout(timer);
    const id = ++runId;
    const text = input.value;
    errorEl.textContent = '';
    if (text === '') {
      render(null, text);
      return;
    }
    try {
      const result = await dedupe(text, readOptions(), id);
      if (result && id === runId) render(result, text);
    } catch (e) {
      errorEl.textContent = `Could not process this text: ${e instanceof Error ? e.message : String(e)}. Try a smaller piece.`;
    }
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), input.value.length > BIG_INPUT ? 400 : 150);
  }

  input.addEventListener('input', schedule);
  for (const el of [caseBox, trimBox, keepSel, blankSel]) el.addEventListener('change', () => void run());

  removedDetails.addEventListener('toggle', () => renderRepeats(latest));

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
    if (latest && latest.output) downloadText(`${latest.output}\n`, 'unique-lines.txt');
  });

  void run();
}
