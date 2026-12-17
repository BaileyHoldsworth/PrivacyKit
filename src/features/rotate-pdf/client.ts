import type { PDFDocument } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import {
  openForEditing,
  pageFrame,
  parsePageRanges,
  ThumbnailQueue,
  normaliseRotation,
  withSuffix,
  type PdfLib,
} from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="rotate-pdf"]');

if (root) {
  const THUMB_WIDTH = 120;
  const SVG_LEFT =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M19.95 11a8 8 0 1 0 -.5 4m.5 5v-5h-5"/></svg>';
  const SVG_RIGHT =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.05 11a8 8 0 1 1 .5 4m-.5 5v-5h5"/></svg>';

  const dropzone = $('#rpdf-dropzone', root)!;
  const dropTitle = $('#rpdf-drop-title', root)!;
  const statName = $('#rpdf-stat-name', root)!;
  const statPages = $('#rpdf-stat-pages', root)!;
  const statTurned = $('#rpdf-stat-turned', root)!;
  const errorEl = $('#rpdf-error', root)!;
  const scopeSelect = $<HTMLSelectElement>('#rpdf-scope', root)!;
  const rangeField = $('#rpdf-range-field', root)!;
  const rangeInput = $<HTMLInputElement>('#rpdf-range', root)!;
  const rangeError = $('#rpdf-range-error', root)!;
  const leftBtn = $<HTMLButtonElement>('#rpdf-left', root)!;
  const rightBtn = $<HTMLButtonElement>('#rpdf-right', root)!;
  const halfBtn = $<HTMLButtonElement>('#rpdf-180', root)!;
  const resetBtn = $<HTMLButtonElement>('#rpdf-reset', root)!;
  const grid = $<HTMLOListElement>('#rpdf-grid', root)!;
  const emptyItem = grid.querySelector('.rpdf-empty')!;
  const saveBtn = $<HTMLButtonElement>('#rpdf-save', root)!;
  const clearBtn = $<HTMLButtonElement>('#rpdf-clear', root)!;
  const statusEl = $('#rpdf-status', root)!;
  const announceEl = $('#rpdf-announce', root)!;
  const IDLE_STATUS = statusEl.textContent ?? '';

  interface Card {
    li: HTMLLIElement;
    stage: HTMLElement;
    sheet: HTMLElement;
    angle: HTMLElement;
    left: HTMLButtonElement;
    right: HTMLButtonElement;
    /** Displayed size before any new turn, in points. */
    w: number;
    h: number;
    /** /Rotate as stored in the file (normalised), and as last written by us. */
    stored: number;
    written: number;
    /** Quarter turns clockwise added here; kept cumulative so CSS spins the short way. */
    turns: number;
  }

  let gen = 0;
  let lib: PdfLib | null = null;
  let doc: PDFDocument | null = null;
  let view: PDFDocumentProxy | null = null;
  let thumbs: ThumbnailQueue | null = null;
  let cards: Card[] = [];
  let fileName = '';
  let busy = false;
  let active = 0;

  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const quarter = (c: Card) => (((c.turns % 4) + 4) % 4) as 0 | 1 | 2 | 3;
  const isLandscapeNow = (c: Card) => (quarter(c) % 2 === 0 ? c.w > c.h : c.h > c.w);

  function describeTurn(c: Card): string {
    switch (quarter(c)) {
      case 1:
        return '90° right';
      case 2:
        return '180°';
      case 3:
        return '90° left';
      default:
        return '';
    }
  }

  // ---------- Cards ----------

  function iconButton(svg: string, label: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-sm';
    b.innerHTML = svg; // static markup above, never user data
    b.setAttribute('aria-label', label);
    b.title = label;
    b.tabIndex = -1;
    return b;
  }

  function sizeSheet(c: Card): void {
    // Fit the sheet's longer side to the square stage so any turn still fits.
    const long = Math.max(c.w, c.h);
    c.sheet.style.width = `${(c.w / long) * 100}%`;
    c.sheet.style.height = `${(c.h / long) * 100}%`;
  }

  function paintCard(c: Card, n: number): void {
    c.sheet.style.transform = c.turns ? `rotate(${c.turns * 90}deg)` : '';
    const label = describeTurn(c);
    c.angle.textContent = label;
    c.li.classList.toggle('is-turned', label !== '');
    c.stage.title = label ? `Page ${n}, turned ${label}. Click to turn 90° clockwise` : `Turn page ${n} 90° clockwise`;
  }

  function buildGrid(): void {
    const pages = doc!.getPages();
    const frag = document.createDocumentFragment();
    cards = pages.map((page, i) => {
      const n = i + 1;
      const frame = pageFrame(page);
      const li = document.createElement('li');
      li.className = 'rpdf-card';
      li.dataset.page = String(n);

      const stage = document.createElement('div');
      stage.className = 'rpdf-stage';
      const sheet = document.createElement('div');
      sheet.className = 'rpdf-sheet';
      stage.append(sheet);

      const cap = document.createElement('div');
      cap.className = 'rpdf-cap';
      const num = document.createElement('span');
      num.className = 'rpdf-num';
      num.textContent = String(n);
      const angle = document.createElement('span');
      angle.className = 'rpdf-angle';
      angle.id = `rpdf-angle-${n}`;
      cap.append(num, angle);

      const btns = document.createElement('div');
      btns.className = 'rpdf-btns';
      const left = iconButton(SVG_LEFT, `Rotate page ${n} left`);
      const right = iconButton(SVG_RIGHT, `Rotate page ${n} right`);
      left.dataset.dir = 'left';
      right.dataset.dir = 'right';
      left.setAttribute('aria-describedby', angle.id);
      right.setAttribute('aria-describedby', angle.id);
      btns.append(left, right);

      li.append(stage, cap, btns);
      frag.append(li);
      const card: Card = {
        li,
        stage,
        sheet,
        angle,
        left,
        right,
        w: frame.width,
        h: frame.height,
        stored: frame.rotation,
        written: frame.rotation,
        turns: 0,
      };
      sizeSheet(card);
      paintCard(card, n);
      return card;
    });
    grid.replaceChildren(frag);
    active = 0;
    setActive(0, false);
  }

  function setActive(i: number, focus: boolean, which: 'left' | 'right' = 'left'): void {
    if (!cards.length) return;
    const prev = cards[active];
    if (prev) prev.left.tabIndex = prev.right.tabIndex = -1;
    active = Math.max(0, Math.min(cards.length - 1, i));
    const c = cards[active]!;
    c.left.tabIndex = 0;
    c.right.tabIndex = 0;
    if (focus) {
      (which === 'left' ? c.left : c.right).focus();
      c.li.scrollIntoView({ block: 'nearest' });
    }
  }

  function columns(): number {
    if (cards.length < 2) return 1;
    const top = cards[0]!.li.offsetTop;
    let cols = 1;
    while (cols < cards.length && cards[cols]!.li.offsetTop === top) cols++;
    return cols;
  }

  // ---------- Turning ----------

  function turn(indices: number[], quarters: number): void {
    if (busy || !doc) return;
    for (const i of indices) {
      const c = cards[i]!;
      c.turns += quarters;
      paintCard(c, i + 1);
    }
    refresh();
  }

  function turnOne(i: number, quarters: number): void {
    turn([i], quarters);
    const c = cards[i]!;
    const label = describeTurn(c);
    announceEl.textContent = label ? `Page ${i + 1} turned ${label} from the original.` : `Page ${i + 1} back to its original orientation.`;
  }

  /** Pages the bulk buttons act on, or an error message. */
  function scopePages(): number[] | string {
    const all = cards.map((_, i) => i);
    switch (scopeSelect.value) {
      case 'odd':
        return all.filter((i) => i % 2 === 0);
      case 'even':
        return all.filter((i) => i % 2 === 1);
      case 'landscape':
        return all.filter((i) => isLandscapeNow(cards[i]!));
      case 'portrait':
        return all.filter((i) => !isLandscapeNow(cards[i]!) && cards[i]!.w !== cards[i]!.h);
      case 'list': {
        if (!rangeInput.value.trim()) return 'Type the pages to rotate, such as 2-4, 9.';
        const r = parsePageRanges(rangeInput.value, cards.length);
        return 'error' in r ? r.error : r.pages.map((p) => p - 1);
      }
      default:
        return all;
    }
  }

  function bulk(quarters: number): void {
    const pages = scopePages();
    if (typeof pages === 'string') {
      rangeError.textContent = pages;
      rangeInput.focus();
      return;
    }
    if (pages.length === 0) {
      showToast('No pages match that choice', 'error');
      return;
    }
    turn(pages, quarters);
    const what = quarters === 2 ? '180°' : quarters === 1 ? '90° right' : '90° left';
    announceEl.textContent = `Turned ${plural(pages.length, 'page')} ${what}.`;
  }

  // ---------- State & buttons ----------

  function changedCount(): number {
    return cards.filter((c) => quarter(c) !== 0).length;
  }

  function refresh(updateStatus = true): void {
    const loaded = doc !== null;
    const changed = changedCount();
    statTurned.textContent = loaded ? String(changed) : '–';
    for (const b of [leftBtn, rightBtn, halfBtn]) b.disabled = busy || !loaded;
    scopeSelect.disabled = busy || !loaded;
    rangeInput.disabled = busy || !loaded;
    resetBtn.disabled = busy || changed === 0;
    saveBtn.disabled = busy || changed === 0;
    saveBtn.textContent = busy ? 'Saving…' : 'Save rotated PDF';
    clearBtn.disabled = busy || (!loaded && !errorEl.textContent);
    for (const c of cards) c.left.disabled = c.right.disabled = busy;
    dropzone.classList.toggle('is-compact', loaded);
    dropTitle.textContent = loaded ? 'Open a different PDF: drop it here or click' : 'Drop a PDF here or click to browse';
    if (updateStatus && !busy && loaded) {
      statusEl.textContent =
        changed === 0
          ? 'Turn pages with the buttons under each thumbnail or the bulk buttons above, then save.'
          : `${plural(changed, 'page')} will be turned when you save. Pages you leave alone keep their stored orientation.`;
    }
  }

  // ---------- Loading ----------

  function reset(): void {
    gen++;
    thumbs?.destroy();
    thumbs = null;
    if (view) void view.loadingTask.destroy();
    view = null;
    doc = null;
    lib = null;
    cards = [];
    fileName = '';
    grid.replaceChildren(emptyItem);
    statName.textContent = '–';
    statPages.textContent = '–';
    statusEl.textContent = IDLE_STATUS;
    errorEl.textContent = '';
    rangeError.textContent = '';
  }

  async function loadFile(file: File): Promise<void> {
    reset();
    const my = gen;
    statusEl.textContent = `Reading ${file.name || 'the file'}…`;
    refresh();
    try {
      const opened = await openForEditing(file);
      if (my !== gen) {
        if (opened.view) void opened.view.loadingTask.destroy();
        return;
      }
      lib = opened.lib;
      doc = opened.doc;
      view = opened.view;
    } catch (err) {
      if (my !== gen) return;
      errorEl.textContent = err instanceof Error ? err.message : 'The PDF could not be opened.';
      statusEl.textContent = 'Nothing was opened.';
      refresh();
      return;
    }
    fileName = file.name || 'document.pdf';
    statName.textContent = fileName;
    statPages.textContent = String(doc.getPageCount());
    buildGrid();
    if (view) {
      thumbs = new ThumbnailQueue(view, {
        root: grid,
        width: THUMB_WIDTH,
        onReady: (page, url) => {
          if (my !== gen) return;
          const c = cards[page - 1];
          if (!c) return;
          if (url) {
            const img = document.createElement('img');
            img.alt = '';
            img.decoding = 'async';
            img.src = url;
            c.sheet.replaceChildren(img);
          }
        },
      });
      cards.forEach((c, i) => thumbs!.watch(c.li, i + 1));
    }
    refresh();
    if (!view) statusEl.textContent += ' Previews couldn’t be drawn for this file, but its pages can still be turned.';
  }

  // ---------- Saving ----------

  async function save(): Promise<void> {
    if (!doc || !lib || busy) return;
    const my = gen;
    busy = true;
    errorEl.textContent = '';
    refresh();
    statusEl.textContent = 'Writing the rotated PDF…';
    try {
      const pages = doc.getPages();
      let touched = 0;
      cards.forEach((c, i) => {
        const target = normaliseRotation(c.stored + quarter(c) * 90);
        if (target !== c.written) {
          pages[i]!.setRotation(lib!.degrees(target));
          c.written = target;
        }
        if (target !== c.stored) touched++;
      });
      const bytes = await doc.save({ updateFieldAppearances: false, objectsPerTick: 100 });
      if (my !== gen) return;
      const name = withSuffix(fileName, '-rotated');
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name);
      statusEl.textContent = `Saved ${name} (${formatBytes(bytes.length)}) with ${plural(touched, 'page')} turned. Keep adjusting and save again if you need to.`;
      showToast(`Saved ${name}`);
    } catch {
      if (my !== gen) return;
      errorEl.textContent =
        'Writing the PDF failed. Its structure may be damaged in a way pdf-lib can’t rewrite; re-saving it from a PDF reader first often helps.';
      statusEl.textContent = 'Nothing was downloaded.';
    } finally {
      if (my === gen) {
        busy = false;
        refresh(false); // keep the saved (or failed) message
      }
    }
  }

  // ---------- Wiring ----------

  wireDropzone(
    dropzone,
    (files) => {
      if (busy) return;
      const pick = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf') ?? files[0];
      if (pick) void loadFile(pick);
    },
    'application/pdf,.pdf'
  );

  grid.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const li = target.closest<HTMLLIElement>('.rpdf-card');
    if (!li) return;
    const i = Number(li.dataset.page) - 1;
    const btn = target.closest<HTMLButtonElement>('button[data-dir]');
    if (btn) {
      setActive(i, false);
      turnOne(i, btn.dataset.dir === 'left' ? -1 : 1);
    } else if (target.closest('.rpdf-stage')) {
      setActive(i, false);
      turnOne(i, 1);
    }
  });

  grid.addEventListener('keydown', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-dir]');
    if (!btn) return;
    const li = btn.closest<HTMLLIElement>('.rpdf-card')!;
    const i = Number(li.dataset.page) - 1;
    const which = btn.dataset.dir === 'left' ? 'left' : 'right';
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = i + 1;
    else if (e.key === 'ArrowLeft') next = i - 1;
    else if (e.key === 'ArrowDown') next = i + columns();
    else if (e.key === 'ArrowUp') next = i - columns();
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = cards.length - 1;
    if (next === null) return;
    e.preventDefault();
    setActive(next, true, which);
  });

  scopeSelect.addEventListener('change', () => {
    rangeField.hidden = scopeSelect.value !== 'list';
    rangeError.textContent = '';
    if (!rangeField.hidden) rangeInput.focus();
  });
  rangeInput.addEventListener('input', () => {
    rangeError.textContent = '';
  });
  rangeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') bulk(1);
  });

  leftBtn.addEventListener('click', () => bulk(-1));
  rightBtn.addEventListener('click', () => bulk(1));
  halfBtn.addEventListener('click', () => bulk(2));

  resetBtn.addEventListener('click', () => {
    cards.forEach((c, i) => {
      c.turns = 0;
      paintCard(c, i + 1);
    });
    announceEl.textContent = 'Every page is back to its original orientation.';
    refresh();
  });

  saveBtn.addEventListener('click', () => void save());

  clearBtn.addEventListener('click', () => {
    busy = false;
    reset();
    refresh();
    dropzone.focus();
  });

  refresh();
}
