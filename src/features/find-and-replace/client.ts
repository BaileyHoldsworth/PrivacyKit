import { $ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

interface Job {
  id: number;
  text: string;
  source: string;
  flags: string;
  /** Replacement template. Literal in plain mode, $-expanded in regex mode. */
  replacement: string;
  literal: boolean;
  maxSpans: number;
}

interface JobResult {
  id: number;
  error?: string;
  count?: number;
  lines?: number;
  replaced?: string;
  /** Flat [start, end, start, end, …] for the first maxSpans matches. */
  spans?: number[];
  /** The replacement text produced for each recorded span. */
  subs?: string[];
}

/**
 * Runs one find-and-replace pass. Self-contained (it is stringified into a
 * Web Worker) so a pathological pattern can be stopped by a watchdog instead
 * of freezing the page. One String.replace call with a replacer function
 * counts matches, tracks which lines they sit on and records the first few
 * thousand positions for the highlighted preview.
 */
function runJob(job: Job): JobResult {
  const { text, replacement, literal } = job;
  const re = new RegExp(job.source, job.flags);

  // ECMAScript GetSubstitution: $$, $&, $`, $', $1–$99 and $<name>.
  const expand = (match: string, caps: (string | undefined)[], offset: number, named: Record<string, string> | undefined): string =>
    replacement.replace(/\$([$&`']|\d{1,2}|<([^>]*)>)/g, (all: string, tok: string, name: string | undefined) => {
      if (tok === '$') return '$';
      if (tok === '&') return match;
      if (tok === '`') return text.slice(0, offset);
      if (tok === "'") return text.slice(offset + match.length);
      if (name !== undefined) {
        if (!named) return all;
        return named[name] ?? '';
      }
      const m = caps.length;
      const n = Number(tok);
      if (tok.length === 2) {
        if (n >= 1 && n <= m) return caps[n - 1] ?? '';
        const one = Number(tok[0]);
        if (one >= 1 && one <= m) return (caps[one - 1] ?? '') + tok[1];
        return all;
      }
      return n >= 1 && n <= m ? (caps[n - 1] ?? '') : all;
    });

  let count = 0;
  let lines = 0;
  let line = 0;
  let lastLine = -1;
  let scan = 0;
  const spans: number[] = [];
  const subs: string[] = [];

  const replaced = text.replace(re, (...args: unknown[]) => {
    const hasNamed = typeof args[args.length - 1] === 'object' && args[args.length - 1] !== null;
    const named = hasNamed ? (args[args.length - 1] as Record<string, string>) : undefined;
    const offsetIdx = hasNamed ? args.length - 3 : args.length - 2;
    const match = args[0] as string;
    const offset = args[offsetIdx] as number;
    const caps = args.slice(1, offsetIdx) as (string | undefined)[];

    count++;
    while (scan < offset) {
      const nl = text.indexOf('\n', scan);
      if (nl === -1 || nl >= offset) {
        scan = offset;
        break;
      }
      line++;
      scan = nl + 1;
    }
    if (line !== lastLine) {
      lines++;
      lastLine = line;
    }
    const sub = literal ? replacement : expand(match, caps, offset, named);
    if (spans.length < job.maxSpans * 2) {
      spans.push(offset, offset + match.length);
      subs.push(sub);
    }
    return sub;
  });

  return { id: job.id, count, lines, replaced, spans, subs };
}

const WORKER_SOURCE = `const runJob = ${runJob.toString()};
self.onmessage = (e) => {
  try {
    self.postMessage(runJob(e.data));
  } catch (err) {
    self.postMessage({ id: e.data.id, error: err && err.message ? err.message : String(err) });
  }
};`;

/** Matches recorded for the preview. */
const MAX_SPANS = 5000;
/** The preview renders at most this much of the text. */
const PREVIEW_CHARS = 40_000;
/** A pass that has not finished in this time is stopped. */
const WATCHDOG_MS = 2500;

const SAMPLE_TEXT = [
  'Invoice 4471 was issued on 2026-03-14 and paid on 2026-04-02.',
  'Invoice 4472 was issued on 2026-03-28; payment is due by 2026-04-27.',
  'Send queries about either invoice to the accounts team.',
].join('\n');

const root = document.querySelector<HTMLElement>('[data-tool="find-and-replace"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#far-input', root)!;
  const findEl = $<HTMLInputElement>('#far-find', root)!;
  const replaceEl = $<HTMLInputElement>('#far-replace', root)!;
  const regexBox = $<HTMLInputElement>('#far-regex', root)!;
  const caseBox = $<HTMLInputElement>('#far-case', root)!;
  const wordBox = $<HTMLInputElement>('#far-word', root)!;
  const errorEl = $('#far-error', root)!;
  const applyBtn = $<HTMLButtonElement>('#far-apply', root)!;
  const undoBtn = $<HTMLButtonElement>('#far-undo', root)!;
  const countEl = $('#far-count', root)!;
  const linesEl = $('#far-lines', root)!;
  const lengthEl = $('#far-length', root)!;
  const lengthNowEl = $('#far-length-now', root)!;
  const preview = $('#far-preview', root)!;
  const statusEl = $('#far-status', root)!;
  const sampleBtn = $<HTMLButtonElement>('#far-sample', root)!;
  const downloadBtn = $<HTMLButtonElement>('#far-download', root)!;
  const clearBtn = $<HTMLButtonElement>('#far-clear', root)!;

  const nf = new Intl.NumberFormat('en-AU');
  const undoStack: string[] = [];
  let latestId = 0;
  let latest: JobResult | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  let worker: Worker | null = null;
  let workerUrl: string | null = null;
  let workerFailed = false;
  let resolveCurrent: ((r: JobResult) => void) | null = null;

  function escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function getWorker(): Worker | null {
    if (worker || workerFailed) return worker;
    try {
      workerUrl ??= URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
      worker = new Worker(workerUrl);
      worker.onmessage = (e: MessageEvent<JobResult>) => {
        if (e.data.id !== latestId) return;
        clearTimeout(watchdog);
        resolveCurrent?.(e.data);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        clearTimeout(watchdog);
        worker?.terminate();
        worker = null;
        resolveCurrent?.({ id: latestId, error: 'The background search stopped unexpectedly. Edit the pattern and try again.' });
      };
    } catch {
      workerFailed = true;
      worker = null;
    }
    return worker;
  }

  /** Build the RegExp source and flags, or an error message to show inline. */
  function buildPattern(): { source: string; flags: string } | { error: string } | null {
    const find = findEl.value;
    if (find === '') return null;
    const ci = caseBox.checked ? '' : 'i';
    if (!regexBox.checked) {
      // Escaped text is valid in Unicode mode, which gives Unicode-aware
      // case folding and lets "whole word" look at letters in any script.
      let source = escapeRegExp(find);
      if (wordBox.checked) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
      return { source, flags: `gu${ci}` };
    }
    // Regex mode: prefer Unicode mode, but accept patterns that only parse
    // without it (such as \- outside a character class).
    for (const unicode of [true, false]) {
      const boundary = unicode ? '[\\p{L}\\p{N}_]' : '\\w';
      const source = wordBox.checked ? `(?<!${boundary})(?:${find})(?!${boundary})` : find;
      const flags = `gm${ci}${unicode ? 'u' : ''}`;
      try {
        new RegExp(source, flags);
        return { source, flags };
      } catch (e) {
        if (!unicode) {
          // V8 reports "Invalid regular expression: /source/flags: reason"; keep the reason.
          const msg = e instanceof Error ? (e.message.split(': ').pop() ?? e.message) : String(e);
          return { error: `That pattern is not a valid regular expression: ${msg}` };
        }
      }
    }
    return null;
  }

  /** Turn \n, \t and \\ in a regex-mode replacement into the real characters. */
  function replacementTemplate(): string {
    const raw = replaceEl.value;
    if (!regexBox.checked) return raw;
    return raw.replace(/\\(n|t|r|\\)/g, (_m, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c === 'r' ? '\r' : '\\'));
  }

  function execute(job: Job): Promise<JobResult> {
    const w = getWorker();
    if (!w) {
      try {
        return Promise.resolve(runJob(job));
      } catch (e) {
        return Promise.resolve({ id: job.id, error: e instanceof Error ? e.message : String(e) });
      }
    }
    return new Promise((resolve) => {
      resolveCurrent = resolve;
      w.postMessage(job);
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        worker?.terminate();
        worker = null;
        resolve({
          id: job.id,
          error: `Stopped after ${WATCHDOG_MS / 1000} seconds: this pattern backtracks too much on this text. Make repeated parts more specific, for example [^,]* instead of .*, and avoid nesting quantifiers like (a+)+.`,
        });
      }, WATCHDOG_MS);
    });
  }

  function showPlain(text: string): void {
    if (text === '') {
      preview.innerHTML =
        '<span class="far-placeholder">Matches are highlighted here. Once you type a replacement, each match is shown struck through with its new text beside it.</span>';
      return;
    }
    preview.textContent = text.length > PREVIEW_CHARS ? text.slice(0, PREVIEW_CHARS) : text;
  }

  function resetStats(): void {
    countEl.textContent = linesEl.textContent = lengthEl.textContent = '–';
    lengthNowEl.textContent = input.value === '' ? '–' : nf.format(input.value.length);
    applyBtn.disabled = true;
  }

  function renderPreview(text: string, r: JobResult, showSubs: boolean): string {
    const spans = r.spans ?? [];
    const subs = r.subs ?? [];
    const limit = Math.min(text.length, PREVIEW_CHARS);
    let html = '';
    let pos = 0;
    let shown = 0;
    for (let i = 0; i < spans.length; i += 2) {
      const start = spans[i]!;
      const end = spans[i + 1]!;
      if (start >= limit) break;
      html += escapeHtml(text.slice(pos, start));
      const matched = escapeHtml(text.slice(start, end));
      const sub = subs[i / 2] ?? '';
      if (showSubs) {
        if (matched) html += `<del>${matched}</del>`;
        if (sub) html += `<ins>${escapeHtml(sub)}</ins>`;
        else if (!matched) html += '<mark></mark>';
      } else {
        html += `<mark>${matched}</mark>`;
      }
      pos = end;
      shown++;
    }
    html += escapeHtml(text.slice(pos, Math.max(pos, limit)));
    preview.innerHTML = html;

    const notes: string[] = [];
    if (text.length > PREVIEW_CHARS) notes.push(`The preview shows the first ${nf.format(PREVIEW_CHARS)} characters.`);
    if ((r.count ?? 0) > shown) notes.push(`${nf.format(shown)} of ${nf.format(r.count ?? 0)} matches are marked in the preview; Replace all changes every one.`);
    return notes.join(' ');
  }

  async function run(): Promise<JobResult | null> {
    clearTimeout(timer);
    const id = ++latestId;
    const text = input.value;
    errorEl.textContent = '';
    downloadBtn.disabled = text === '';

    const pattern = buildPattern();
    if (pattern === null) {
      latest = null;
      resetStats();
      showPlain(text);
      statusEl.textContent = text === '' ? '' : 'Type something in Find to highlight it.';
      return null;
    }
    if ('error' in pattern) {
      latest = null;
      resetStats();
      showPlain(text);
      errorEl.textContent = pattern.error;
      statusEl.textContent = '';
      return null;
    }

    const result = await execute({
      id,
      text,
      source: pattern.source,
      flags: pattern.flags,
      replacement: replacementTemplate(),
      literal: !regexBox.checked,
      maxSpans: MAX_SPANS,
    });
    if (id !== latestId) return null;

    if (result.error !== undefined) {
      latest = null;
      resetStats();
      showPlain(text);
      errorEl.textContent = result.error;
      statusEl.textContent = '';
      return null;
    }

    latest = result;
    const count = result.count ?? 0;
    countEl.textContent = nf.format(count);
    linesEl.textContent = nf.format(result.lines ?? 0);
    lengthNowEl.textContent = nf.format(text.length);
    lengthEl.textContent = nf.format((result.replaced ?? text).length);
    applyBtn.disabled = count === 0;
    const note = renderPreview(text, result, replaceEl.value !== '');
    if (text === '') statusEl.textContent = 'Paste some text to search.';
    else if (count === 0) statusEl.textContent = 'No matches. Check the spelling, or untick Match case and Whole words only.';
    else
      statusEl.textContent =
        (replaceEl.value === ''
          ? `${nf.format(count)} ${count === 1 ? 'match' : 'matches'}. Replace all with an empty Replace field deletes them. `
          : `${nf.format(count)} ${count === 1 ? 'match' : 'matches'} will be replaced. `) + note;
    return result;
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), input.value.length > 400_000 ? 350 : 150);
  }

  for (const el of [input, findEl, replaceEl]) el.addEventListener('input', schedule);
  for (const el of [regexBox, caseBox, wordBox]) el.addEventListener('change', () => void run());

  applyBtn.addEventListener('click', async () => {
    const before = input.value;
    const result = await run();
    if (!result || result.replaced === undefined || (result.count ?? 0) === 0 || input.value !== before) return;
    undoStack.push(before);
    if (undoStack.length > 20) undoStack.shift();
    input.value = result.replaced;
    undoBtn.disabled = false;
    const n = result.count ?? 0;
    await run();
    statusEl.textContent = `Replaced ${nf.format(n)} ${n === 1 ? 'match' : 'matches'}. Undo restores the previous text. ${statusEl.textContent}`;
  });

  undoBtn.addEventListener('click', () => {
    const prev = undoStack.pop();
    if (prev === undefined) return;
    input.value = prev;
    undoBtn.disabled = undoStack.length === 0;
    void run();
  });

  sampleBtn.addEventListener('click', () => {
    input.value = SAMPLE_TEXT;
    findEl.value = '(\\d{4})-(\\d{2})-(\\d{2})';
    replaceEl.value = '$3/$2/$1';
    regexBox.checked = true;
    caseBox.checked = false;
    wordBox.checked = false;
    void run();
  });

  clearBtn.addEventListener('click', () => {
    if (input.value !== '') {
      undoStack.push(input.value);
      undoBtn.disabled = false;
    }
    input.value = '';
    void run();
    input.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (input.value) downloadText(input.value, 'replaced-text.txt');
  });

  void run();
}
