import { $ } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { copyText } from '../../lib/clipboard';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import type { ChildrenResult, Entry, ErrorInfo, Kind, Mode, ProcessResult, Request, Response } from './engine';

type RequestBody = Request extends infer R ? (R extends unknown ? Omit<R, 'id'> : never) : never;

/**
 * Above this size, typing no longer re-runs live, and a pasted or opened
 * document is kept in memory instead of the editor: browsers take seconds to
 * lay out megabytes of text in a textarea, which would freeze the page.
 */
const LIVE_LIMIT = 1_000_000;
/** The output box shows at most this many characters; Copy, Download and Tree use the full result. */
const PREVIEW = 65_536;
/** Inputs above this show a "Working" badge while the worker runs. */
const BUSY_LIMIT = 300_000;
const FILE_LIMIT = 100 * 1024 * 1024;
/** Tree children are fetched in pages this size. */
const PAGE = 200;
/** Expand all stops after opening this many nodes. */
const EXPAND_BUDGET = 2_000;

const root = document.querySelector<HTMLElement>('[data-tool="json-formatter"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#json-input', root)!;
  const dropArea = $('#json-drop', root)!;
  const fileInput = $<HTMLInputElement>('#json-file', root)!;
  const openBtn = $<HTMLButtonElement>('#json-open', root)!;
  const output = $<HTMLTextAreaElement>('#json-output', root)!;
  const inputCount = $('#json-input-count', root)!;
  const excerptEl = $('#json-excerpt', root)!;
  const indentSelect = $<HTMLSelectElement>('#json-indent', root)!;
  const sortBox = $<HTMLInputElement>('#json-sort', root)!;
  const error = $('#json-error', root)!;
  const status = $('#json-status', root)!;
  const statKeys = $('#json-stat-keys', root)!;
  const statDepth = $('#json-stat-depth', root)!;
  const statSize = $('#json-stat-size', root)!;
  const formatBtn = $('#json-format', root)!;
  const minifyBtn = $('#json-minify', root)!;
  const validateBtn = $('#json-validate', root)!;
  const clearBtn = $('#json-clear', root)!;
  const downloadBtn = $('#json-download', root)!;
  const viewTextBtn = $<HTMLButtonElement>('#json-view-text', root)!;
  const viewTreeBtn = $<HTMLButtonElement>('#json-view-tree', root)!;
  const treeWrap = $('#json-tree-wrap', root)!;
  const treeEl = $('#json-tree', root)!;
  const expandBtn = $<HTMLButtonElement>('#json-expand', root)!;
  const collapseBtn = $<HTMLButtonElement>('#json-collapse', root)!;
  const copyBtn = $<HTMLButtonElement>('#json-copy', root)!;
  const outputNote = $('#json-output-note', root)!;
  const editRow = $('#json-edit-row', root)!;
  const editFullBtn = $<HTMLButtonElement>('#json-edit-full', root)!;

  let mode: 'format' | 'minify' = 'format';
  /** The complete result; the output box may show only its start. */
  let fullOutput = '';
  /** A large pasted or opened document, held here rather than in the editor. */
  let bigSource: { text: string; label: string; bytes: number } | null = null;
  let baseName = '';
  let latestRun = 0;
  let view: 'text' | 'tree' = 'text';
  /** The worker generation the tree should show, and the one it currently shows. */
  let resultGen = -1;
  let treeGen = -2;
  let rootInfo: { kind: Kind; count: number } | null = null;
  let hasResult = false;

  // ---------------------------------------------------------------- worker

  let worker: Worker | null = null;
  let useWorker = typeof Worker !== 'undefined';
  let nextId = 1;
  const pending = new Map<number, { req: Request; resolve: (r: Response) => void }>();
  let fallback: typeof import('./engine') | null = null;

  async function runLocally(req: Request): Promise<Response> {
    fallback ??= await import('./engine');
    return fallback.handle(req);
  }

  function getWorker(): Worker | null {
    if (!useWorker) return null;
    if (worker) return worker;
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    } catch {
      useWorker = false;
      return null;
    }
    worker.onmessage = (e: MessageEvent<Response>) => {
      const job = pending.get(e.data.id);
      if (!job) return;
      pending.delete(e.data.id);
      job.resolve(e.data);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      // The worker could not start or crashed: finish queued jobs on the main thread.
      useWorker = false;
      worker?.terminate();
      worker = null;
      const jobs = [...pending.values()];
      pending.clear();
      for (const job of jobs) void runLocally(job.req).then(job.resolve);
    };
    return worker;
  }

  function call(body: RequestBody): Promise<Response> {
    const req = { ...body, id: nextId++ } as Request;
    const w = getWorker();
    if (!w) return runLocally(req);
    return new Promise((resolve) => {
      pending.set(req.id, { req, resolve });
      w.postMessage(req);
    });
  }

  // ------------------------------------------------------------ UI helpers

  function byteSize(s: string): number {
    return new Blob([s]).size;
  }

  function updateCount(fileName = ''): void {
    if (bigSource) {
      inputCount.textContent = `${bigSource.label}: ${bigSource.text.length.toLocaleString()} characters, ${formatBytes(bigSource.bytes)}. That is too large to edit smoothly in this box, so it shows the first ${formatBytes(PREVIEW)} read-only while the whole document is processed.`;
      return;
    }
    const text = input.value;
    const src = fileName ? `${fileName}: ` : '';
    inputCount.textContent = text
      ? `${src}${text.length.toLocaleString()} characters, ${formatBytes(byteSize(text))}`
      : '0 characters. Paste or drop a file and it formats straight away.';
  }

  /** The start of a long text, cut at a line break when there is one nearby. */
  function head(text: string): string {
    if (text.length <= PREVIEW) return text;
    const nl = text.lastIndexOf('\n', PREVIEW);
    return text.slice(0, nl > PREVIEW / 2 ? nl : PREVIEW);
  }

  function showOutput(bytes: number): void {
    output.value = head(fullOutput);
    const cut = fullOutput.length > PREVIEW;
    outputNote.hidden = !cut;
    outputNote.textContent = cut
      ? `The box shows the first ${formatBytes(PREVIEW)} of ${formatBytes(bytes)}, because drawing more would stall the page. Copy, Download and the Tree view use the full result.`
      : '';
  }

  function loadBig(text: string, label: string): void {
    bigSource = { text, label, bytes: byteSize(text) };
    input.value = head(text);
    input.readOnly = true;
    editRow.hidden = false;
    updateCount();
  }

  function dropBig(): void {
    bigSource = null;
    input.readOnly = false;
    editRow.hidden = true;
  }

  function sourceText(): string {
    return bigSource ? bigSource.text : input.value;
  }

  function clearStats(): void {
    statKeys.textContent = '–';
    statDepth.textContent = '–';
    statSize.textContent = '–';
  }

  function setStatus(text: string, kind: 'ok' | '' = 'ok'): void {
    status.className = kind ? `badge badge-${kind}` : 'badge';
    status.textContent = text;
    status.hidden = !text;
  }

  function clearResult(): void {
    output.value = '';
    fullOutput = '';
    outputNote.hidden = true;
    hasResult = false;
    rootInfo = null;
    resultGen = -1;
    clearStats();
    if (view === 'tree') renderTree();
  }

  function hideExcerpt(): void {
    excerptEl.hidden = true;
    excerptEl.replaceChildren();
  }

  function showExcerpt(err: ErrorInfo): void {
    const rows: HTMLElement[] = [];
    for (const ln of err.excerpt) {
      const row = document.createElement('div');
      row.className = ln.caret === null ? 'jx-line' : 'jx-line jx-bad';
      const num = document.createElement('span');
      num.className = 'jx-num';
      num.textContent = String(ln.num);
      const code = document.createElement('span');
      code.textContent = ln.text || ' ';
      row.append(num, code);
      rows.push(row);
      if (ln.caret !== null) {
        const caretRow = document.createElement('div');
        caretRow.className = 'jx-line';
        const pad = document.createElement('span');
        pad.className = 'jx-num';
        const caret = document.createElement('span');
        caret.className = 'jx-caret';
        caret.textContent = `${' '.repeat(Math.max(0, ln.caret))}^ column ${err.col}`;
        caretRow.append(pad, caret);
        rows.push(caretRow);
      }
    }
    excerptEl.replaceChildren(...rows);
    excerptEl.hidden = false;
  }

  /** Select the offending line (or just the character, on a long minified line) and scroll to it. */
  function jumpTo(err: ErrorInfo): void {
    const long = err.lineEnd - err.lineStart > 300;
    const start = long ? err.pos : err.lineStart;
    const end = long ? Math.min(err.pos + 1, input.value.length) : err.lineEnd;
    input.focus({ preventScroll: true });
    input.setSelectionRange(start, end);
    const style = getComputedStyle(input);
    const lineHeight = parseFloat(style.lineHeight) || 20;
    const charWidth = (parseFloat(style.fontSize) || 14) * 0.6;
    const perRow = Math.max(20, Math.floor(input.clientWidth / charWidth));
    const rows = err.line - 1 + (long ? Math.floor((err.col - 1) / perRow) : 0);
    input.scrollTop = Math.max(0, rows * lineHeight - input.clientHeight / 2);
  }

  // ------------------------------------------------------------- the run

  async function run(action: Mode, opts: { jump?: boolean; quiet?: boolean } = {}): Promise<void> {
    const text = sourceText();
    const myRun = ++latestRun;
    if (!text.trim()) {
      error.textContent = opts.quiet ? '' : 'Nothing to process yet. Paste JSON above, or open a .json file.';
      setStatus('');
      hideExcerpt();
      clearResult();
      return;
    }
    if (action !== 'validate') mode = action;
    if (text.length > BUSY_LIMIT) setStatus('Working…', '');

    const res = (await call({
      type: 'process',
      text,
      mode: action,
      indent: indentSelect.value === 'tab' ? '\t' : Number(indentSelect.value),
      sort: sortBox.checked,
    })) as ProcessResult;
    if (myRun !== latestRun) return; // a newer run has started

    if (!res.ok) {
      const err = res.error;
      error.textContent = `Invalid JSON at line ${err.line.toLocaleString()}, column ${err.col.toLocaleString()}: ${err.message}`;
      setStatus('');
      showExcerpt(err);
      clearResult();
      if (opts.jump && !bigSource) jumpTo(err);
      return;
    }

    error.textContent = '';
    hideExcerpt();
    statKeys.textContent = res.keys.toLocaleString();
    statDepth.textContent = res.depth.toLocaleString();
    statSize.textContent = formatBytes(res.bytes);
    if (res.sortFailed) showToast('Too deeply nested to sort keys, so the output keeps its original order', 'error');

    if (action === 'validate') {
      setStatus('Valid JSON');
      return;
    }
    fullOutput = res.output ?? '';
    showOutput(res.bytes);
    hasResult = true;
    resultGen = res.gen;
    rootInfo = { kind: res.rootKind, count: res.rootCount };
    setStatus(action === 'format' ? 'Valid JSON, formatted' : 'Valid JSON, minified');
    if (view === 'tree') renderTree();
  }

  // ------------------------------------------------------------- tree view

  const loaders = new WeakMap<HTMLDetailsElement, () => Promise<void>>();

  function pathString(path: (string | number)[]): string {
    let s = '$';
    for (const p of path) {
      if (typeof p === 'number') s += `[${p}]`;
      else if (/^[A-Za-z_$][\w$]*$/.test(p)) s += `.${p}`;
      else s += `[${JSON.stringify(p)}]`;
    }
    return s;
  }

  function keyNodes(key: string | number | null): Node[] {
    if (key === null) return [];
    const k = document.createElement('span');
    k.className = 'jt-key';
    k.textContent = typeof key === 'number' ? String(key) : JSON.stringify(key);
    return [k, document.createTextNode(': ')];
  }

  function plural(n: number, one: string, many: string): string {
    return `${n.toLocaleString()} ${n === 1 ? one : many}`;
  }

  function containerMeta(kind: Kind, count: number): HTMLElement {
    const meta = document.createElement('span');
    meta.className = 'jt-meta';
    meta.textContent =
      kind === 'array'
        ? count === 0
          ? '[ ]'
          : `[ ${plural(count, 'item', 'items')} ]`
        : count === 0
          ? '{ }'
          : `{ ${plural(count, 'key', 'keys')} }`;
    return meta;
  }

  function leaf(key: string | number | null, e: Pick<Entry, 'kind' | 'preview' | 'count'>, path: (string | number)[]): HTMLElement {
    const div = document.createElement('div');
    div.className = 'jt-leaf';
    div.title = pathString(path);
    if (e.kind === 'object' || e.kind === 'array') {
      div.append(...keyNodes(key), containerMeta(e.kind, 0));
      return div;
    }
    const v = document.createElement('span');
    v.className = `jt-${e.kind}`;
    v.textContent = e.preview;
    div.append(...keyNodes(key), v);
    return div;
  }

  function container(key: string | number | null, kind: Kind, count: number, path: (string | number)[]): HTMLElement {
    if (count === 0) return leaf(key, { kind, preview: '', count }, path);
    const det = document.createElement('details');
    const sum = document.createElement('summary');
    sum.title = pathString(path);
    sum.append(...keyNodes(key), containerMeta(kind, count));
    const kids = document.createElement('div');
    kids.className = 'jt-kids';
    det.append(sum, kids);

    let loading: Promise<void> | null = null;
    const load = (): Promise<void> => (loading ??= loadKids(kids, path, 0));
    loaders.set(det, load);
    det.addEventListener('toggle', () => {
      if (det.open) void load();
    });
    return det;
  }

  async function loadKids(kids: HTMLElement, path: (string | number)[], offset: number): Promise<void> {
    const gen = resultGen;
    const res = (await call({ type: 'children', gen, path, offset, limit: PAGE })) as ChildrenResult;
    if (res.gen !== resultGen || !kids.isConnected) return;
    const nodes: HTMLElement[] = res.entries.map((e) => {
      const p = [...path, e.key];
      return e.kind === 'object' || e.kind === 'array' ? container(e.key, e.kind, e.count, p) : leaf(e.key, e, p);
    });
    kids.append(...nodes);
    const shown = offset + res.entries.length;
    if (shown < res.total) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'btn btn-ghost btn-sm jt-more';
      const next = Math.min(PAGE, res.total - shown);
      more.textContent = `Show ${next.toLocaleString()} more (${shown.toLocaleString()} of ${res.total.toLocaleString()} shown)`;
      more.addEventListener('click', () => {
        more.remove();
        void loadKids(kids, path, shown);
      });
      kids.append(more);
    }
  }

  function renderTree(): void {
    treeGen = resultGen;
    if (!hasResult || !rootInfo) {
      const p = document.createElement('p');
      p.className = 'field-hint';
      p.textContent = 'The tree appears here once the input is valid JSON.';
      treeEl.replaceChildren(p);
      return;
    }
    const { kind, count } = rootInfo;
    if (kind !== 'object' && kind !== 'array') {
      // A bare scalar document: show the formatted text itself.
      treeEl.replaceChildren(leaf(null, { kind, preview: head(fullOutput), count: 0 }, []));
      return;
    }
    const top = container(null, kind, count, []);
    treeEl.replaceChildren(top);
    if (top instanceof HTMLDetailsElement) {
      top.open = true;
      // Open small first-level branches too, so a typical API response reads at a glance.
      void loaders.get(top)?.().then(() => {
        const firstLevel = [...top.querySelectorAll<HTMLDetailsElement>(':scope > .jt-kids > details')];
        if (firstLevel.length <= 12) for (const d of firstLevel) d.open = true;
      });
    }
  }

  async function expandAll(): Promise<void> {
    const top = treeEl.querySelector<HTMLDetailsElement>(':scope > details');
    if (!top) return;
    const gen = resultGen;
    let opened = 0;
    const queue: HTMLDetailsElement[] = [top];
    expandBtn.disabled = true;
    while (queue.length && opened < EXPAND_BUDGET) {
      const det = queue.shift()!;
      det.open = true;
      opened++;
      await loaders.get(det)?.();
      if (gen !== resultGen) break;
      queue.push(...det.querySelectorAll<HTMLDetailsElement>(':scope > .jt-kids > details'));
    }
    expandBtn.disabled = false;
    if (queue.length) {
      showToast(`Opened the first ${EXPAND_BUDGET.toLocaleString()} branches; open deeper ones by hand`);
    }
  }

  function setView(next: 'text' | 'tree'): void {
    view = next;
    const tree = next === 'tree';
    viewTextBtn.setAttribute('aria-pressed', String(!tree));
    viewTreeBtn.setAttribute('aria-pressed', String(tree));
    viewTextBtn.classList.toggle('btn-primary', !tree);
    viewTreeBtn.classList.toggle('btn-primary', tree);
    output.hidden = tree;
    treeWrap.hidden = !tree;
    if (tree && treeGen !== resultGen) renderTree();
  }

  // ------------------------------------------------------------- files

  let typingTimer: ReturnType<typeof setTimeout> | undefined;
  let countTimer: ReturnType<typeof setTimeout> | undefined;

  async function openFile(file: File): Promise<void> {
    if (file.size > FILE_LIMIT) {
      error.textContent = `${file.name} is ${formatBytes(file.size)}. Files over ${formatBytes(FILE_LIMIT)} are too large to format in a browser tab.`;
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      error.textContent = `${file.name} could not be read. Try opening it again.`;
      return;
    }
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // byte-order mark: JSON.parse rejects it
    clearTimeout(typingTimer);
    if (text.length > LIVE_LIMIT) loadBig(text, file.name);
    else {
      dropBig();
      input.value = text;
      updateCount(file.name);
    }
    baseName = file.name.replace(/\.(json|geojson|jsonc|txt)$/i, '') || 'data';
    await run(mode, { jump: true });
  }

  // ------------------------------------------------------------- wiring

  formatBtn.addEventListener('click', () => void run('format', { jump: true }));
  minifyBtn.addEventListener('click', () => void run('minify', { jump: true }));
  validateBtn.addEventListener('click', () => void run('validate', { jump: true }));
  viewTextBtn.addEventListener('click', () => setView('text'));
  viewTreeBtn.addEventListener('click', () => setView('tree'));
  expandBtn.addEventListener('click', () => void expandAll());
  collapseBtn.addEventListener('click', () => {
    treeEl.querySelectorAll<HTMLDetailsElement>('.jt-kids details[open]').forEach((d) => (d.open = false));
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void run('format', { jump: true });
    }
  });

  // Paste formats at once; typing re-runs after a pause, for inputs small enough to keep that cheap.
  input.addEventListener('paste', (e) => {
    const text = e.clipboardData?.getData('text/plain');
    if (!text || text.length <= LIVE_LIMIT) return;
    // Megabytes of text in the editor would freeze the page: keep it in memory instead.
    e.preventDefault();
    clearTimeout(typingTimer);
    baseName = '';
    loadBig(text, 'Pasted text');
    void run(mode, { jump: true });
  });

  input.addEventListener('input', (e) => {
    clearTimeout(countTimer);
    countTimer = setTimeout(() => updateCount(), 150);
    clearTimeout(typingTimer);
    baseName = '';
    if ((e as InputEvent).inputType === 'insertFromPaste' || (e as InputEvent).inputType === 'insertFromDrop') {
      void run(mode, { jump: true });
      return;
    }
    setStatus('');
    if (input.value.length <= LIVE_LIMIT) typingTimer = setTimeout(() => void run(mode, { quiet: true }), 500);
  });

  indentSelect.addEventListener('change', () => {
    if (input.value.trim()) void run(mode, { quiet: true });
  });
  sortBox.addEventListener('change', () => {
    if (input.value.trim()) void run(mode, { quiet: true });
  });

  openBtn.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file) void openFile(file);
  });

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
  dropArea.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dropArea.classList.add('json-drag');
  });
  dropArea.addEventListener('dragleave', (e) => {
    if (!dropArea.contains(e.relatedTarget as Node | null)) dropArea.classList.remove('json-drag');
  });
  dropArea.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dropArea.classList.remove('json-drag');
    const file = e.dataTransfer?.files[0];
    if (file) void openFile(file);
  });

  clearBtn.addEventListener('click', () => {
    latestRun++;
    clearTimeout(typingTimer);
    dropBig();
    input.value = '';
    baseName = '';
    error.textContent = '';
    setStatus('');
    hideExcerpt();
    clearResult();
    updateCount();
    input.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (!fullOutput) {
      showToast('Nothing to download yet: format or minify first', 'error');
      return;
    }
    const suffix = mode === 'format' ? 'formatted' : 'minified';
    downloadText(fullOutput, baseName ? `${baseName}.${suffix}.json` : `${suffix}.json`, 'application/json');
  });

  // Copies the full result, which can be longer than the preview in the box.
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  copyBtn.addEventListener('click', () => {
    if (!fullOutput) {
      showToast('Nothing to copy yet: format or minify first', 'error');
      return;
    }
    void copyText(fullOutput).then((ok) => {
      if (!ok) return;
      clearTimeout(copiedTimer);
      copyBtn.textContent = 'Copied';
      copyBtn.dataset.copied = '';
      copiedTimer = setTimeout(() => {
        copyBtn.textContent = 'Copy';
        delete copyBtn.dataset.copied;
      }, 1400);
    });
  });

  editFullBtn.addEventListener('click', () => {
    if (!bigSource) return;
    const text = bigSource.text;
    dropBig();
    input.value = text;
    updateCount();
    input.focus();
  });

  // A value restored by the browser (back/forward cache) gets processed straight away.
  if (input.value.trim()) {
    updateCount();
    void run(mode, { quiet: true });
  }
}
