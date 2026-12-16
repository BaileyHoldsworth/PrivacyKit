import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PDFDocument, PDFObject, PDFRef, PDFDict } from 'pdf-lib';
import { $, $$, onInput, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import {
  openPdf,
  renderThumbnail,
  parsePageRanges,
  loadPdfLib,
  loadZip,
  isPdfFile,
  readBytes,
  withSuffix,
  PdfPasswordError,
} from '../../lib/pdf';

type PdfLib = typeof import('pdf-lib');
type Mode = 'extract' | 'ranges' | 'each' | 'chunk';

interface Part {
  /** 1-based page numbers, in output order. */
  pages: number[];
  name: string;
}

type Plan = { parts: Part[]; zipName: string } | { error: string } | { idle: string };

const root = document.querySelector<HTMLElement>('[data-tool="split-pdf"]');

if (root) {
  // pdf-lib holds the whole parsed file in memory, pdf.js keeps its own copy in
  // the worker, and every part is built in memory too, so cap the input.
  const MAX_FILE_BYTES = 200 * 1024 * 1024;
  const THUMB_WIDTH = 128;
  const SUMMARY_LIMIT = 8;

  const dropzone = $('#sp-dropzone', root)!;
  const statName = $('#sp-stat-name', root)!;
  const statPages = $('#sp-stat-pages', root)!;
  const statSize = $('#sp-stat-size', root)!;
  const errorEl = $('#sp-error', root)!;
  const modeInputs = $$<HTMLInputElement>('input[name="sp-mode"]', root);
  const everyInput = $<HTMLInputElement>('#sp-every', root)!;
  const rangeInput = $<HTMLInputElement>('#sp-ranges', root)!;
  const rangeHint = $('#sp-ranges-hint', root)!;
  const rangeError = $('#sp-ranges-error', root)!;
  const allBtn = $<HTMLButtonElement>('#sp-all', root)!;
  const noneBtn = $<HTMLButtonElement>('#sp-none', root)!;
  const grid = $('#sp-grid', root)!;
  const gridEmpty = grid.querySelector('.sp-grid-empty')!;
  const summaryEl = $('#sp-summary', root)!;
  const runBtn = $<HTMLButtonElement>('#sp-run', root)!;
  const clearBtn = $<HTMLButtonElement>('#sp-clear', root)!;
  const statusEl = $('#sp-status', root)!;
  const resultsList = $<HTMLUListElement>('#sp-results', root)!;

  const IDLE_SUMMARY = summaryEl.textContent!.trim();
  const HINTS: Record<Mode, string> = {
    extract:
      'Pages to extract, in the order they should appear. Click thumbnails or type numbers and ranges: 9- runs to the last page, 10-7 runs backwards.',
    ranges:
      'One PDF per comma-separated group, e.g. 1-3, 4-10, 11-. Clicking a page starts a new file there; clicking the first page of a file joins it back onto the one before.',
    each: 'Leave blank to use every page, or narrow it down, e.g. 2-12. Click a thumbnail to leave that page out.',
    chunk:
      'Leave blank to use every page, or narrow it down, e.g. 2-12. The last file holds whatever is left over.',
  };

  // ---------- State ----------

  /** Bumped whenever the open document changes; stale async work checks it. */
  let gen = 0;
  let fileName = '';
  let fileSize = 0;
  let pageCount = 0;
  let src: PDFDocument | null = null;
  let view: PDFDocumentProxy | null = null;
  let thumbs: HTMLButtonElement[] = [];
  let objectUrls: string[] = [];
  let observer: IntersectionObserver | null = null;
  const wanted = new Set<number>();
  let pumpGen = -1;
  let focusIndex = 0;
  let anchor: number | null = null;
  let busy = false;
  let currentPlan: Plan = { idle: IDLE_SUMMARY };
  let outputs: { name: string; bytes: Uint8Array }[] = [];

  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  class Superseded extends Error {}

  // ---------- Page-list helpers ----------

  const mode = (): Mode => (modeInputs.find((i) => i.checked)?.value as Mode) ?? 'extract';
  const allPages = () => Array.from({ length: pageCount }, (_, i) => i + 1);
  const pad = (n: number) => String(n).padStart(String(pageCount).length, '0');

  /** Split a list into runs of consecutive pages (ascending or descending). */
  function runsOf(pages: number[]): [number, number][] {
    const runs: [number, number][] = [];
    let i = 0;
    while (i < pages.length) {
      const start = pages[i]!;
      let j = i;
      const step = pages[i + 1] === start + 1 ? 1 : pages[i + 1] === start - 1 ? -1 : 0;
      if (step !== 0) while (j + 1 < pages.length && pages[j + 1] === pages[j]! + step) j++;
      runs.push([start, pages[j]!]);
      i = j + 1;
    }
    return runs;
  }

  /** "1-3, 5, 9-12": the syntax parsePageRanges reads back. */
  const toRangeText = (pages: number[]) =>
    runsOf(pages)
      .map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`))
      .join(', ');

  /** "1–3, 5" for display (en dash). */
  const toDisplay = (pages: number[]) =>
    runsOf(pages)
      .map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`))
      .join(', ');

  const isAscending = (pages: number[]) => pages.every((p, i) => i === 0 || p > pages[i - 1]!);
  const isRun = (pages: number[]) => runsOf(pages).length === 1;

  /** Filename fragment: "page-5", "pages-1-3", "pages-1-3_5_9-12". */
  function fileLabel(pages: number[], padded = false): string {
    const f = padded ? pad : String;
    if (pages.length === 1) return `page-${f(pages[0]!)}`;
    const label = runsOf(pages)
      .map(([a, b]) => (a === b ? f(a) : `${f(a)}-${f(b)}`))
      .join('_');
    return label.length <= 40 ? `pages-${label}` : `${pages.length}-pages`;
  }

  /** Comma-separated groups, each parsed on its own (overlaps allowed). */
  function parseGroups(text: string): { groups: number[][] } | { error: string } {
    const groups: number[][] = [];
    for (const part of text.split(',').map((s) => s.trim()).filter(Boolean)) {
      const r = parsePageRanges(part, pageCount);
      if ('error' in r) return r;
      groups.push(r.pages);
    }
    return { groups };
  }

  /** The page list for extract/each/chunk. Blank means every page in each/chunk. */
  function parseList(text: string, m: Mode): { pages: number[] } | { error: string } {
    if (!text.trim()) return { pages: m === 'extract' ? [] : allPages() };
    return parsePageRanges(text, pageCount);
  }

  function uniqueNames(parts: Part[]): void {
    const used = new Map<string, number>();
    for (const part of parts) {
      const n = (used.get(part.name) ?? 0) + 1;
      used.set(part.name, n);
      if (n > 1) part.name = part.name.replace(/\.pdf$/i, `-${n}.pdf`);
    }
  }

  // ---------- Planning ----------

  function everyN(): number | null {
    const raw = everyInput.value.trim();
    if (!/^\d+$/.test(raw)) return null;
    const n = Number(raw);
    return n >= 1 ? n : null;
  }

  function computePlan(): Plan {
    if (!src || pageCount === 0) return { idle: IDLE_SUMMARY };
    const m = mode();
    const text = rangeInput.value;
    const name = (suffix: string) => withSuffix(fileName, suffix);

    if (m === 'ranges') {
      const r = parseGroups(text);
      if ('error' in r) return r;
      if (r.groups.length === 0)
        return { idle: 'Type ranges such as 1-3, 4-10, 11-. Each comma-separated group becomes its own PDF.' };
      const parts = r.groups.map((pages) => ({ pages, name: name(`-${fileLabel(pages)}`) }));
      uniqueNames(parts);
      return { parts, zipName: withSuffix(fileName, '-split', 'zip') };
    }

    const r = parseList(text, m);
    if ('error' in r) return r;
    const pages = r.pages;

    if (m === 'extract') {
      if (pages.length === 0)
        return { idle: 'Select pages to extract: click thumbnails or type ranges such as 1-3, 5, 9-.' };
      return { parts: [{ pages, name: name(`-${fileLabel(pages)}`) }], zipName: '' };
    }

    if (m === 'each') {
      const parts = pages.map((p) => ({ pages: [p], name: name(`-page-${pad(p)}`) }));
      uniqueNames(parts);
      return { parts, zipName: withSuffix(fileName, '-pages', 'zip') };
    }

    const n = everyN();
    if (n === null) return { error: 'Pages per file must be a whole number of 1 or more.' };
    const parts: Part[] = [];
    for (let i = 0; i < pages.length; i += n) {
      const chunk = pages.slice(i, i + n);
      parts.push({ pages: chunk, name: name(`-${fileLabel(chunk, true)}`) });
    }
    uniqueNames(parts);
    return { parts, zipName: withSuffix(fileName, `-every-${n}`, 'zip') };
  }

  function describe(plan: Plan): string {
    if ('idle' in plan) return plan.idle;
    if ('error' in plan) return 'Fix the page list above to see what will be produced.';
    const { parts } = plan;
    if (parts.length === 1) {
      const p = parts[0]!;
      const count = p.pages.length === 1 ? '1 page' : `${p.pages.length} pages`;
      return `1 PDF with ${count} (${toDisplay(p.pages)}), saved as ${p.name}.`;
    }
    const labels = parts.map((p) => toDisplay(p.pages));
    const sep = labels.some((l) => l.includes(',')) ? '; ' : ', ';
    const shown = labels.slice(0, SUMMARY_LIMIT).join(sep);
    const more = labels.length > SUMMARY_LIMIT ? ` … and ${labels.length - SUMMARY_LIMIT} more` : '';
    return `${parts.length} files: pages ${shown}${more}. They download together as ${plan.zipName}.`;
  }

  // ---------- Thumbnail state ----------

  interface PageState {
    on: boolean;
    dim: boolean;
    /** 1-based file number when this page starts a file (ranges/chunk). */
    starts: number | null;
    /** 1-based file number this page belongs to (ranges only, for the label). */
    inFile: number | null;
  }

  function pageStates(plan: Plan): PageState[] | null {
    const m = mode();
    const states: PageState[] = Array.from({ length: pageCount }, () => ({
      on: false,
      dim: m !== 'extract',
      starts: null,
      inFile: null,
    }));
    if ('error' in plan) return null; // keep the last good highlighting
    if (!('parts' in plan)) return states;
    plan.parts.forEach((part, i) => {
      part.pages.forEach((p, k) => {
        const s = states[p - 1]!;
        s.on = true;
        s.dim = false;
        if (s.inFile === null) s.inFile = i + 1;
        if (k === 0 && (m === 'ranges' || m === 'chunk') && s.starts === null) s.starts = i + 1;
      });
    });
    return states;
  }

  function paintThumbs(plan: Plan): void {
    const states = pageStates(plan);
    if (!states) return;
    const m = mode();
    thumbs.forEach((btn, i) => {
      const s = states[i]!;
      const page = i + 1;
      btn.classList.toggle('is-on', s.on);
      btn.classList.toggle('is-dim', s.dim && !s.on);
      const tag = btn.querySelector<HTMLElement>('.sp-thumb-tag')!;
      tag.textContent = s.starts !== null ? `File ${s.starts}` : '';
      if (m === 'ranges') {
        btn.removeAttribute('aria-pressed');
        btn.setAttribute(
          'aria-label',
          s.starts !== null
            ? `Page ${page}, starts file ${s.starts}`
            : s.inFile !== null
              ? `Page ${page}, in file ${s.inFile}`
              : `Page ${page}, not in any file`
        );
      } else {
        btn.setAttribute('aria-pressed', String(s.on));
        btn.setAttribute('aria-label', s.starts !== null ? `Page ${page}, starts file ${s.starts}` : `Page ${page}`);
      }
    });
  }

  // ---------- Refresh ----------

  function refresh(): void {
    const m = mode();
    rangeHint.textContent = HINTS[m];
    noneBtn.hidden = m === 'each' || m === 'chunk';
    currentPlan = computePlan();
    rangeError.textContent = 'error' in currentPlan ? currentPlan.error : '';
    rangeInput.setAttribute('aria-invalid', String('error' in currentPlan));
    summaryEl.textContent = describe(currentPlan);
    paintThumbs(currentPlan);
    updateButtons();
  }

  function updateButtons(): void {
    const loaded = src !== null && pageCount > 0;
    runBtn.disabled = busy || !('parts' in currentPlan);
    // Clear stays live during a split: it doubles as cancel.
    clearBtn.disabled = !loaded && outputs.length === 0 && !errorEl.textContent;
    rangeInput.disabled = busy || !loaded;
    allBtn.disabled = busy || !loaded;
    noneBtn.disabled = busy || !loaded;
    everyInput.disabled = busy;
    for (const input of modeInputs) input.disabled = busy;
    for (const t of thumbs) t.disabled = busy;
  }

  function setText(text: string): void {
    rangeInput.value = text;
    refresh();
  }

  // ---------- Thumbnail clicks ----------

  function toggleInList(page: number, shift: boolean): void {
    const m = mode();
    const parsed = parseList(rangeInput.value, m);
    if ('error' in parsed) return;
    let list = parsed.pages;
    if (shift && anchor !== null && anchor !== page) {
      const [a, b] = anchor < page ? [anchor, page] : [page, anchor];
      const add: number[] = [];
      for (let p = a; p <= b; p++) if (!list.includes(p)) add.push(p);
      list = isAscending(list) ? [...list, ...add].sort((x, y) => x - y) : [...list, ...add];
    } else if (list.includes(page)) {
      list = list.filter((p) => p !== page);
    } else {
      list = isAscending(list) ? [...list, page].sort((x, y) => x - y) : [...list, page];
    }
    anchor = page;
    if (m !== 'extract') {
      if (list.length === 0) {
        showToast('Keep at least one page. A blank field means every page', 'error');
        return;
      }
      const every = list.length === pageCount && isAscending(list);
      setText(every ? '' : toRangeText(list));
      return;
    }
    setText(toRangeText(list));
  }

  /** Ranges mode: clicking cuts a file in two, or joins a file onto the previous one. */
  function cutOrJoin(page: number): void {
    const r = parseGroups(rangeInput.value);
    if ('error' in r) return;
    const groups = r.groups.map((g) => [...g]);
    const gi = groups.findIndex((g) => g.includes(page));
    if (gi === -1) {
      // Not in any file: attach to a file that starts just after it, else one
      // that ends just before it, else make it a file of its own.
      const after = groups.findIndex((g) => g[0] === page + 1 && (g.length === 1 || g[1] === page + 2));
      const before = groups.findIndex(
        (g) => g[g.length - 1] === page - 1 && (g.length === 1 || g[g.length - 2] === page - 2)
      );
      if (after !== -1) groups[after]!.unshift(page);
      else if (before !== -1) groups[before]!.push(page);
      else {
        const at = groups.every((g, i) => i === 0 || g[0]! > groups[i - 1]![0]!)
          ? groups.findIndex((g) => g[0]! > page)
          : -1;
        if (at === -1) groups.push([page]);
        else groups.splice(at, 0, [page]);
      }
    } else {
      const g = groups[gi]!;
      const k = g.indexOf(page);
      if (k > 0) {
        groups.splice(gi, 1, g.slice(0, k), g.slice(k));
      } else {
        const prev = gi > 0 ? groups[gi - 1]! : null;
        if (prev && isRun([...prev, ...g])) {
          groups.splice(gi - 1, 2, [...prev, ...g]);
        } else {
          // Nothing to join onto: leave this page out of its file instead.
          g.shift();
          if (g.length === 0) groups.splice(gi, 1);
        }
      }
    }
    // Every group must stay one range; anything else can't be written as text.
    const pieces = groups.flatMap((g) => runsOf(g).map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)));
    setText(pieces.join(', '));
  }

  function onThumbActivate(page: number, shift: boolean): void {
    if (busy || !src) return;
    focusIndex = page - 1;
    if ('error' in currentPlan) {
      showToast('Fix the Pages field first, then click pages again', 'error');
      return;
    }
    if (mode() === 'ranges') cutOrJoin(page);
    else toggleInList(page, shift);
  }

  // ---------- Grid & keyboard ----------

  function columns(): number {
    if (thumbs.length < 2) return 1;
    const top = thumbs[0]!.offsetTop;
    let cols = 1;
    while (cols < thumbs.length && thumbs[cols]!.offsetTop === top) cols++;
    return cols;
  }

  function focusThumb(index: number): void {
    if (thumbs.length === 0) return;
    const i = Math.max(0, Math.min(thumbs.length - 1, index));
    thumbs[focusIndex]?.setAttribute('tabindex', '-1');
    focusIndex = i;
    const t = thumbs[i]!;
    t.setAttribute('tabindex', '0');
    t.focus();
    t.scrollIntoView({ block: 'nearest' });
  }

  grid.addEventListener('keydown', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLButtonElement>('.sp-thumb');
    if (!target) return;
    const i = thumbs.indexOf(target);
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = i + 1;
    else if (e.key === 'ArrowLeft') next = i - 1;
    else if (e.key === 'ArrowDown') next = i + columns();
    else if (e.key === 'ArrowUp') next = i - columns();
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = thumbs.length - 1;
    if (next === null) return;
    e.preventDefault();
    focusThumb(next);
  });

  grid.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLButtonElement>('.sp-thumb');
    if (!target) return;
    const i = thumbs.indexOf(target);
    if (i === -1) return;
    thumbs[focusIndex]?.setAttribute('tabindex', '-1');
    focusIndex = i;
    target.setAttribute('tabindex', '0');
    onThumbActivate(i + 1, e.shiftKey);
  });

  function buildGrid(doc: PDFDocument): void {
    const frag = document.createDocumentFragment();
    const pages = doc.getPages();
    thumbs = pages.map((page, i) => {
      const n = i + 1;
      let { width, height } = page.getCropBox();
      const angle = ((page.getRotation().angle % 360) + 360) % 360;
      if (angle === 90 || angle === 270) [width, height] = [height, width];
      if (!(width > 0 && height > 0)) [width, height] = [612, 792];

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sp-thumb';
      btn.dataset.page = String(n);
      btn.setAttribute('tabindex', i === 0 ? '0' : '-1');
      btn.setAttribute('aria-label', `Page ${n}`);

      const frame = document.createElement('span');
      frame.className = 'sp-thumb-frame';
      frame.style.aspectRatio = `${width} / ${height}`;

      const caption = document.createElement('span');
      caption.className = 'sp-thumb-caption';
      caption.setAttribute('aria-hidden', 'true');
      const num = document.createElement('span');
      num.className = 'sp-thumb-num';
      num.textContent = String(n);
      const tag = document.createElement('span');
      tag.className = 'sp-thumb-tag';
      caption.append(num, tag);

      btn.append(frame, caption);
      frag.appendChild(btn);
      return btn;
    });
    focusIndex = 0;
    grid.replaceChildren(frag);
  }

  // ---------- Lazy, sequential thumbnail rendering ----------

  function observeThumbs(my: number): void {
    observer?.disconnect();
    if (!view) return;
    observer = new IntersectionObserver(
      (entries) => {
        if (my !== gen) return;
        for (const entry of entries) {
          const page = Number((entry.target as HTMLElement).dataset.page);
          if (entry.isIntersecting) wanted.add(page);
          else wanted.delete(page);
        }
        void pump(my);
      },
      { root: grid, rootMargin: '240px 0px' }
    );
    for (const t of thumbs) observer.observe(t);
  }

  /** Render one wanted thumbnail at a time, lowest page first, so a 300-page file
   * never queues 300 renders at once and the tab stays responsive. */
  async function pump(my: number): Promise<void> {
    if (pumpGen === my) return;
    pumpGen = my;
    try {
      while (my === gen && view && wanted.size > 0) {
        const page = Math.min(...wanted);
        wanted.delete(page);
        const btn = thumbs[page - 1];
        if (!btn || btn.dataset.rendered) continue;
        btn.dataset.rendered = '1';
        observer?.unobserve(btn);
        const frame = btn.querySelector<HTMLElement>('.sp-thumb-frame')!;
        try {
          if (page > view.numPages) throw new Error('missing');
          const canvas = await renderThumbnail(view, page, THUMB_WIDTH);
          const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
          canvas.width = 0;
          canvas.height = 0;
          if (my !== gen) return;
          if (!blob) throw new Error('encode');
          const url = URL.createObjectURL(blob);
          objectUrls.push(url);
          const img = document.createElement('img');
          img.alt = '';
          img.decoding = 'async';
          img.src = url;
          frame.replaceChildren(img);
        } catch {
          if (my !== gen) return;
          btn.classList.add('is-failed');
        }
        await tick();
      }
    } finally {
      if (pumpGen === my) pumpGen = -1;
    }
  }

  // ---------- Loading ----------

  function resetDocument(): void {
    gen++;
    observer?.disconnect();
    observer = null;
    wanted.clear();
    if (view) void view.loadingTask.destroy();
    view = null;
    src = null;
    pageCount = 0;
    fileName = '';
    fileSize = 0;
    thumbs = [];
    for (const url of objectUrls) URL.revokeObjectURL(url);
    objectUrls = [];
    outputs = [];
    anchor = null;
    resultsList.replaceChildren();
    grid.replaceChildren(gridEmpty);
    rangeInput.value = '';
    statName.textContent = '–';
    statPages.textContent = '–';
    statSize.textContent = '–';
    statusEl.textContent = '';
    errorEl.textContent = '';
  }

  function fail(message: string): void {
    errorEl.textContent = message;
    statusEl.textContent = '';
    refresh();
  }

  async function loadFile(file: File): Promise<void> {
    resetDocument();
    const my = gen;
    const label = file.name || 'This file';
    refresh();

    if (file.size === 0) return fail(`“${label}” is empty (0 bytes), so there are no pages to split.`);
    if (file.size > MAX_FILE_BYTES)
      return fail(`${formatBytes(file.size)} is over the ${formatBytes(MAX_FILE_BYTES)} limit for splitting in the browser.`);
    if (!(await isPdfFile(file))) {
      if (my !== gen) return;
      return fail(
        /^image\//.test(file.type)
          ? `“${label}” is an image, not a PDF. To turn images into a PDF, use JPG to PDF.`
          : `“${label}” isn’t a PDF. Choose a file ending in .pdf.`
      );
    }

    statusEl.textContent = `Reading ${label}…`;
    let bytes: Uint8Array;
    try {
      bytes = await readBytes(file);
    } catch {
      if (my !== gen) return;
      return fail(`“${label}” couldn’t be read from disk. Try choosing it again.`);
    }
    if (my !== gen) return;

    let lib: PdfLib;
    try {
      lib = await loadPdfLib();
    } catch {
      if (my !== gen) return;
      return fail('The PDF writer failed to load. Check your connection and reload the page.');
    }
    // pdf.js parses in its worker while pdf-lib parses here (yielding every
    // 1,500 objects), so the two reads overlap.
    const [libRes, viewRes] = await Promise.allSettled([
      // ignoreEncryption lets us see `isEncrypted` instead of catching pdf-lib's
      // EncryptedPDFError, which fails `instanceof` (an ES5-compiled Error subclass).
      lib.PDFDocument.load(bytes, { parseSpeed: lib.ParseSpeeds.Fast, updateMetadata: false, ignoreEncryption: true }),
      openPdf(bytes),
    ]);
    if (my !== gen) {
      if (viewRes.status === 'fulfilled') void viewRes.value.loadingTask.destroy();
      return;
    }

    const passwordLocked = viewRes.status === 'rejected' && viewRes.reason instanceof PdfPasswordError;
    if (libRes.status === 'rejected' || libRes.value.isEncrypted || passwordLocked) {
      if (viewRes.status === 'fulfilled') void viewRes.value.loadingTask.destroy();
      if (passwordLocked) return fail(new PdfPasswordError().message);
      if (libRes.status === 'fulfilled')
        return fail(
          `“${label}” opens without a password but is encrypted with permission restrictions, and encrypted files can’t be rewritten here. If your reader allows printing, “Print to PDF” makes an unencrypted copy you can split.`
        );
      return fail(`“${label}” couldn’t be read as a PDF. It may be damaged, cut short, or not really a PDF.`);
    }

    const doc = libRes.value;
    let count = 0;
    try {
      count = doc.getPageCount();
      doc.getPages();
    } catch {
      count = 0;
    }
    if (count === 0) {
      if (viewRes.status === 'fulfilled') void viewRes.value.loadingTask.destroy();
      return fail(`“${label}” has no readable pages. Its page tree may be damaged.`);
    }

    src = doc;
    pageCount = count;
    fileName = file.name || 'document.pdf';
    fileSize = file.size;
    statName.textContent = fileName;
    statPages.textContent = String(pageCount);
    statSize.textContent = formatBytes(fileSize);

    let note = '';
    if (viewRes.status === 'fulfilled') {
      view = viewRes.value;
      if (view.numPages !== pageCount)
        note = ` Previews cover ${view.numPages} of ${pageCount} pages; the file’s page tree is irregular, but every page can still be split.`;
    } else {
      note = ' Previews couldn’t be drawn for this file, but its pages can still be split.';
    }

    buildGrid(doc);
    if (mode() === 'ranges') rangeInput.value = `1-${pageCount}`;
    statusEl.textContent = `Opened ${fileName}.${note}`;
    refresh();
    observeThumbs(my);
  }

  function handleFiles(files: File[]): void {
    if (busy) {
      showToast('Wait for the current split to finish', 'error');
      return;
    }
    if (files.length === 0) return;
    const pick = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf') ?? files[0]!;
    void loadFile(pick).then(() => {
      if (files.length > 1 && src)
        statusEl.textContent += ` Split works on one PDF at a time, so the other ${files.length - 1} file${files.length === 2 ? ' was' : 's were'} ignored.`;
    });
  }

  // ---------- Writing the parts ----------

  /**
   * Copy pages into a fresh document. One PDFObjectCopier per part means a font
   * or image shared by several pages of that part is copied once; yielding
   * between pages keeps a long extract from freezing the tab.
   */
  async function buildPart(lib: PdfLib, source: PDFDocument, pages: number[], my: number): Promise<Uint8Array> {
    const out = await lib.PDFDocument.create();
    const copier = lib.PDFObjectCopier.for(source.context, out.context);
    const srcPages = source.getPages();
    for (let k = 0; k < pages.length; k++) {
      const node = copier.copy(srcPages[pages[k]! - 1]!.node);
      const ref = out.context.register(node);
      out.addPage(lib.PDFPage.of(node, ref, out));
      if (k % 8 === 7) {
        await tick();
        if (my !== gen) throw new Superseded();
      }
    }
    pruneForeignReferences(lib, out);
    return out.save({ objectsPerTick: 100 });
  }

  /**
   * pdf-lib follows every reference when it copies a page. A link to page 40
   * (or a form widget whose /P points at it) drags page 40's dictionary, content
   * and resources into the part as an invisible orphan. Re-point annotations at
   * pages that ARE in the part, drop links to pages that aren't, then delete
   * every object no longer reachable from the catalog.
   */
  function pruneForeignReferences(lib: PdfLib, out: PDFDocument): void {
    const { PDFName, PDFDict, PDFArray, PDFRef, PDFStream } = lib;
    const ctx = out.context;
    const TYPE = PDFName.of('Type');
    const structural = new Set([PDFName.of('Page'), PDFName.of('Pages'), PDFName.of('Catalog')]);
    const treeRef = new Map<PDFDict, PDFRef>();
    for (const p of out.getPages()) treeRef.set(p.node, p.ref);
    const own = new Set<PDFDict>([out.catalog, out.catalog.Pages()]);
    out.catalog.Pages().traverse((node) => own.add(node));
    const isForeign = (obj: PDFObject | undefined) => {
      if (!(obj instanceof PDFDict) || own.has(obj)) return false;
      const type = obj.get(TYPE);
      return type instanceof PDFName && structural.has(type);
    };

    // pdf-lib memoises a copied page on a throwaway clone, so a link to page 2
    // yields a second, orphan copy of page 2 rather than the one in the tree.
    // Both copies share the same (memoised) content-stream reference, which is
    // how an orphan is matched back to its page in the part.
    const CONTENTS = PDFName.of('Contents');
    const contentKey = (dict: PDFDict) => {
      const c = dict.get(CONTENTS);
      if (c instanceof PDFRef) return c;
      if (c instanceof PDFArray && c.size() > 0 && c.get(0) instanceof PDFRef) return c.get(0) as PDFRef;
      return undefined;
    };
    const byContent = new Map<PDFRef, PDFRef>();
    for (const [node, ref] of treeRef) {
      const key = contentKey(node);
      if (key && !byContent.has(key)) byContent.set(key, ref);
    }
    const pageInPart = (target: PDFObject | undefined): PDFRef | undefined => {
      if (!(target instanceof PDFDict)) return undefined;
      const direct = treeRef.get(target);
      if (direct) return direct;
      if (!isForeign(target)) return undefined;
      const key = contentKey(target);
      return key ? byContent.get(key) : undefined;
    };

    const P = PDFName.of('P');
    const LINK = PDFName.of('Link');
    const GOTO = PDFName.of('GoTo');
    for (const page of out.getPages()) {
      const annots = page.node.Annots();
      if (!annots) continue;
      for (let i = annots.size() - 1; i >= 0; i--) {
        const annot = annots.lookup(i);
        if (!(annot instanceof PDFDict)) continue;
        const parent = annot.get(P);
        if (parent instanceof PDFRef) {
          const target = ctx.lookup(parent);
          const r = pageInPart(target);
          if (r) annot.set(P, r);
          else if (isForeign(target)) annot.delete(P);
        }
        if (annot.get(PDFName.of('Subtype')) !== LINK) continue;
        let dest = annot.lookup(PDFName.of('Dest'));
        if (!dest) {
          const action = annot.lookup(PDFName.of('A'));
          if (action instanceof PDFDict && action.get(PDFName.of('S')) === GOTO) dest = action.lookup(PDFName.of('D'));
        }
        if (!(dest instanceof PDFArray)) continue;
        const first = dest.get(0);
        if (!(first instanceof PDFRef)) continue;
        const r = pageInPart(ctx.lookup(first));
        if (r) dest.set(0, r);
        else annots.remove(i);
      }
    }

    const reachable = new Set<PDFRef>();
    const seen = new Set<PDFObject>();
    const stack: PDFObject[] = [];
    if (ctx.trailerInfo.Root) stack.push(ctx.trailerInfo.Root);
    if (ctx.trailerInfo.Info) stack.push(ctx.trailerInfo.Info);
    while (stack.length > 0) {
      const obj = stack.pop()!;
      if (obj instanceof PDFRef) {
        if (reachable.has(obj)) continue;
        const target = ctx.lookup(obj);
        if (isForeign(target)) continue; // left dangling, which readers treat as null
        reachable.add(obj);
        if (target) stack.push(target);
        continue;
      }
      if (seen.has(obj)) continue;
      seen.add(obj);
      if (obj instanceof PDFDict) {
        if (isForeign(obj)) continue;
        for (const [, value] of obj.entries()) stack.push(value);
      } else if (obj instanceof PDFArray) {
        for (const value of obj.asArray()) stack.push(value);
      } else if (obj instanceof PDFStream) {
        stack.push(obj.dict);
      }
    }
    for (const [ref] of ctx.enumerateIndirectObjects()) if (!reachable.has(ref)) ctx.delete(ref);
  }

  function showResults(): void {
    resultsList.replaceChildren(
      ...outputs.map((o) => {
        const li = document.createElement('li');
        const meta = document.createElement('div');
        meta.className = 'sp-result-meta';
        const name = document.createElement('strong');
        name.textContent = o.name;
        const size = document.createElement('span');
        size.className = 'field-hint';
        size.textContent = formatBytes(o.bytes.length);
        meta.append(name, size);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-ghost btn-sm';
        btn.textContent = 'Download';
        btn.setAttribute('aria-label', `Download ${o.name}`);
        btn.addEventListener('click', () => downloadBlob(new Blob([o.bytes as BlobPart], { type: 'application/pdf' }), o.name));
        li.append(meta, btn);
        return li;
      })
    );
  }

  async function runSplit(): Promise<void> {
    const plan = computePlan();
    if (!('parts' in plan) || !src || busy) return;
    const my = gen;
    busy = true;
    errorEl.textContent = '';
    outputs = [];
    resultsList.replaceChildren();
    updateButtons();
    try {
      const lib = await loadPdfLib();
      const total = plan.parts.length;
      for (let i = 0; i < total; i++) {
        const part = plan.parts[i]!;
        statusEl.textContent = total === 1 ? `Writing ${part.name}…` : `Writing file ${i + 1} of ${total}…`;
        const bytes = await buildPart(lib, src, part.pages, my);
        if (my !== gen) return;
        outputs.push({ name: part.name, bytes });
        await tick();
      }

      const sum = outputs.reduce((n, o) => n + o.bytes.length, 0);
      if (outputs.length === 1) {
        const only = outputs[0]!;
        downloadBlob(new Blob([only.bytes as BlobPart], { type: 'application/pdf' }), only.name);
        statusEl.textContent = `Saved ${only.name} (${formatBytes(sum)}, from a ${formatBytes(fileSize)} original).`;
      } else {
        statusEl.textContent = `Zipping ${outputs.length} files…`;
        await tick();
        const { zipSync } = await loadZip();
        // PDF streams are already deflated, so store them rather than recompress.
        const zipped = zipSync(Object.fromEntries(outputs.map((o) => [o.name, o.bytes])), { level: 0 });
        if (my !== gen) return;
        downloadBlob(new Blob([zipped as BlobPart], { type: 'application/zip' }), plan.zipName);
        const growth =
          sum > fileSize * 1.05
            ? ' Together the parts are larger than the original because each one carries its own copy of the fonts and images its pages share.'
            : '';
        statusEl.textContent = `Saved ${plan.zipName}: ${outputs.length} PDFs totalling ${formatBytes(sum)}, from a ${formatBytes(fileSize)} original.${growth}`;
      }
      showResults();
    } catch (err) {
      if (err instanceof Superseded || my !== gen) return;
      statusEl.textContent = '';
      errorEl.textContent =
        'Writing the split failed part-way. The PDF may use a structure pdf-lib can’t copy; try a smaller range to find the page that fails.';
    } finally {
      if (my === gen) {
        busy = false;
        updateButtons();
      }
    }
  }

  // ---------- Wiring ----------

  wireDropzone(dropzone, handleFiles, '.pdf,application/pdf');

  // Parsing a range list is trivial, so the thumbnails follow every keystroke.
  onInput(rangeInput, () => {
    anchor = null;
    refresh();
  });

  for (const input of modeInputs)
    input.addEventListener('change', () => {
      if (mode() === 'ranges' && src && !rangeInput.value.trim()) rangeInput.value = `1-${pageCount}`;
      refresh();
    });

  everyInput.addEventListener('focus', () => {
    const chunk = modeInputs.find((i) => i.value === 'chunk');
    if (chunk && !chunk.checked) {
      chunk.checked = true;
      refresh();
    }
  });
  onInput(everyInput, refresh);

  allBtn.addEventListener('click', () => {
    anchor = null;
    const m = mode();
    setText(m === 'each' || m === 'chunk' ? '' : `1-${pageCount}`);
  });

  noneBtn.addEventListener('click', () => {
    anchor = null;
    setText('');
  });

  runBtn.addEventListener('click', () => void runSplit());

  clearBtn.addEventListener('click', () => {
    busy = false;
    resetDocument();
    refresh();
    dropzone.focus();
  });

  refresh();
}
