import { $, onInput } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { copyText } from '../../lib/clipboard';
import type { CheckJob, CheckReport, LintWarning } from './check';

const root = document.querySelector<HTMLElement>('[data-tool="yaml-validator"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#yml-input', root)!;
  const output = $<HTMLTextAreaElement>('#yml-output', root)!;
  const fileInput = $<HTMLInputElement>('#yml-file', root)!;
  const inputCount = $('#yml-input-count', root)!;
  const tagsBox = $<HTMLInputElement>('#yml-tags', root)!;
  const status = $('#yml-status', root)!;
  const errorEl = $('#yml-error', root)!;
  const contextEl = $('#yml-context', root)!;
  const hintEl = $('#yml-hint', root)!;
  const warnGroup = $('#yml-warn-group', root)!;
  const warnLabel = $('#yml-warn-label', root)!;
  const warnList = $<HTMLOListElement>('#yml-warnings', root)!;
  const statDocs = $('#yml-stat-docs', root)!;
  const statKeys = $('#yml-stat-keys', root)!;
  const statDepth = $('#yml-stat-depth', root)!;
  const statWarn = $('#yml-stat-warn', root)!;

  // Valid YAML with six traps in it, across two documents.
  const SAMPLE = `# Deploy settings for the harbour-cam service
service: harbour-cam
version: 3.10
country: NO
ports:
  - 22:22
  - "8080:80"
palette:
  primary: #0b6e4f
  accent: "#f4a259"
mode: 0755
---
service: tide-feed
enabled: yes
schedule:
  - every: 15m
    window: "05:00-21:00"
`;

  const LIVE_LIMIT = 400_000;
  const byteSize = (s: string) => new Blob([s]).size;

  // ---------- helpers ----------

  function lineBounds(text: string, line: number): [number, number] {
    let start = 0;
    for (let n = 1; n < line; n++) {
      const nl = text.indexOf('\n', start);
      if (nl === -1) break;
      start = nl + 1;
    }
    const nl = text.indexOf('\n', start);
    return [start, nl === -1 ? text.length : nl];
  }

  /** Up to two lines before the error, the error line, and a caret under the column. */
  function contextFor(text: string, line: number, col: number): string {
    const width = String(line).length;
    const gutter = (n: number | null) => `${n === null ? ' '.repeat(width) : String(n).padStart(width)} | `;
    const show = (n: number) => {
      const [a, b] = lineBounds(text, n);
      return text.slice(a, b).replace(/\r$/, '').replace(/\t/g, ' ');
    };
    const from = col > 60 ? col - 50 : 1;
    const clip = (s: string) => {
      let out = s.slice(from - 1, from - 1 + 90);
      if (from > 1) out = `…${out}`;
      if (s.length > from - 1 + 90) out += '…';
      return out;
    };
    const rows: string[] = [];
    for (let n = Math.max(1, line - 2); n < line; n++) rows.push(gutter(n) + clip(show(n)));
    const errLine = show(line);
    rows.push(gutter(line) + clip(errLine));
    const caretAt = Math.min(col, errLine.length + 1) - from + (from > 1 ? 1 : 0);
    rows.push(gutter(null) + ' '.repeat(Math.max(0, caretAt)) + '^');
    return rows.join('\n');
  }

  function jumpTo(line: number, col = 1): void {
    const [start, end] = lineBounds(input.value, line);
    input.focus({ preventScroll: true });
    input.setSelectionRange(Math.min(start + col - 1, end), end);
    const lineHeight = parseFloat(getComputedStyle(input).lineHeight) || 20;
    input.scrollTop = Math.max(0, (line - 1) * lineHeight - input.clientHeight / 2);
  }

  function hintFor(reason: string): string {
    const r = reason.toLowerCase();
    if (r.includes('duplicated mapping key'))
      return 'Each key may appear only once in a mapping. Some parsers quietly keep the last value instead of failing, which hides the mistake; delete or rename one of them.';
    if (r.includes('tab characters'))
      return 'YAML indentation must use spaces. Replace the tab at the start of this line with spaces (two per level is the usual style).';
    if (r.includes('bad indentation of a mapping entry'))
      return 'Usually one of two things: a value with an unquoted colon and space in it (title: Note: read this), or a key indented differently from the keys around it. Quote the value, or line the key up with its siblings.';
    if (r.includes('bad indentation of a sequence entry'))
      return 'This list item is indented differently from the items before it. Every "- " in one list must start in the same column.';
    if (r.includes('end of the stream or a document separator is expected'))
      return 'The parser found text it cannot attach to the structure above. Check the indentation of this line against the line before it.';
    if (r.includes('multiline key') || r.includes('can not read a block mapping entry'))
      return 'A line inside a mapping has no "key: value" shape. A missing colon, or a quoted string that runs onto the next line, are the usual causes.';
    if (r.includes('unknown tag'))
      return 'The document uses a tag the standard schema does not define. Tick "Accept custom tags" to load tags such as !Ref and !Sub as { "!Ref": value }.';
    if (r.includes('unidentified alias'))
      return 'An alias (*name) refers to an anchor (&name) that is not defined earlier in the same document. Anchors do not carry across --- separators.';
    if (r.includes('within a double quoted scalar') || r.includes('within a single quoted scalar'))
      return 'A quoted string is never closed. Look for a missing quote on this line or an earlier one.';
    if (r.includes('missed comma between flow collection entries'))
      return 'Inside { } or [ ], entries are separated by commas, and brackets must match.';
    return '';
  }

  /** Past this the output box shows a preview; Copy and Download use the full text. */
  const PREVIEW_CHARS = 500_000;
  let fullOutput = '';

  function setOutput(text: string): void {
    fullOutput = text;
    if (text.length <= PREVIEW_CHARS) {
      output.value = text;
      return;
    }
    const cut = text.lastIndexOf('\n', PREVIEW_CHARS);
    output.value = text.slice(0, cut > 0 ? cut : PREVIEW_CHARS);
  }

  function clearOutput(): void {
    setOutput('');
    statDocs.textContent = '–';
    statKeys.textContent = '–';
    statDepth.textContent = '–';
  }

  function renderWarnings(list: LintWarning[], parserWarnings: string[]): void {
    warnList.textContent = '';
    const total = list.length + parserWarnings.length;
    statWarn.textContent = total.toLocaleString();
    warnGroup.hidden = total === 0;
    warnLabel.textContent = `Warnings (${total.toLocaleString()}${list.length >= 500 ? '+' : ''})`;
    const frag = document.createDocumentFragment();
    for (const w of list) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost btn-sm';
      btn.textContent = `Line ${w.line}`;
      btn.setAttribute('aria-label', `Go to line ${w.line}`);
      btn.addEventListener('click', () => jumpTo(w.line, w.col));
      const msg = document.createElement('span');
      msg.textContent = w.message;
      li.append(btn, msg);
      frag.append(li);
    }
    for (const p of parserWarnings) {
      const li = document.createElement('li');
      li.textContent = `Parser: ${p}`;
      frag.append(li);
    }
    warnList.append(frag);
  }

  // ---------- validation (in a worker) ----------

  let worker: Worker | null = null;
  let workerDown = false;
  let seq = 0;
  const pending = new Map<number, (r: CheckReport | null) => void>();

  function getWorker(): Worker | null {
    if (worker || workerDown) return worker;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      workerDown = true;
      return null;
    }
    worker.onmessage = (e: MessageEvent<{ id: number; report: CheckReport }>) => {
      const done = pending.get(e.data.id);
      pending.delete(e.data.id);
      done?.(e.data.report);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      workerDown = true;
      worker?.terminate();
      worker = null;
      for (const done of pending.values()) done(null);
      pending.clear();
    };
    return worker;
  }

  async function check(job: CheckJob): Promise<CheckReport> {
    const w = getWorker();
    if (w) {
      const id = ++seq;
      const report = await new Promise<CheckReport | null>((resolve) => {
        pending.set(id, resolve);
        w.postMessage({ id, ...job });
      });
      if (report) return report;
    }
    const { runCheck } = await import('./check');
    return runCheck(job);
  }

  let runToken = 0;

  async function validate(jump: boolean): Promise<void> {
    const token = ++runToken;
    const raw = input.value;
    if (!raw.trim()) {
      errorEl.textContent = '';
      contextEl.hidden = true;
      hintEl.hidden = true;
      status.hidden = true;
      clearOutput();
      renderWarnings([], []);
      statWarn.textContent = '–';
      return;
    }
    if (raw.length > LIVE_LIMIT) {
      status.textContent = 'Checking…';
      status.className = 'badge';
      status.hidden = false;
    }
    const report = await check({ text: raw, allowCustomTags: tagsBox.checked });
    if (token !== runToken) return; // a newer edit already started another check
    const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
    errorEl.textContent = '';
    contextEl.hidden = true;
    hintEl.hidden = true;

    if (!report.ok) {
      status.textContent = 'Invalid YAML';
      status.className = 'badge badge-danger';
      status.hidden = false;
      clearOutput();
      if (report.line !== null && report.col !== null) {
        errorEl.textContent = `Line ${report.line}, column ${report.col}: ${report.reason}.`;
        contextEl.textContent = contextFor(text, report.line, report.col);
        contextEl.hidden = false;
        if (jump) jumpTo(report.line, report.col);
      } else {
        errorEl.textContent = `${report.reason}.`;
      }
      const hint = hintFor(report.reason);
      hintEl.textContent = hint;
      hintEl.hidden = !hint;
      renderWarnings(report.lint, []);
      return;
    }

    const n = report.documents;
    const lintCount = report.lint.length;
    status.textContent = lintCount ? `Valid, ${lintCount} warning${lintCount === 1 ? '' : 's'}` : 'Valid YAML';
    status.className = lintCount ? 'badge badge-warn' : 'badge badge-ok';
    status.hidden = false;
    statDocs.textContent = n.toLocaleString();
    statKeys.textContent = report.keys.toLocaleString();
    statDepth.textContent = report.depth.toLocaleString();
    const hints: string[] = [];
    if (report.json === null) {
      setOutput('');
      errorEl.textContent = 'The YAML is valid, but it contains a structure JSON cannot show (such as a reference loop).';
    } else {
      setOutput(report.json);
      if (report.json.length > output.value.length) {
        hints.push(`The JSON is ${formatBytes(byteSize(report.json))}, so the box shows only the start; Copy and Download include all of it.`);
      }
    }
    if (n > 1) hints.unshift(`This file holds ${n} documents separated by ---, so the JSON below is an array with one entry per document.`);
    hintEl.textContent = hints.join(' ');
    hintEl.hidden = hints.length === 0;
    renderWarnings(report.lint, report.parserWarnings);
  }

  // ---------- events ----------

  function updateCount(): void {
    const n = input.value.length;
    let msg = n ? `${n.toLocaleString()} character${n === 1 ? '' : 's'} · ${input.value.split('\n').length.toLocaleString()} lines · ${formatBytes(byteSize(input.value))}` : '0 characters';
    if (n > LIVE_LIMIT) msg += '. Large file: press Validate to check it.';
    inputCount.textContent = msg;
  }

  onInput(
    input,
    () => {
      updateCount();
      if (input.value.length <= LIVE_LIMIT) void validate(false);
      else {
        runToken++;
        clearOutput();
        renderWarnings([], []);
        statWarn.textContent = '–';
        errorEl.textContent = '';
        contextEl.hidden = true;
        hintEl.hidden = true;
        status.textContent = 'Not checked yet';
        status.className = 'badge';
        status.hidden = false;
      }
    },
    250
  );
  tagsBox.addEventListener('change', () => void validate(false));

  $('#yml-validate', root)!.addEventListener('click', () => {
    if (!input.value.trim()) {
      errorEl.textContent = 'Nothing to validate yet. Paste YAML above, open a file, or load the sample.';
      return;
    }
    void validate(true);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void validate(true);
    }
  });

  $('#yml-sample', root)!.addEventListener('click', () => {
    input.value = SAMPLE;
    updateCount();
    void validate(false);
  });

  $('#yml-clear', root)!.addEventListener('click', () => {
    input.value = '';
    updateCount();
    void validate(false);
    input.focus();
  });

  $('#yml-open', root)!.addEventListener('click', () => fileInput.click());
  async function loadFile(file: File): Promise<void> {
    if (file.size > 20 * 1024 * 1024) {
      errorEl.textContent = `${file.name} is ${formatBytes(file.size)}; files over 20 MB are too large to check in a text box.`;
      return;
    }
    try {
      input.value = await file.text();
    } catch {
      errorEl.textContent = `Could not read ${file.name}.`;
      return;
    }
    updateCount();
    void validate(true);
  }
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file) void loadFile(file);
  });
  input.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
  });
  input.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    e.preventDefault();
    void loadFile(file);
  });

  $('#yml-copy', root)!.addEventListener('click', () => {
    if (!fullOutput) {
      showToast('Nothing to copy yet: validate some YAML first', 'error');
      return;
    }
    void copyText(fullOutput);
  });

  $('#yml-download', root)!.addEventListener('click', () => {
    if (!fullOutput) {
      showToast('Nothing to download yet: validate some YAML first', 'error');
      return;
    }
    downloadText(`${fullOutput}\n`, 'parsed.json', 'application/json');
  });

  updateCount();
  if (input.value.trim()) void validate(false);
}
