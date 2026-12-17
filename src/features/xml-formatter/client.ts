import { $, onInput } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { copyText } from '../../lib/clipboard';
import type { XmlMode, XmlOptions, XmlResult } from './format';

const root = document.querySelector<HTMLElement>('[data-tool="xml-formatter"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#xmlf-input', root)!;
  const output = $<HTMLTextAreaElement>('#xmlf-output', root)!;
  const fileInput = $<HTMLInputElement>('#xmlf-file', root)!;
  const inputCount = $('#xmlf-input-count', root)!;
  const indentSelect = $<HTMLSelectElement>('#xmlf-indent', root)!;
  const stripBox = $<HTMLInputElement>('#xmlf-strip', root)!;
  const status = $('#xmlf-status', root)!;
  const errorEl = $('#xmlf-error', root)!;
  const contextEl = $('#xmlf-context', root)!;
  const hintEl = $('#xmlf-hint', root)!;
  const statElements = $('#xmlf-stat-elements', root)!;
  const statAttrs = $('#xmlf-stat-attrs', root)!;
  const statDepth = $('#xmlf-stat-depth', root)!;
  const statSize = $('#xmlf-stat-size', root)!;
  const outputNote = $('#xmlf-output-note', root)!;
  const formatBtn = $<HTMLButtonElement>('#xmlf-format', root)!;
  const minifyBtn = $<HTMLButtonElement>('#xmlf-minify', root)!;
  const validateBtn = $<HTMLButtonElement>('#xmlf-validate', root)!;

  // A tide-gauge export: a comment, CDATA holding "&" and ">", a self-closing
  // element and an empty one, all on a single line.
  const SAMPLE =
    '<?xml version="1.0" encoding="UTF-8"?>\n<!-- Hourly readings, Hobart tide gauge -->\n' +
    '<station id="TAS-HB-04" tz="Australia/Hobart"><reading time="2026-03-14T06:00">' +
    '<height unit="m">1.27</height><note><![CDATA[Swell > 2 m & rising]]></note></reading>' +
    '<reading time="2026-03-14T07:00"><height unit="m">1.41</height><note/></reading>' +
    '<keeper>Port <b>Arthur</b> office</keeper></station>';

  let downloadBase = 'document';
  let downloadExt = 'xml';
  let lastMode: XmlMode = 'format';
  let busy = false;

  /**
   * A text box takes roughly 0.3 ms per kilobyte to lay out, so a 6 MB result
   * would freeze the page for seconds. Past this size the boxes show a
   * preview; the full text stays in memory for the parser, Copy and Download.
   */
  const PREVIEW_CHARS = 500_000;
  /** A large opened file, held here instead of in the (read-only) input box. */
  let openedFile: { name: string; text: string } | null = null;
  let fullOutput = '';

  const sourceText = () => (openedFile ? openedFile.text : input.value);

  function previewOf(text: string): string {
    if (text.length <= PREVIEW_CHARS) return text;
    const cut = text.lastIndexOf('\n', PREVIEW_CHARS);
    return text.slice(0, cut > PREVIEW_CHARS / 2 ? cut : PREVIEW_CHARS);
  }

  // ---------- well-formedness check (DOMParser) ----------

  interface XmlIssue {
    message: string;
    line: number | null;
    col: number | null;
  }

  /** Namespace the engine puts its <parsererror> in, so a real element of that name is not mistaken for one. */
  let errorNs: string | null | undefined;
  function parserErrorNs(): string | null {
    if (errorNs === undefined) {
      const bad = new DOMParser().parseFromString('<', 'application/xml');
      errorNs = bad.getElementsByTagName('parsererror')[0]?.namespaceURI ?? null;
    }
    return errorNs;
  }

  function tidy(message: string): string {
    const m = message.trim().replace(/\s+/g, ' ').replace(/\.$/, '');
    return m.charAt(0).toUpperCase() + m.slice(1);
  }

  function describeParserError(raw: string): XmlIssue {
    // Chromium and Safari (libxml2): "error on line 4 at column 29: Opening and ending tag mismatch: …"
    const lib = /line (\d+) at column (\d+):\s*([^\n]+)/i.exec(raw);
    if (lib) return { line: Number(lib[1]), col: Number(lib[2]), message: tidy(lib[3]!) };
    // Firefox: "XML Parsing Error: mismatched tag. Expected: </b>. Location: … Line Number 4, Column 29:"
    const fx = /XML Parsing Error:\s*([^\n]+)[\s\S]*?Line Number (\d+), Column (\d+)/i.exec(raw);
    if (fx) return { line: Number(fx[2]), col: Number(fx[3]), message: tidy(fx[1]!) };
    return { line: null, col: null, message: tidy(raw).slice(0, 200) || 'The document is not well-formed' };
  }

  function checkXml(text: string): XmlIssue | null {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    const ns = parserErrorNs();
    const found = ns ? doc.getElementsByTagNameNS(ns, 'parsererror') : doc.getElementsByTagName('parsererror');
    const pe = found[0];
    return pe ? describeParserError(pe.textContent ?? '') : null;
  }

  /** Plain-language follow-up for the parser messages people hit most. */
  function hintFor(message: string): string {
    const m = message.toLowerCase();
    if (/entity '?[\w.-]+'? not defined|undefined entity/.test(m))
      return 'XML predefines only five named entities: &lt; &gt; &amp; &quot; and &apos;. Write &#160; instead of &nbsp; (and &#169; instead of &copy;), or declare the entity in a DOCTYPE.';
    if (/xml declaration allowed only|text declaration not at start|xml or text declaration/.test(m))
      return 'Something comes before <?xml …?>: usually a blank line, a space or a stray character. The declaration must be the very first thing in the document.';
    if (/entityref|not well-formed|expecting ';'/.test(m))
      return 'A bare & has to be written as &amp;, in text and inside attribute values alike (a URL query string is the usual culprit).';
    if (/invalid element name/.test(m))
      return 'A literal < in text has to be written as &lt;, or the text wrapped in a <![CDATA[ … ]]> section.';
    if (/tag mismatch|mismatched tag/.test(m))
      return 'An end tag does not match the element that is currently open. Look for a missing end tag above this line, or a name that differs only in case: XML names are case-sensitive.';
    if (/extra content at the end|junk after document element/.test(m))
      return 'An XML document has exactly one root element. Wrap everything after the declaration in a single outer element.';
    if (/document is empty|no root element|start tag expected/.test(m))
      return 'No element was found. An XML document needs at least one root element, such as <root/>.';
    if (/premature end|no element found|not closed|eof|end of data/.test(m))
      return 'The document ends while an element, comment or CDATA section is still open.';
    if (/redefined|duplicate attribute/.test(m))
      return 'An element carries the same attribute twice. Each attribute name may appear once per tag.';
    if (/specification mandates value|attvalue|attributes construct|quote/.test(m))
      return 'Every attribute needs a value in quotes, such as checked="checked". HTML-style bare attributes are not allowed in XML.';
    if (/namespace prefix|unbound prefix/.test(m))
      return 'A prefix such as xsi: is used without a matching xmlns:xsi="…" declaration on this element or an ancestor.';
    return '';
  }

  // ---------- error display ----------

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

  /** The error line and the one before it, with a caret under the column. */
  function contextFor(text: string, line: number, col: number): string {
    const width = String(line).length;
    const gutter = (n: number | null) => `${n === null ? ' '.repeat(width) : String(n).padStart(width)} | `;
    const rows: string[] = [];
    const show = (n: number) => {
      const [a, b] = lineBounds(text, n);
      return text.slice(a, b).replace(/\r$/, '').replace(/\t/g, ' ');
    };
    const errLine = show(line);
    // Long lines (minified XML) are windowed around the column.
    const from = col > 60 ? col - 50 : 1;
    const clip = (s: string) => {
      let out = s.slice(from - 1, from - 1 + 90);
      if (from > 1) out = `…${out}`;
      if (s.length > from - 1 + 90) out += '…';
      return out;
    };
    if (line > 1) rows.push(gutter(line - 1) + clip(show(line - 1)));
    rows.push(gutter(line) + clip(errLine));
    // Zero-based offset of the column inside the (possibly windowed) line.
    const caretAt = Math.min(col, errLine.length + 1) - from + (from > 1 ? 1 : 0);
    rows.push(gutter(null) + ' '.repeat(Math.max(0, caretAt)) + '^');
    return rows.join('\n');
  }

  function jumpToLine(line: number): void {
    const [start, end] = lineBounds(input.value, line);
    if (start >= input.value.length && line > 1) return; // beyond a large file's preview
    input.focus({ preventScroll: true });
    input.setSelectionRange(start, end);
    const lineHeight = parseFloat(getComputedStyle(input).lineHeight) || 20;
    input.scrollTop = Math.max(0, (line - 1) * lineHeight - input.clientHeight / 2);
  }

  function clearMessages(): void {
    errorEl.textContent = '';
    contextEl.hidden = true;
    contextEl.textContent = '';
    hintEl.hidden = true;
    hintEl.textContent = '';
  }

  function showHint(text: string): void {
    hintEl.textContent = text;
    hintEl.hidden = !text;
  }

  function clearStats(): void {
    statElements.textContent = '–';
    statAttrs.textContent = '–';
    statDepth.textContent = '–';
    statSize.textContent = '–';
  }

  function setStatus(text: string, ok: boolean): void {
    status.textContent = text;
    status.className = ok ? 'badge badge-ok' : 'badge';
    status.hidden = !text;
  }

  function showIssue(issue: XmlIssue, text: string): void {
    setStatus('', false);
    if (issue.line !== null && issue.col !== null) {
      errorEl.textContent = `Not well-formed: line ${issue.line}, column ${issue.col}. ${issue.message}.`;
      contextEl.textContent = contextFor(text, issue.line, issue.col);
      contextEl.hidden = false;
      jumpToLine(issue.line);
    } else {
      errorEl.textContent = `Not well-formed: ${issue.message}.`;
    }
    showHint(hintFor(issue.message));
  }

  // ---------- formatting worker ----------

  type JobReply = { id: number; ok: true; result: XmlResult } | { id: number; ok: false; error: string };
  const WORKER_DOWN = '__worker_down__';
  let worker: Worker | null = null;
  let workerDown = false;
  let jobSeq = 0;
  const pending = new Map<number, (reply: JobReply) => void>();

  function getWorker(): Worker | null {
    if (worker || workerDown) return worker;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      workerDown = true;
      return null;
    }
    worker.onmessage = (e: MessageEvent<JobReply>) => {
      const done = pending.get(e.data.id);
      pending.delete(e.data.id);
      done?.(e.data);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      workerDown = true;
      worker?.terminate();
      worker = null;
      for (const [id, done] of pending) done({ id, ok: false, error: WORKER_DOWN });
      pending.clear();
    };
    return worker;
  }

  async function onMainThread(text: string, opts: XmlOptions): Promise<JobReply> {
    try {
      const { processXml } = await import('./format');
      return { id: 0, ok: true, result: processXml(text, opts) };
    } catch (err) {
      return { id: 0, ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  async function runJob(text: string, opts: XmlOptions): Promise<JobReply> {
    const w = getWorker();
    if (!w) return onMainThread(text, opts);
    const id = ++jobSeq;
    const reply = await new Promise<JobReply>((resolve) => {
      pending.set(id, resolve);
      w.postMessage({ id, text, ...opts });
    });
    if (!reply.ok && reply.error === WORKER_DOWN) return onMainThread(text, opts);
    return reply;
  }

  function setOutput(text: string): void {
    fullOutput = text;
    const shown = previewOf(text);
    output.value = shown;
    outputNote.hidden = shown.length === text.length;
    outputNote.textContent = outputNote.hidden
      ? ''
      : `The result is ${formatBytes(byteSize(text))}, so the box shows only the first ${formatBytes(byteSize(shown))}. Copy and Download include all of it.`;
  }

  // ---------- actions ----------

  const byteSize = (s: string) => new Blob([s]).size;
  /** Let the "Working" badge paint before a long synchronous parse. */
  const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  function setBusy(on: boolean): void {
    busy = on;
    formatBtn.disabled = on;
    minifyBtn.disabled = on;
    validateBtn.disabled = on;
    if (on) setStatus('Working…', false);
  }

  function indentUnit(): string {
    const v = indentSelect.value;
    return v === 'tab' ? '\t' : ' '.repeat(Number(v));
  }

  async function run(mode: XmlMode): Promise<void> {
    if (busy) return;
    const text = sourceText();
    clearMessages();
    if (!text.trim()) {
      setStatus('', false);
      errorEl.textContent = 'Nothing to check yet. Paste XML above, open a file, or load the sample.';
      setOutput('');
      clearStats();
      return;
    }

    setBusy(true);
    await nextFrame();
    const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    let issue: XmlIssue | null;
    try {
      issue = checkXml(clean);
    } catch {
      issue = { message: 'The browser could not parse this document', line: null, col: null };
    }
    if (issue) {
      setBusy(false);
      showIssue(issue, clean);
      if (mode !== 'analyse') setOutput('');
      clearStats();
      return;
    }

    const reply = await runJob(clean, { mode, indent: indentUnit(), stripComments: stripBox.checked });
    setBusy(false);
    if (!reply.ok) {
      setStatus('', false);
      errorEl.textContent = `The document is well-formed, but formatting stopped: ${reply.error}`;
      return;
    }

    const { output: out, stats, declaredEncoding } = reply.result;
    statElements.textContent = stats.elements.toLocaleString();
    statAttrs.textContent = stats.attributes.toLocaleString();
    statDepth.textContent = stats.depth.toLocaleString();

    if (mode === 'analyse') {
      setStatus('Well-formed XML', true);
      statSize.textContent = formatBytes(byteSize(clean));
      const extras: string[] = [];
      if (stats.comments) extras.push(`${stats.comments.toLocaleString()} comment${stats.comments === 1 ? '' : 's'}`);
      if (stats.cdata) extras.push(`${stats.cdata.toLocaleString()} CDATA section${stats.cdata === 1 ? '' : 's'}`);
      showHint(extras.length ? `Also found ${extras.join(' and ')}.` : '');
      return;
    }

    lastMode = mode;
    setOutput(out);
    statSize.textContent = formatBytes(byteSize(out));
    setStatus(mode === 'format' ? 'Formatted' : 'Minified', true);
    if (declaredEncoding && !/^utf-?8$/i.test(declaredEncoding)) {
      showHint(
        `The declaration says encoding="${declaredEncoding}", but Copy and Download produce UTF-8. Change it to encoding="UTF-8" before you save the result.`
      );
    }
  }

  formatBtn.addEventListener('click', () => void run('format'));
  minifyBtn.addEventListener('click', () => void run('minify'));
  validateBtn.addEventListener('click', () => void run('analyse'));

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void run('format');
    }
  });

  // ---------- input, files, sample ----------

  function updateCount(): void {
    if (openedFile) {
      const size = formatBytes(byteSize(openedFile.text));
      inputCount.textContent = `${openedFile.name} (${size}) is open. The box shows the first ${formatBytes(byteSize(input.value))}, read-only; Format, Minify and Validate use the whole file. Clear to type or paste instead.`;
      return;
    }
    const text = input.value;
    const n = text.length;
    inputCount.textContent = n
      ? `${n.toLocaleString()} character${n === 1 ? '' : 's'} · ${formatBytes(byteSize(text))}`
      : '0 characters';
  }

  function forgetFile(): void {
    openedFile = null;
    input.readOnly = false;
  }

  /** Honour a BOM or the declaration's encoding, as an XML parser reading bytes would. */
  function decodeXml(bytes: Uint8Array): string {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, 300));
    const label = /<\?xml[^>]*?encoding\s*=\s*["']([A-Za-z0-9._-]+)["']/.exec(head)?.[1] ?? 'utf-8';
    try {
      return new TextDecoder(label).decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }

  async function loadFile(file: File): Promise<void> {
    clearMessages();
    if (file.size > 50 * 1024 * 1024) {
      errorEl.textContent = `${file.name} is ${formatBytes(file.size)}. Files over 50 MB are too large to edit comfortably in a browser text box.`;
      return;
    }
    let text: string;
    try {
      text = decodeXml(new Uint8Array(await file.arrayBuffer()));
    } catch {
      errorEl.textContent = `Could not read ${file.name}.`;
      return;
    }
    const dot = file.name.lastIndexOf('.');
    downloadBase = dot > 0 ? file.name.slice(0, dot) : file.name || 'document';
    downloadExt = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : 'xml';
    if (text.length > PREVIEW_CHARS) {
      openedFile = { name: file.name, text };
      input.readOnly = true;
      input.value = previewOf(text);
    } else {
      forgetFile();
      input.value = text;
    }
    setOutput('');
    updateCount();
    await run('format');
  }

  $('#xmlf-open', root)!.addEventListener('click', () => fileInput.click());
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

  $('#xmlf-sample', root)!.addEventListener('click', () => {
    forgetFile();
    input.value = SAMPLE;
    downloadBase = 'document';
    downloadExt = 'xml';
    updateCount();
    void run('format');
  });

  $('#xmlf-clear', root)!.addEventListener('click', () => {
    forgetFile();
    input.value = '';
    setOutput('');
    downloadBase = 'document';
    downloadExt = 'xml';
    clearMessages();
    setStatus('', false);
    clearStats();
    updateCount();
    input.focus();
  });

  $('#xmlf-copy', root)!.addEventListener('click', () => {
    if (!fullOutput) {
      showToast('Nothing to copy yet: format or minify first', 'error');
      return;
    }
    void copyText(fullOutput);
  });

  $('#xmlf-download', root)!.addEventListener('click', () => {
    if (!fullOutput) {
      showToast('Nothing to download yet: format or minify first', 'error');
      return;
    }
    const suffix = lastMode === 'minify' ? 'min' : 'formatted';
    downloadText(fullOutput + '\n', `${downloadBase}.${suffix}.${downloadExt}`, 'application/xml');
  });

  // Stale messages go immediately (cheap), so a quick paste-then-Validate
  // never has its fresh result wiped by a late debounced handler. The byte
  // count needs a UTF-8 pass over the text, so that part waits for a pause.
  input.addEventListener('input', () => {
    clearMessages();
    if (!busy) setStatus('', false);
  });
  onInput(input, updateCount, 150);

  updateCount();
}
