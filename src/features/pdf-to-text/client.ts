import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { $, $$, onInput, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadText } from '../../lib/download';
import { isPdfFile, openPdf, parsePageRanges, PdfPasswordError, readBytes, tick, withSuffix } from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="pdf-to-text"]');

// ---------------------------------------------------------------------------
// Layout reconstruction. pdf.js gives text as positioned runs ("items") in
// content-stream order, which is often not reading order. Runs are grouped
// into lines by baseline, lines into fragments at wide gaps, and fragments
// into blocks by a recursive XY cut that recognises column gutters.
// ---------------------------------------------------------------------------

interface Run {
  x0: number;
  x1: number;
  base: number;
  size: number;
  str: string;
  rtl: boolean;
}

/** A piece of one line: runs with no wide gap between them. */
interface Frag {
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  base: number;
  size: number;
  text: string;
}

/** A finished line of text, with the geometry paragraph detection needs. */
interface Line {
  text: string;
  x0: number;
  x1: number;
  base: number;
  size: number;
  tabular: boolean;
}

interface PageText {
  /** Paragraph blocks, each a list of lines. */
  blocks: Line[][];
  /** Non-whitespace characters found on the page. */
  chars: number;
}

const median = (values: number[]): number => {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};

/** Join runs left to right (right to left for RTL), adding spaces at visible gaps. */
function joinRuns(runs: Run[]): string {
  const rtl = runs.filter((r) => r.rtl).length > runs.length / 2;
  const sorted = [...runs].sort((a, b) => (rtl ? b.x1 - a.x1 : a.x0 - b.x0));
  let out = '';
  let prev: Run | null = null;
  for (const r of sorted) {
    if (prev) {
      // Some generators fake bold by printing the same text twice, nudged.
      if (r.str === prev.str && Math.abs(r.x0 - prev.x0) < prev.size * 0.3) continue;
      const gap = rtl ? prev.x0 - r.x1 : r.x0 - prev.x1;
      if (gap > Math.min(prev.size, r.size) * 0.15 && !/\s$/.test(out) && !/^\s/.test(r.str)) out += ' ';
    }
    out += r.str;
    prev = r;
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Group runs into rows that share a baseline. */
function rowsOf<T extends { base: number; size: number }>(items: T[]): T[][] {
  const sorted = [...items].sort((a, b) => a.base - b.base);
  const rows: T[][] = [];
  let row: T[] = [];
  let base = 0;
  let size = 0;
  for (const it of sorted) {
    if (row.length && Math.abs(it.base - base) <= 0.5 * Math.max(size, it.size)) {
      row.push(it);
      size = Math.max(size, it.size);
    } else {
      if (row.length) rows.push(row);
      row = [it];
      base = it.base;
      size = it.size;
    }
  }
  if (row.length) rows.push(row);
  return rows;
}

/** Split each baseline row at gaps wider than 0.75 em into fragments. */
function fragmentsOf(runs: Run[]): Frag[] {
  const frags: Frag[] = [];
  for (const row of rowsOf(runs)) {
    const sorted = [...row].sort((a, b) => a.x0 - b.x0);
    let group: Run[] = [];
    let reach = -Infinity;
    const flush = () => {
      if (!group.length) return;
      const text = joinRuns(group);
      if (text) {
        const size = median(group.map((r) => r.size));
        const base = median(group.map((r) => r.base));
        frags.push({
          x0: Math.min(...group.map((r) => r.x0)),
          x1: Math.max(...group.map((r) => r.x1)),
          top: base - size * 0.8,
          bottom: base + size * 0.25,
          base,
          size,
          text,
        });
      }
      group = [];
    };
    for (const r of sorted) {
      if (group.length && r.x0 - reach > 0.75 * Math.max(r.size, group[group.length - 1]!.size)) flush();
      group.push(r);
      reach = group.length === 1 ? r.x1 : Math.max(reach, r.x1);
    }
    flush();
  }
  return frags;
}

/**
 * A vertical gutter running the full height of `frags`, with prose-like text
 * on both sides (several lines averaging 12+ characters). Tables and
 * label/value forms fail the prose test, so they are read row by row instead.
 */
function findGutter(frags: Frag[]): { left: Frag[]; right: Frag[] } | null {
  if (frags.length < 4) return null;
  const size = median(frags.map((f) => f.size));
  const sorted = [...frags].sort((a, b) => a.x0 - b.x0);
  let reach = sorted[0]!.x1;
  let best: { at: number; width: number } | null = null;
  for (let i = 1; i < sorted.length; i++) {
    const f = sorted[i]!;
    const width = f.x0 - reach;
    if (width >= 0.7 * size) {
      const left = sorted.slice(0, i);
      const right = sorted.slice(i);
      const prose = (side: Frag[]) =>
        side.length >= 2 && side.reduce((n, s) => n + s.text.length, 0) / side.length >= 12;
      if (prose(left) && prose(right) && (!best || width > best.width)) best = { at: i, width };
    }
    reach = Math.max(reach, f.x1);
  }
  if (!best) return null;
  return { left: sorted.slice(0, best.at), right: sorted.slice(best.at) };
}

/** Rows of fragments, top to bottom. */
const fragRows = (frags: Frag[]) => rowsOf(frags);

/** Split rows wherever the gap to the next row is clearly bigger than normal line spacing. */
function bands(rows: Frag[][]): Frag[][][] {
  if (rows.length < 2) return [rows];
  const bases = rows.map((r) => median(r.map((f) => f.base)));
  const sizes = rows.map((r) => median(r.map((f) => f.size)));
  const pitches = bases.slice(1).map((b, i) => b - bases[i]!);
  const pitch = median(pitches);
  const out: Frag[][][] = [[rows[0]!]];
  for (let i = 1; i < rows.length; i++) {
    const p = pitches[i - 1]!;
    const big = p > pitch * 1.45 && p - pitch > 0.4 * Math.min(sizes[i]!, sizes[i - 1]!);
    if (big) out.push([rows[i]!]);
    else out[out.length - 1]!.push(rows[i]!);
  }
  return out;
}

/** Recursive XY cut: returns leaf regions (lists of fragments) in reading order. */
function cut(frags: Frag[], depth = 0): Frag[][] {
  if (frags.length === 0) return [];
  if (depth > 40) return [frags];
  const gutter = findGutter(frags);
  if (gutter) return [...cut(gutter.left, depth + 1), ...cut(gutter.right, depth + 1)];
  const rows = fragRows(frags);
  // When one column runs longer than the other, a paragraph gap in the longer
  // one spans the page width and looks like a section break. Glue such a band
  // back onto its neighbour whenever the two together still split into columns.
  const parts: Frag[][] = [];
  for (const band of bands(rows).map((b) => b.flat())) {
    const last = parts[parts.length - 1];
    if (last && (findGutter(last) || findGutter(band)) && findGutter([...last, ...band])) last.push(...band);
    else parts.push(band);
  }
  if (parts.length > 1) return parts.flatMap((band) => cut(band, depth + 1));
  // A heading or footer spanning both columns with ordinary spacing: find the
  // first row below which (or last row above which) the text splits into columns.
  if (rows.length > 2) {
    for (let k = 1; k < rows.length - 1; k++) {
      const below = rows.slice(k).flat();
      if (findGutter(below)) return [...cut(rows.slice(0, k).flat(), depth + 1), ...cut(below, depth + 1)];
    }
    for (let k = rows.length - 1; k > 1; k--) {
      const above = rows.slice(0, k).flat();
      if (findGutter(above)) return [...cut(above, depth + 1), ...cut(rows.slice(k).flat(), depth + 1)];
    }
  }
  return [frags];
}

/** Turn a leaf region into lines, then split the lines into paragraphs. */
function paragraphs(region: Frag[]): Line[][] {
  const lines: Line[] = fragRows(region).map((row) => {
    const sorted = [...row].sort((a, b) => a.x0 - b.x0);
    let text = '';
    let tabular = false;
    sorted.forEach((f, i) => {
      if (i > 0) {
        const gap = f.x0 - sorted[i - 1]!.x1;
        const wide = gap > 1.5 * Math.max(f.size, sorted[i - 1]!.size);
        tabular ||= wide;
        text += wide ? '\t' : ' ';
      }
      text += f.text;
    });
    return {
      text,
      x0: sorted[0]!.x0,
      x1: Math.max(...sorted.map((f) => f.x1)),
      base: median(row.map((f) => f.base)),
      size: median(row.map((f) => f.size)),
      tabular,
    };
  });
  if (lines.length <= 1) return lines.length ? [lines] : [];
  const left = median(lines.map((l) => l.x0));
  const right = Math.max(...lines.map((l) => l.x1));
  const pitch = median(lines.slice(1).map((l, i) => l.base - lines[i]!.base));
  const out: Line[][] = [[lines[0]!]];
  for (let i = 1; i < lines.length; i++) {
    const prev = lines[i - 1]!;
    const cur = lines[i]!;
    const gap = cur.base - prev.base;
    const em = Math.max(cur.size, prev.size);
    const startsItem = /^([•●▪◦‣∙·*–-]|\(?\d{1,3}[.)]|\(?[a-z][.)])\s/.test(cur.text);
    const indented = cur.x0 - left > em && prev.x0 - left <= em * 0.5;
    const shortEnd = prev.x1 < right - 4 * em && /[.!?:;]["'”’)]?$/.test(prev.text);
    const loose = gap > pitch * 1.35 && gap - pitch > 0.3 * em;
    const sizeJump = Math.abs(cur.size - prev.size) > 1.5;
    if (loose || startsItem || indented || shortEnd || sizeJump) out.push([cur]);
    else out[out.length - 1]!.push(cur);
  }
  return out;
}

/** Rebuild one page's text from pdf.js text items. */
function layoutPage(items: TextItem[], viewportTransform: number[]): PageText {
  // Bucket runs by writing direction (after the page's own /Rotate is applied),
  // so sideways labels don't get spliced into the body text.
  const buckets = new Map<number, Run[]>();
  const skewed: string[] = [];
  let chars = 0;
  const [va, vb, vc, vd, ve, vf] = viewportTransform as [number, number, number, number, number, number];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    chars += it.str.replace(/\s+/g, '').length;
    const [a, b, c, d, e, f] = it.transform as [number, number, number, number, number, number];
    // Util.transform(viewport, item): device space, y pointing down.
    const ta = va * a + vc * b;
    const tb = vb * a + vd * b;
    const tc = va * c + vc * d;
    const td = vb * c + vd * d;
    const tx = va * e + vc * f + ve;
    const ty = vb * e + vd * f + vf;
    const size = Math.hypot(tc, td) || Math.hypot(ta, tb) || 1;
    const deg = (Math.atan2(tb, ta) * 180) / Math.PI;
    const k = ((Math.round(deg / 90) % 4) + 4) % 4;
    const off = Math.abs(((deg - k * 90 + 540) % 360) - 180);
    if (off > 10) {
      skewed.push(it.str.trim());
      continue;
    }
    // Rotate into a frame where this bucket's text runs left to right.
    const th = (k * Math.PI) / 2;
    const cos = Math.round(Math.cos(th));
    const sin = Math.round(Math.sin(th));
    const x = tx * cos + ty * sin;
    const y = -tx * sin + ty * cos;
    const width = Math.abs(it.width) || it.str.length * size * 0.5;
    const run: Run = { x0: x, x1: x + width, base: y, size, str: it.str, rtl: it.dir === 'rtl' };
    const list = buckets.get(k) ?? [];
    list.push(run);
    buckets.set(k, list);
  }
  // The direction carrying the most text is the page's body; others follow it.
  const order = [...buckets.entries()].sort(
    (p, q) => q[1].reduce((n, r) => n + r.str.length, 0) - p[1].reduce((n, r) => n + r.str.length, 0)
  );
  const blocks: Line[][] = [];
  for (const [, runs] of order) {
    for (const region of cut(fragmentsOf(runs))) blocks.push(...paragraphs(region));
  }
  if (skewed.length) {
    blocks.push(skewed.map((text) => ({ text, x0: 0, x1: 0, base: 0, size: 0, tabular: false })));
  }
  return { blocks, chars };
}

/** Text of one page in the chosen style. */
function formatPage(page: PageText, mode: 'para' | 'lines'): string {
  return page.blocks
    .map((block) => {
      if (mode === 'lines') return block.map((l) => l.text).join('\n');
      let out = '';
      block.forEach((line, i) => {
        if (i === 0) {
          out = line.text;
          return;
        }
        const prev = block[i - 1]!;
        if (line.tabular || prev.tabular) out += `\n${line.text}`;
        else if (/[A-Za-zÀ-ÿ]-$/.test(out) && /^[a-zà-ÿ]/.test(line.text)) out = out.slice(0, -1) + line.text;
        // "In-" + "App": a compound split at its hyphen keeps the hyphen, minus the space.
        else if (/[A-Za-zÀ-ÿ0-9]-$/.test(out) && /^[A-ZÀ-Þ0-9]/.test(line.text)) out += line.text;
        else out += ` ${line.text}`;
      });
      return out;
    })
    .join('\n\n');
}

// ---------------------------------------------------------------------------
// UI
// ---------------------------------------------------------------------------

if (root) {
  const MAX_BYTES = 300 * 1024 * 1024;
  const dropzone = $('#ptt-dropzone', root)!;
  const dropTitle = $('#ptt-drop-title', root)!;
  const errorEl = $('#ptt-error', root)!;
  const pwForm = $<HTMLFormElement>('#ptt-password-form', root)!;
  const pwInput = $<HTMLInputElement>('#ptt-password', root)!;
  const rangeInput = $<HTMLInputElement>('#ptt-range', root)!;
  const rangeError = $('#ptt-range-error', root)!;
  const layoutSelect = $<HTMLSelectElement>('#ptt-layout', root)!;
  const viewInputs = $$<HTMLInputElement>('input[name="ptt-view"]', root);
  const pager = $('#ptt-pager', root)!;
  const prevBtn = $<HTMLButtonElement>('#ptt-prev', root)!;
  const nextBtn = $<HTMLButtonElement>('#ptt-next', root)!;
  const pageSelect = $<HTMLSelectElement>('#ptt-page', root)!;
  const marksInput = $<HTMLInputElement>('#ptt-marks', root)!;
  const statPages = $('#ptt-stat-pages', root)!;
  const statWords = $('#ptt-stat-words', root)!;
  const statChars = $('#ptt-stat-chars', root)!;
  const statEmpty = $('#ptt-stat-empty', root)!;
  const notice = $('#ptt-notice', root)!;
  const noticeText = $('#ptt-notice-text', root)!;
  const copyBtn = $<HTMLButtonElement>('#ptt-copy', root)!;
  const downloadBtn = $<HTMLButtonElement>('#ptt-download', root)!;
  const output = $<HTMLTextAreaElement>('#ptt-output', root)!;
  const outputLabel = $('#ptt-output-label', root)!;
  const clearBtn = $<HTMLButtonElement>('#ptt-clear', root)!;
  const statusEl = $('#ptt-status', root)!;
  const IDLE_STATUS = statusEl.textContent ?? '';

  let gen = 0;
  let doc: PDFDocumentProxy | null = null;
  let pendingBytes: Uint8Array | null = null;
  let fileName = '';
  let fileSize = 0;
  let selected: number[] = [];
  const cache = new Map<number, PageText>();
  let reading = false;

  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const view = (): 'all' | 'page' => (viewInputs.find((i) => i.checked)?.value === 'page' ? 'page' : 'all');
  const mode = (): 'para' | 'lines' => (layoutSelect.value === 'lines' ? 'lines' : 'para');

  /** "2, 5–7, 12" for messages. */
  function listPages(pages: number[]): string {
    const sorted = [...pages].sort((a, b) => a - b);
    const parts: string[] = [];
    for (let i = 0; i < sorted.length; ) {
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
      parts.push(i === j ? `${sorted[i]}` : `${sorted[i]}–${sorted[j]}`);
      i = j + 1;
    }
    return parts.join(', ');
  }

  function pageBody(n: number): string | null {
    const page = cache.get(n);
    if (!page) return null;
    return page.chars === 0 ? '' : formatPage(page, mode());
  }

  function render(): void {
    const ready = selected.filter((n) => cache.has(n));
    const empty = ready.filter((n) => cache.get(n)!.chars === 0);
    let text = '';
    if (view() === 'page') {
      const n = Number(pageSelect.value) || selected[0];
      text = (n ? pageBody(n) : null) ?? '';
      outputLabel.textContent = n ? `Text of page ${n}` : 'Extracted text';
      prevBtn.disabled = !n || selected.indexOf(n) <= 0;
      nextBtn.disabled = !n || selected.indexOf(n) >= selected.length - 1;
    } else {
      outputLabel.textContent = 'Extracted text';
      const marks = marksInput.checked && ready.length > 1;
      const parts: string[] = [];
      for (const n of ready) {
        const body = pageBody(n)!;
        if (marks) parts.push(body ? `[Page ${n}]\n\n${body}` : `[Page ${n}: no text layer]`);
        else if (body) parts.push(body);
      }
      text = parts.join('\n\n\n');
    }
    if (output.value !== text) output.value = text;
    output.placeholder =
      doc && view() === 'page' && pageBody(Number(pageSelect.value)) === ''
        ? `Page ${pageSelect.value} has no text layer. It is probably a scanned image; Image to Text (OCR) can read it.`
        : 'The text of your PDF appears here, in reading order, with columns read one after the other.';

    // Count the pages' own text, not the [Page n] markers.
    const counted = view() === 'page' ? text : ready.map((n) => pageBody(n)!).join('\n\n');
    const words = counted.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
    statPages.textContent = doc ? `${ready.length} of ${selected.length}` : '–';
    statWords.textContent = doc ? words.toLocaleString() : '–';
    statChars.textContent = doc ? counted.length.toLocaleString() : '–';
    statEmpty.textContent = doc ? String(empty.length) : '–';
    notice.hidden = empty.length === 0;
    noticeText.textContent = !empty.length
      ? ''
      : empty.length === ready.length && ready.length > 1
        ? `None of the ${ready.length} pages you selected has a text layer, so this looks like a scanned document.`
        : empty.length === 1
          ? `Page ${empty[0]} has no text layer, which usually means it is a scanned image.`
          : `Pages ${listPages(empty)} have no text layer, which usually means they are scanned images.`;
    copyBtn.disabled = text.length === 0;
    downloadBtn.disabled = text.length === 0;
  }

  function refreshButtons(): void {
    const loaded = doc !== null;
    clearBtn.disabled = !loaded && !errorEl.textContent && pwForm.hidden === true;
    rangeInput.disabled = !loaded;
    dropzone.classList.toggle('is-compact', loaded);
    dropTitle.textContent = loaded ? 'Open a different PDF: drop it here or click' : 'Drop a PDF here or click to browse';
  }

  function fillPageSelect(): void {
    const current = Number(pageSelect.value);
    pageSelect.replaceChildren(
      ...selected.map((n) => {
        const o = document.createElement('option');
        o.value = String(n);
        o.textContent = `Page ${n}`;
        return o;
      })
    );
    if (selected.includes(current)) pageSelect.value = String(current);
  }

  /** Re-read the page list; extract any pages not yet cached. */
  function applyRange(): void {
    if (!doc) return;
    const raw = rangeInput.value.trim();
    let pages: number[];
    if (!raw) pages = Array.from({ length: doc.numPages }, (_, i) => i + 1);
    else {
      const r = parsePageRanges(raw, doc.numPages);
      if ('error' in r) {
        rangeError.textContent = r.error;
        rangeInput.setAttribute('aria-invalid', 'true');
        return;
      }
      pages = r.pages;
    }
    rangeError.textContent = '';
    rangeInput.removeAttribute('aria-invalid');
    selected = pages;
    fillPageSelect();
    render();
    void extract();
  }

  async function extract(): Promise<void> {
    const my = gen;
    if (reading || !doc) return;
    reading = true;
    try {
      let todo = selected.filter((n) => !cache.has(n));
      let done = 0;
      let lastPaint = performance.now();
      while (todo.length && my === gen && doc) {
        const n = todo[0]!;
        statusEl.textContent = `Reading page ${n} (${done + 1} of ${todo.length + done})…`;
        try {
          const page = await doc.getPage(n);
          const content = await page.getTextContent();
          const vp = page.getViewport({ scale: 1 });
          if (my !== gen) return;
          const items = content.items.filter((it): it is TextItem => 'str' in it);
          cache.set(n, layoutPage(items, vp.transform));
          page.cleanup();
        } catch {
          if (my !== gen) return;
          cache.set(n, { blocks: [], chars: 0 });
        }
        done++;
        if (performance.now() - lastPaint > 400) {
          render();
          lastPaint = performance.now();
        }
        await tick();
        // The range may have changed while this page was being read.
        todo = selected.filter((x) => !cache.has(x));
      }
      if (my !== gen) return;
      render();
      const empty = selected.filter((n) => cache.get(n)?.chars === 0).length;
      statusEl.textContent =
        `Read ${plural(selected.length, 'page')} of ${fileName} (${formatBytes(fileSize)}).` +
        (empty === selected.length
          ? ' None of them has a text layer.'
          : empty
            ? ` ${plural(empty, 'page')} had no text layer.`
            : '');
    } finally {
      if (my === gen) reading = false;
    }
  }

  function reset(): void {
    gen++;
    reading = false;
    if (doc) void doc.loadingTask.destroy();
    doc = null;
    pendingBytes = null;
    cache.clear();
    selected = [];
    fileName = '';
    fileSize = 0;
    output.value = '';
    errorEl.textContent = '';
    rangeError.textContent = '';
    pwForm.hidden = true;
    pwInput.value = '';
    pageSelect.replaceChildren();
    statusEl.textContent = IDLE_STATUS;
    render();
    refreshButtons();
  }

  async function openBytes(bytes: Uint8Array, password?: string): Promise<void> {
    const my = gen;
    try {
      const opened = await openPdf(bytes, password !== undefined ? { password } : {});
      if (my !== gen) {
        void opened.loadingTask.destroy();
        return;
      }
      doc = opened;
    } catch (err) {
      if (my !== gen) return;
      if (err instanceof PdfPasswordError) {
        pendingBytes = bytes;
        pwForm.hidden = false;
        errorEl.textContent = err.incorrect ? err.message : '';
        statusEl.textContent = 'Type the password to open this PDF.';
        refreshButtons();
        pwInput.focus();
        if (err.incorrect) pwInput.select();
        return;
      }
      errorEl.textContent = err instanceof Error ? err.message : 'The PDF could not be opened.';
      statusEl.textContent = 'Nothing was read.';
      refreshButtons();
      return;
    }
    pendingBytes = null;
    pwForm.hidden = true;
    pwInput.value = '';
    errorEl.textContent = '';
    refreshButtons();
    applyRange();
  }

  async function loadFile(file: File): Promise<void> {
    reset();
    const my = gen;
    const label = file.name || 'This file';
    if (file.size === 0) {
      errorEl.textContent = `“${label}” is empty (0 bytes), so there is no text to extract.`;
      return refreshButtons();
    }
    if (file.size > MAX_BYTES) {
      errorEl.textContent = `“${label}” is ${formatBytes(file.size)}, over the ${formatBytes(MAX_BYTES)} limit for reading in the browser.`;
      return refreshButtons();
    }
    if (!(await isPdfFile(file).catch(() => false))) {
      if (my !== gen) return;
      errorEl.textContent = /^image\//.test(file.type)
        ? `“${label}” is an image, not a PDF. Image to Text (OCR) reads text from pictures.`
        : `“${label}” isn’t a PDF. Choose a file ending in .pdf.`;
      return refreshButtons();
    }
    fileName = file.name || 'document.pdf';
    fileSize = file.size;
    statusEl.textContent = `Opening ${fileName}…`;
    let bytes: Uint8Array;
    try {
      bytes = await readBytes(file);
    } catch {
      if (my !== gen) return;
      errorEl.textContent = `“${label}” couldn’t be read from disk. Try choosing it again.`;
      return refreshButtons();
    }
    if (my !== gen) return;
    await openBytes(bytes);
  }

  // ---------- Wiring ----------

  wireDropzone(
    dropzone,
    (files) => {
      const pick = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf') ?? files[0];
      if (pick) void loadFile(pick);
    },
    'application/pdf,.pdf'
  );

  pwForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!pendingBytes) return;
    statusEl.textContent = 'Checking the password…';
    void openBytes(pendingBytes, pwInput.value);
  });

  onInput(rangeInput, applyRange, 250);
  layoutSelect.addEventListener('change', render);
  marksInput.addEventListener('change', render);
  for (const input of viewInputs)
    input.addEventListener('change', () => {
      pager.hidden = view() !== 'page';
      marksInput.closest('label')!.hidden = view() === 'page';
      if (view() === 'page' && !pageSelect.value && selected.length) pageSelect.value = String(selected[0]);
      render();
    });
  pageSelect.addEventListener('change', render);
  prevBtn.addEventListener('click', () => {
    const i = selected.indexOf(Number(pageSelect.value));
    if (i > 0) {
      pageSelect.value = String(selected[i - 1]);
      render();
    }
    if (prevBtn.disabled) nextBtn.focus();
  });
  nextBtn.addEventListener('click', () => {
    const i = selected.indexOf(Number(pageSelect.value));
    if (i >= 0 && i < selected.length - 1) {
      pageSelect.value = String(selected[i + 1]);
      render();
    }
    if (nextBtn.disabled) prevBtn.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (!output.value) return;
    const name =
      view() === 'page' ? withSuffix(fileName, `-page-${pageSelect.value}`, 'txt') : withSuffix(fileName, '', 'txt');
    downloadText(output.value, name);
  });

  clearBtn.addEventListener('click', () => {
    reset();
    dropzone.focus();
  });

  render();
  refreshButtons();
}
