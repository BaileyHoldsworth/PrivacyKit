import { $ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

interface CleanOptions {
  mode: 'para' | 'all' | 'keep';
  /** What each removed line break (or run of breaks) becomes. */
  sep: string;
  collapse: boolean;
  trim: boolean;
  removeEmpty: boolean;
  tabs: boolean;
  nbsp: boolean;
  zeroWidth: boolean;
  hyphen: boolean;
}

interface CleanResult {
  text: string;
  breaksIn: number;
  breaksOut: number;
  nbsp: number;
  zeroWidth: number;
  tabs: number;
  hyphens: number;
  /** Line-end hyphens that could be rejoined (counted when rejoining is off). */
  hyphenCandidates: number;
}

/**
 * The whole clean-up as a chain of regex passes. Self-contained (it is also
 * stringified into a Web Worker for multi-megabyte input), so it may only
 * use its parameters and built-ins.
 */
function cleanText(input: string, o: CleanOptions): CleanResult {
  let t = input.replace(/\r\n?/g, '\n');
  const countBreaks = (s: string): number => {
    let n = 0;
    for (let i = s.indexOf('\n'); i !== -1; i = s.indexOf('\n', i + 1)) n++;
    return n;
  };
  const breaksIn = countBreaks(t);
  let nbsp = 0;
  let zeroWidth = 0;
  let tabs = 0;
  let hyphens = 0;
  let hyphenCandidates = 0;

  if (o.zeroWidth) {
    // Zero-width space, word joiner, BOM, Mongolian vowel separator and soft
    // hyphen always go. Zero-width joiners and non-joiners are kept inside
    // words and emoji, where Persian, Indic scripts and emoji sequences such
    // as the family emoji need them.
    t = t.replace(
      /[​⁠﻿᠎­]|‌(?!\p{L})|(?<!\p{L})‌|‍(?![\p{L}\p{M}\p{Extended_Pictographic}])|(?<![\p{L}\p{M}\p{Extended_Pictographic}\p{Emoji_Modifier}️])‍/gu,
      () => {
        zeroWidth++;
        return '';
      }
    );
  }
  if (o.nbsp) {
    t = t.replace(/[    -  ]/g, () => {
      nbsp++;
      return ' ';
    });
  }
  if (o.tabs) {
    t = t.replace(/\t/g, () => {
      tabs++;
      return ' ';
    });
  }
  // "infor-\nmation" becomes "information", but only when the next line
  // starts with a lowercase letter, so "Covid-\n19" and lists are left alone.
  const lineEndHyphen = /(\p{L})-[ \t]*\n[ \t]*(?=\p{Ll})/gu;
  if (o.hyphen) {
    t = t.replace(lineEndHyphen, (_m, letter: string) => {
      hyphens++;
      return letter;
    });
  } else {
    for (const _ of t.matchAll(lineEndHyphen)) hyphenCandidates++;
  }
  if (o.trim) t = t.replace(/^[ \t]+|[ \t]+$/gm, '');

  if (o.mode === 'all') {
    t = t.replace(/^\n+|\n+$/g, '').replace(/\n+/g, o.sep);
  } else if (o.mode === 'para') {
    t = t
      .replace(/^\s*\n|\n\s*$/g, '')
      .split(/\n[ \t]*\n\s*/)
      .map((p) => p.replace(/\n/g, o.sep))
      .join('\n\n');
  } else if (o.removeEmpty) {
    t = t
      .split('\n')
      .filter((line) => line.trim() !== '')
      .join('\n');
  }

  if (o.collapse) t = t.replace(/ {2,}/g, ' ');
  if (o.trim) t = t.trim();

  return { text: t, breaksIn, breaksOut: countBreaks(t), nbsp, zeroWidth, tabs, hyphens, hyphenCandidates };
}

const WORKER_SOURCE = `const cleanText = ${cleanText.toString()};
self.onmessage = (e) => {
  try {
    self.postMessage({ id: e.data.id, result: cleanText(e.data.text, e.data.opts) });
  } catch (err) {
    self.postMessage({ id: e.data.id, error: err && err.message ? err.message : String(err) });
  }
};`;

/** Inputs this long or longer are cleaned in a worker. */
const WORKER_THRESHOLD = 200_000;
/** Longer results are previewed in the box; Copy and Download carry everything. */
const PREVIEW_CHARS = 60_000;

const SAMPLE = [
  'The survey ran from March to May and drew 1,204 responses from',
  'households across the region.  Most respondents  said the new',
  'timetable was easier to follow, though several asked for more infor-',
  'mation about weekend services.​',
  '',
  '\tA second round is planned for spring, with results due',
  'by the end of the year.   ',
].join('\n');

const root = document.querySelector<HTMLElement>('[data-tool="remove-line-breaks"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#wsp-input', root)!;
  const output = $<HTMLTextAreaElement>('#wsp-output', root)!;
  const fullEl = $('#wsp-full', root)!;
  const modeSel = $<HTMLSelectElement>('#wsp-mode', root)!;
  const sepSel = $<HTMLSelectElement>('#wsp-sep', root)!;
  const customField = $('#wsp-custom-field', root)!;
  const customEl = $<HTMLInputElement>('#wsp-custom', root)!;
  const boxes = {
    collapse: $<HTMLInputElement>('#wsp-collapse', root)!,
    trim: $<HTMLInputElement>('#wsp-trim', root)!,
    removeEmpty: $<HTMLInputElement>('#wsp-empty', root)!,
    tabs: $<HTMLInputElement>('#wsp-tabs', root)!,
    nbsp: $<HTMLInputElement>('#wsp-nbsp', root)!,
    zeroWidth: $<HTMLInputElement>('#wsp-zw', root)!,
    hyphen: $<HTMLInputElement>('#wsp-hyphen', root)!,
  };
  const errorEl = $('#wsp-error', root)!;
  const charsInEl = $('#wsp-chars-in', root)!;
  const charsOutEl = $('#wsp-chars-out', root)!;
  const breaksInEl = $('#wsp-breaks-in', root)!;
  const breaksOutEl = $('#wsp-breaks-out', root)!;
  const statusEl = $('#wsp-status', root)!;
  const copyBtn = $<HTMLButtonElement>('#wsp-copy', root)!;
  const downloadBtn = $<HTMLButtonElement>('#wsp-download', root)!;
  const sampleBtn = $<HTMLButtonElement>('#wsp-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#wsp-clear', root)!;

  const nf = new Intl.NumberFormat('en-AU');
  let runId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest: CleanResult | null = null;
  let worker: Worker | null = null;
  let workerFailed = false;
  const pending = new Map<number, (r: { result?: CleanResult; error?: string }) => void>();

  function getWorker(): Worker | null {
    if (worker || workerFailed) return worker;
    try {
      worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' })));
      worker.onmessage = (e: MessageEvent<{ id: number; result?: CleanResult; error?: string }>) => {
        pending.get(e.data.id)?.(e.data);
        pending.delete(e.data.id);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        workerFailed = true;
        worker = null;
        for (const resolve of pending.values()) resolve({ error: 'worker' });
        pending.clear();
      };
    } catch {
      workerFailed = true;
    }
    return worker;
  }

  async function clean(text: string, opts: CleanOptions, id: number): Promise<CleanResult> {
    const w = text.length >= WORKER_THRESHOLD ? getWorker() : null;
    if (!w) return cleanText(text, opts);
    const reply = await new Promise<{ result?: CleanResult; error?: string }>((resolve) => {
      pending.set(id, resolve);
      w.postMessage({ id, text, opts });
    });
    if (reply.error === 'worker') return cleanText(text, opts);
    if (reply.error !== undefined) throw new Error(reply.error);
    return reply.result!;
  }

  function readOptions(): CleanOptions {
    const mode: CleanOptions['mode'] = modeSel.value === 'all' ? 'all' : modeSel.value === 'keep' ? 'keep' : 'para';
    const sep = { space: ' ', none: '', comma: ', ', custom: customEl.value }[sepSel.value] ?? ' ';
    return {
      mode,
      sep,
      collapse: boxes.collapse.checked,
      trim: boxes.trim.checked,
      removeEmpty: boxes.removeEmpty.checked,
      tabs: boxes.tabs.checked,
      nbsp: boxes.nbsp.checked,
      zeroWidth: boxes.zeroWidth.checked,
      hyphen: boxes.hyphen.checked,
    };
  }

  function syncControls(): void {
    const keep = modeSel.value === 'keep';
    sepSel.disabled = keep;
    customField.hidden = keep || sepSel.value !== 'custom';
    // Empty lines only survive when line breaks are kept; the other modes
    // already fold them away.
    boxes.removeEmpty.disabled = !keep;
  }

  const plural = (n: number, one: string, many: string): string => `${nf.format(n)} ${n === 1 ? one : many}`;

  function render(r: CleanResult | null, text: string): void {
    latest = r;
    if (!r) {
      charsInEl.textContent = charsOutEl.textContent = breaksInEl.textContent = breaksOutEl.textContent = '–';
      output.value = '';
      fullEl.textContent = '';
      statusEl.textContent = '';
      copyBtn.disabled = downloadBtn.disabled = true;
      return;
    }
    charsInEl.textContent = nf.format(text.length);
    charsOutEl.textContent = nf.format(r.text.length);
    breaksInEl.textContent = nf.format(r.breaksIn);
    breaksOutEl.textContent = nf.format(r.breaksOut);
    fullEl.textContent = r.text;
    copyBtn.disabled = downloadBtn.disabled = r.text === '';

    const fixes: string[] = [];
    if (r.nbsp) fixes.push(plural(r.nbsp, 'non-breaking or special space converted', 'non-breaking or special spaces converted'));
    if (r.zeroWidth) fixes.push(plural(r.zeroWidth, 'zero-width character removed', 'zero-width characters removed'));
    if (r.tabs) fixes.push(plural(r.tabs, 'tab converted', 'tabs converted'));
    if (r.hyphens) fixes.push(plural(r.hyphens, 'hyphenated word rejoined', 'hyphenated words rejoined'));
    const saved = text.length - r.text.length;
    let note =
      saved > 0
        ? `${plural(saved, 'character', 'characters')} shorter.`
        : saved < 0
          ? `${plural(-saved, 'character', 'characters')} longer (the separator adds them).`
          : 'Same length as the original.';
    if (fixes.length) note += ` ${fixes.join(', ')}.`;
    if (r.hyphenCandidates) {
      note += ` ${plural(r.hyphenCandidates, 'word looks', 'words look')} split by a hyphen at a line end; tick Rejoin words to join ${r.hyphenCandidates === 1 ? 'it' : 'them'}.`;
    }
    if (r.text.length > PREVIEW_CHARS) {
      const cut = r.text.lastIndexOf(' ', PREVIEW_CHARS);
      output.value = r.text.slice(0, cut > PREVIEW_CHARS / 2 ? cut : PREVIEW_CHARS);
      note += ` The box previews the first ${nf.format(output.value.length)} characters; Copy and Download include all of them.`;
    } else {
      output.value = r.text;
    }
    statusEl.textContent = note.charAt(0).toUpperCase() + note.slice(1);
  }

  async function run(): Promise<void> {
    clearTimeout(timer);
    syncControls();
    const id = ++runId;
    const text = input.value;
    errorEl.textContent = '';
    if (text === '') {
      render(null, text);
      return;
    }
    try {
      const r = await clean(text, readOptions(), id);
      if (id === runId) render(r, text);
    } catch (e) {
      if (id !== runId) return;
      render(null, text);
      errorEl.textContent = `Could not clean this text: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), input.value.length > 400_000 ? 400 : 150);
  }

  input.addEventListener('input', schedule);
  customEl.addEventListener('input', schedule);
  for (const el of [modeSel, sepSel, ...Object.values(boxes)]) el.addEventListener('change', () => void run());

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
    if (latest && latest.text) downloadText(latest.text, 'cleaned-text.txt');
  });

  void run();
}
