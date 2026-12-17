import type { PDFDocument } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import {
  copyPagesInto,
  normaliseRotation,
  openForEditing,
  pageFrame,
  sweepUnreachable,
  ThumbnailQueue,
  withSuffix,
  type PdfLib,
} from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="organize-pdf"]');

if (root) {
  const THUMB_WIDTH = 120;
  const HISTORY_LIMIT = 100;

  const dropzone = $('#opdf-dropzone', root)!;
  const dropTitle = $('#opdf-drop-title', root)!;
  const statName = $('#opdf-stat-name', root)!;
  const statOrig = $('#opdf-stat-orig', root)!;
  const statOut = $('#opdf-stat-out', root)!;
  const statDeleted = $('#opdf-stat-deleted', root)!;
  const errorEl = $('#opdf-error', root)!;
  const selInfo = $('#opdf-selinfo', root)!;
  const earlierBtn = $<HTMLButtonElement>('#opdf-earlier', root)!;
  const laterBtn = $<HTMLButtonElement>('#opdf-later', root)!;
  const rleftBtn = $<HTMLButtonElement>('#opdf-rleft', root)!;
  const rrightBtn = $<HTMLButtonElement>('#opdf-rright', root)!;
  const dupBtn = $<HTMLButtonElement>('#opdf-dup', root)!;
  const deleteBtn = $<HTMLButtonElement>('#opdf-delete', root)!;
  const allBtn = $<HTMLButtonElement>('#opdf-all', root)!;
  const noneBtn = $<HTMLButtonElement>('#opdf-none', root)!;
  const undoBtn = $<HTMLButtonElement>('#opdf-undo', root)!;
  const resetBtn = $<HTMLButtonElement>('#opdf-reset', root)!;
  const grid = $<HTMLOListElement>('#opdf-grid', root)!;
  const emptyItem = grid.querySelector('.opdf-empty')!;
  const saveBtn = $<HTMLButtonElement>('#opdf-save', root)!;
  const clearBtn = $<HTMLButtonElement>('#opdf-clear', root)!;
  const statusEl = $('#opdf-status', root)!;
  const announceEl = $('#opdf-announce', root)!;
  const IDLE_STATUS = statusEl.textContent ?? '';

  /** One page in the new document. Several items may share a source page. */
  interface Item {
    id: number;
    /** 0-based page in the original. */
    src: number;
    /** Quarter turns clockwise, cumulative (so CSS spins the short way). */
    turns: number;
  }

  interface Snapshot {
    items: Item[];
    selected: number[];
    label: string;
  }

  interface SrcPage {
    w: number;
    h: number;
    rotation: number;
  }

  interface View {
    li: HTMLLIElement;
    card: HTMLButtonElement;
    sheet: HTMLElement;
    pos: HTMLElement;
    src: HTMLElement;
    note: HTMLElement;
  }

  let gen = 0;
  let lib: PdfLib | null = null;
  let doc: PDFDocument | null = null;
  let pdfView: PDFDocumentProxy | null = null;
  let thumbs: ThumbnailQueue | null = null;
  let srcPages: SrcPage[] = [];
  let items: Item[] = [];
  let nextId = 1;
  const selected = new Set<number>();
  const views = new Map<number, View>();
  let history: Snapshot[] = [];
  let focusId: number | null = null;
  let anchorId: number | null = null;
  let dragIds: number[] | null = null;
  let fileName = '';
  let busy = false;

  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const quarter = (t: number) => ((t % 4) + 4) % 4;
  const turnLabel = (t: number) => ['', '90° right', '180°', '90° left'][quarter(t)]!;
  const announce = (text: string) => {
    announceEl.textContent = '';
    announceEl.textContent = text;
  };

  // ---------- History ----------

  function snapshot(label: string): void {
    history.push({ items: items.map((i) => ({ ...i })), selected: [...selected], label });
    if (history.length > HISTORY_LIMIT) history.shift();
  }

  function undo(): void {
    const last = history.pop();
    if (!last || busy) return;
    items = last.items;
    selected.clear();
    for (const id of last.selected) selected.add(id);
    render();
    announce(`Undid ${last.label}.`);
    const target = items.find((i) => selected.has(i.id)) ?? items[0];
    if (target) focusCard(target.id);
  }

  // ---------- Rendering ----------

  function makeView(item: Item): View {
    const li = document.createElement('li');
    li.className = 'opdf-item';
    li.dataset.id = String(item.id);
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'opdf-card';
    card.draggable = true;
    card.tabIndex = -1;
    const stage = document.createElement('span');
    stage.className = 'opdf-stage';
    const sheet = document.createElement('span');
    sheet.className = 'opdf-sheet';
    const sp = srcPages[item.src]!;
    const long = Math.max(sp.w, sp.h);
    sheet.style.width = `${(sp.w / long) * 100}%`;
    sheet.style.height = `${(sp.h / long) * 100}%`;
    stage.append(sheet);
    const cap = document.createElement('span');
    cap.className = 'opdf-cap';
    const pos = document.createElement('span');
    pos.className = 'opdf-pos';
    const src = document.createElement('span');
    src.className = 'opdf-src';
    cap.append(pos, src);
    const note = document.createElement('span');
    note.className = 'opdf-note';
    card.append(stage, cap, note);
    li.append(card);
    const url = thumbs?.get(item.src + 1);
    if (url) setThumb(sheet, url);
    else thumbs?.watch(li, item.src + 1);
    return { li, card, sheet, pos, src, note };
  }

  function setThumb(sheet: HTMLElement, url: string): void {
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.src = url;
    sheet.replaceChildren(img);
  }

  function render(): void {
    const live = new Set(items.map((i) => i.id));
    for (const [id, v] of views) {
      if (!live.has(id)) {
        v.li.remove();
        views.delete(id);
      }
    }
    for (const id of [...selected]) if (!live.has(id)) selected.delete(id);
    const counts = new Map<number, number>();
    for (const it of items) counts.set(it.src, (counts.get(it.src) ?? 0) + 1);
    const seen = new Map<number, number>();

    if (items.length && emptyItem.isConnected) emptyItem.remove();
    items.forEach((it, i) => {
      let v = views.get(it.id);
      if (!v) {
        v = makeView(it);
        views.set(it.id, v);
      }
      if (grid.children[i] !== v.li) grid.insertBefore(v.li, grid.children[i] ?? null);
      const copyNo = (seen.get(it.src) ?? 0) + 1;
      seen.set(it.src, copyNo);
      const dup = (counts.get(it.src) ?? 0) > 1;
      const turn = turnLabel(it.turns);
      v.pos.textContent = String(i + 1);
      v.src.textContent = it.src === i && !dup ? '' : `from p. ${it.src + 1}`;
      v.note.textContent = [turn, dup ? `copy ${copyNo}` : ''].filter(Boolean).join(' · ');
      v.sheet.style.transform = it.turns ? `rotate(${it.turns * 90}deg)` : '';
      const on = selected.has(it.id);
      v.card.setAttribute('aria-pressed', String(on));
      v.card.setAttribute(
        'aria-label',
        `Position ${i + 1}: page ${it.src + 1} of the original` + (turn ? `, turned ${turn}` : '') + (dup ? `, copy ${copyNo}` : '')
      );
    });
    if (!items.length && !emptyItem.isConnected) grid.append(emptyItem);
    // Roving tab stop.
    if (focusId === null || !live.has(focusId)) focusId = items[0]?.id ?? null;
    for (const [id, v] of views) v.card.tabIndex = id === focusId ? 0 : -1;
    refresh();
  }

  function isChanged(): boolean {
    if (items.length !== srcPages.length) return true;
    return items.some((it, i) => it.src !== i || quarter(it.turns) !== 0);
  }

  function refresh(): void {
    const loaded = doc !== null;
    const n = selected.size;
    const has = loaded && n > 0;
    for (const b of [earlierBtn, laterBtn, rleftBtn, rrightBtn, dupBtn, deleteBtn]) b.disabled = busy || !has;
    allBtn.disabled = busy || !loaded || n === items.length;
    noneBtn.disabled = busy || !loaded || n === 0;
    undoBtn.disabled = busy || history.length === 0;
    undoBtn.textContent = history.length ? `Undo ${history[history.length - 1]!.label}` : 'Undo';
    resetBtn.disabled = busy || !loaded || !isChanged();
    saveBtn.disabled = busy || !loaded || !isChanged() || items.length === 0;
    saveBtn.textContent = busy ? 'Saving…' : 'Save new PDF';
    clearBtn.disabled = busy || (!loaded && !errorEl.textContent);
    dropzone.classList.toggle('is-compact', loaded);
    dropTitle.textContent = loaded ? 'Open a different PDF: drop it here or click' : 'Drop a PDF here or click to browse';
    selInfo.textContent = !loaded
      ? 'Select pages to act on them'
      : n === 0
        ? 'Select pages to act on them'
        : `${plural(n, 'page')} selected`;
    const used = new Set(items.map((i) => i.src));
    statOut.textContent = loaded ? String(items.length) : '–';
    statDeleted.textContent = loaded ? String(srcPages.length - used.size) : '–';
    if (loaded && !busy)
      statusEl.textContent = isChanged()
        ? `The new file will have ${plural(items.length, 'page')}. Save when the order looks right.`
        : 'No changes yet. Drag pages, or select them and use the buttons above.';
  }

  // ---------- Selection & focus ----------

  function focusCard(id: number): void {
    const v = views.get(id);
    if (!v) return;
    const prev = focusId !== null ? views.get(focusId) : undefined;
    if (prev) prev.card.tabIndex = -1;
    focusId = id;
    v.card.tabIndex = 0;
    v.card.focus();
    v.li.scrollIntoView({ block: 'nearest' });
  }

  function toggle(id: number, range: boolean): void {
    if (range && anchorId !== null && items.some((i) => i.id === anchorId)) {
      const a = items.findIndex((i) => i.id === anchorId);
      const b = items.findIndex((i) => i.id === id);
      const [lo, hi] = a < b ? [a, b] : [b, a];
      for (let k = lo; k <= hi; k++) selected.add(items[k]!.id);
    } else {
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      anchorId = id;
    }
    focusId = id;
    render();
  }

  function columns(): number {
    const lis = items.map((i) => views.get(i.id)!.li);
    if (lis.length < 2) return 1;
    const top = lis[0]!.offsetTop;
    let cols = 1;
    while (cols < lis.length && lis[cols]!.offsetTop === top) cols++;
    return cols;
  }

  // ---------- Actions ----------

  function selectedIndexes(): number[] {
    return items.map((it, i) => (selected.has(it.id) ? i : -1)).filter((i) => i >= 0);
  }

  function move(delta: -1 | 1): void {
    if (busy || !selected.size) return;
    const before = items.map((i) => i.id).join();
    const next = [...items];
    if (delta < 0) {
      for (let i = 1; i < next.length; i++)
        if (selected.has(next[i]!.id) && !selected.has(next[i - 1]!.id)) [next[i - 1], next[i]] = [next[i]!, next[i - 1]!];
    } else {
      for (let i = next.length - 2; i >= 0; i--)
        if (selected.has(next[i]!.id) && !selected.has(next[i + 1]!.id)) [next[i + 1], next[i]] = [next[i]!, next[i + 1]!];
    }
    if (next.map((i) => i.id).join() === before) {
      announce(delta < 0 ? 'Already at the start.' : 'Already at the end.');
      return;
    }
    snapshot('move');
    items = next;
    render();
    const idx = selectedIndexes();
    announce(
      idx.length === 1 ? `Moved to position ${idx[0]! + 1} of ${items.length}.` : `Moved ${plural(idx.length, 'page')} ${delta < 0 ? 'earlier' : 'later'}.`
    );
  }

  function rotate(q: -1 | 1): void {
    if (busy || !selected.size) return;
    snapshot('rotate');
    items = items.map((it) => (selected.has(it.id) ? { ...it, turns: it.turns + q } : it));
    render();
    announce(`Turned ${plural(selected.size, 'page')} 90° ${q > 0 ? 'right' : 'left'}.`);
  }

  function duplicate(): void {
    if (busy || !selected.size) return;
    snapshot('duplicate');
    const next: Item[] = [];
    const copies: number[] = [];
    for (const it of items) {
      next.push(it);
      if (selected.has(it.id)) {
        const copy = { id: nextId++, src: it.src, turns: it.turns };
        next.push(copy);
        copies.push(copy.id);
      }
    }
    items = next;
    selected.clear();
    for (const id of copies) selected.add(id);
    render();
    announce(
      copies.length === 1
        ? 'Added a copy right after the original. The copy is now selected.'
        : `Added ${copies.length} copies, each right after its original. The copies are now selected.`
    );
    if (copies[0] !== undefined) focusCard(copies[0]);
  }

  function remove(): void {
    if (busy || !selected.size) return;
    if (selected.size >= items.length) {
      announce('A PDF needs at least one page, so the last pages can’t all be deleted.');
      showToast('A PDF needs at least one page', 'error');
      return;
    }
    const idx = selectedIndexes();
    snapshot('delete');
    const n = selected.size;
    items = items.filter((it) => !selected.has(it.id));
    selected.clear();
    render();
    announce(`Deleted ${plural(n, 'page')}. ${plural(items.length, 'page')} left. Undo brings ${n === 1 ? 'it' : 'them'} back.`);
    const next = items[Math.min(idx[0]!, items.length - 1)];
    if (next) focusCard(next.id);
  }

  function moveIdsTo(ids: number[], target: number, after: boolean): void {
    const moving = items.filter((i) => ids.includes(i.id));
    if (!moving.length || ids.includes(target)) return;
    const rest = items.filter((i) => !ids.includes(i.id));
    let at = rest.findIndex((i) => i.id === target);
    if (at < 0) return;
    if (after) at++;
    const next = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
    if (next.map((i) => i.id).join() === items.map((i) => i.id).join()) return;
    snapshot('move');
    items = next;
    render();
    const pos = items.findIndex((i) => i.id === moving[0]!.id) + 1;
    announce(moving.length === 1 ? `Moved to position ${pos}.` : `Moved ${plural(moving.length, 'page')} to position ${pos}.`);
  }

  // ---------- Loading ----------

  function reset(): void {
    gen++;
    thumbs?.destroy();
    thumbs = null;
    if (pdfView) void pdfView.loadingTask.destroy();
    pdfView = null;
    doc = null;
    lib = null;
    srcPages = [];
    items = [];
    history = [];
    selected.clear();
    for (const v of views.values()) v.li.remove();
    views.clear();
    focusId = null;
    anchorId = null;
    fileName = '';
    statName.textContent = '–';
    statOrig.textContent = '–';
    errorEl.textContent = '';
    statusEl.textContent = IDLE_STATUS;
    if (!emptyItem.isConnected) grid.append(emptyItem);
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
      pdfView = opened.view;
    } catch (err) {
      if (my !== gen) return;
      errorEl.textContent = err instanceof Error ? err.message : 'The PDF could not be opened.';
      statusEl.textContent = 'Nothing was opened.';
      refresh();
      return;
    }
    fileName = file.name || 'document.pdf';
    srcPages = doc.getPages().map((p) => {
      const f = pageFrame(p);
      return { w: f.width, h: f.height, rotation: f.rotation };
    });
    items = srcPages.map((_, i) => ({ id: nextId++, src: i, turns: 0 }));
    statName.textContent = fileName;
    statOrig.textContent = String(srcPages.length);
    if (pdfView) {
      thumbs = new ThumbnailQueue(pdfView, {
        root: null,
        width: THUMB_WIDTH,
        onReady: (page, url) => {
          if (my !== gen || !url) return;
          for (const it of items) if (it.src === page - 1) setThumb(views.get(it.id)!.sheet, url);
        },
      });
    }
    render();
    if (!pdfView) statusEl.textContent += ' Previews couldn’t be drawn for this file, but its pages can still be rearranged.';
  }

  // ---------- Saving ----------

  async function save(): Promise<void> {
    if (!doc || !lib || busy || !items.length) return;
    const my = gen;
    busy = true;
    errorEl.textContent = '';
    refresh();
    statusEl.textContent = `Writing ${plural(items.length, 'page')}…`;
    try {
      const out = await lib.PDFDocument.create();
      const pages = await copyPagesInto(lib, out, doc, items.map((i) => i.src));
      if (my !== gen) return;
      pages.forEach((page, k) => {
        const it = items[k]!;
        if (quarter(it.turns) !== 0)
          page.setRotation(lib!.degrees(normaliseRotation(srcPages[it.src]!.rotation + quarter(it.turns) * 90)));
      });
      await sweepUnreachable(lib, out);
      const bytes = await out.save({ updateFieldAppearances: false, objectsPerTick: 100 });
      if (my !== gen) return;
      const name = withSuffix(fileName, '-organised');
      downloadBlob(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name);
      const deleted = srcPages.length - new Set(items.map((i) => i.src)).size;
      statusEl.textContent =
        `Saved ${name}: ${plural(items.length, 'page')}, ${formatBytes(bytes.length)}` +
        (deleted ? `, with ${plural(deleted, 'page')} of the original left out.` : '.') +
        ' Keep editing and save again if you need to.';
      showToast(`Saved ${name}`);
    } catch {
      if (my !== gen) return;
      errorEl.textContent =
        'Writing the new PDF failed. Part of the file’s structure may be damaged in a way pdf-lib can’t copy; re-saving it from a PDF reader first often helps.';
      statusEl.textContent = 'Nothing was downloaded.';
    } finally {
      if (my === gen) {
        busy = false;
        const keep = statusEl.textContent;
        refresh();
        statusEl.textContent = keep;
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

  const idOf = (el: EventTarget | null): number | null => {
    const li = (el as HTMLElement | null)?.closest?.<HTMLLIElement>('.opdf-item');
    return li ? Number(li.dataset.id) : null;
  };

  grid.addEventListener('click', (e) => {
    const id = idOf(e.target);
    if (id === null || busy) return;
    toggle(id, e.shiftKey);
  });

  grid.addEventListener('keydown', (e) => {
    const id = idOf(e.target);
    if (id === null || busy) return;
    const i = items.findIndex((it) => it.id === id);
    const key = e.key;
    if (e.altKey && (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'ArrowRight' || key === 'ArrowDown')) {
      e.preventDefault();
      if (!selected.has(id)) {
        selected.clear();
        selected.add(id);
      }
      move(key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1);
      focusCard(id);
      return;
    }
    let next: number | null = null;
    if (key === 'ArrowRight') next = i + 1;
    else if (key === 'ArrowLeft') next = i - 1;
    else if (key === 'ArrowDown') next = i + columns();
    else if (key === 'ArrowUp') next = i - columns();
    else if (key === 'Home') next = 0;
    else if (key === 'End') next = items.length - 1;
    if (next !== null) {
      e.preventDefault();
      const target = items[Math.max(0, Math.min(items.length - 1, next))]!;
      if (e.shiftKey) {
        selected.add(id);
        selected.add(target.id);
        render();
      }
      focusCard(target.id);
      return;
    }
    if (key === 'Delete' || key === 'Backspace') {
      e.preventDefault();
      if (!selected.size) selected.add(id);
      remove();
    } else if (key === 'r' || key === 'R') {
      e.preventDefault();
      if (!selected.size) selected.add(id);
      rotate(e.shiftKey ? -1 : 1);
      focusCard(id);
    } else if ((key === 'd' || key === 'D') && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (!selected.size) selected.add(id);
      duplicate();
    }
  });

  root.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && doc) {
      const t = e.target as HTMLElement;
      if (t.matches('input, textarea')) return;
      e.preventDefault();
      undo();
    }
  });

  // Drag to reorder (pointer convenience; the buttons and Alt+arrows are the keyboard path).
  const clearMarks = () => {
    for (const v of views.values()) v.li.classList.remove('drop-before', 'drop-after', 'is-dragging');
  };
  const dropSpot = (e: DragEvent): { id: number; after: boolean } | null => {
    const id = idOf(e.target);
    if (id === null) return null;
    const box = views.get(id)!.li.getBoundingClientRect();
    return { id, after: e.clientX > box.left + box.width / 2 };
  };
  grid.addEventListener('dragstart', (e) => {
    const id = idOf(e.target);
    if (id === null || busy || !e.dataTransfer) return;
    dragIds = selected.has(id) ? items.filter((i) => selected.has(i.id)).map((i) => i.id) : [id];
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `pages ${dragIds.join(',')}`);
    for (const d of dragIds) views.get(d)?.li.classList.add('is-dragging');
  });
  grid.addEventListener('dragover', (e) => {
    if (!dragIds) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    for (const v of views.values()) v.li.classList.remove('drop-before', 'drop-after');
    const spot = dropSpot(e);
    if (spot && !dragIds.includes(spot.id)) views.get(spot.id)!.li.classList.add(spot.after ? 'drop-after' : 'drop-before');
  });
  grid.addEventListener('drop', (e) => {
    if (!dragIds) return;
    e.preventDefault();
    const spot = dropSpot(e);
    const ids = dragIds;
    dragIds = null;
    clearMarks();
    if (spot) moveIdsTo(ids, spot.id, spot.after);
  });
  grid.addEventListener('dragend', () => {
    dragIds = null;
    clearMarks();
  });

  earlierBtn.addEventListener('click', () => move(-1));
  laterBtn.addEventListener('click', () => move(1));
  rleftBtn.addEventListener('click', () => rotate(-1));
  rrightBtn.addEventListener('click', () => rotate(1));
  dupBtn.addEventListener('click', duplicate);
  deleteBtn.addEventListener('click', remove);
  allBtn.addEventListener('click', () => {
    for (const it of items) selected.add(it.id);
    render();
  });
  noneBtn.addEventListener('click', () => {
    selected.clear();
    render();
  });
  undoBtn.addEventListener('click', undo);
  resetBtn.addEventListener('click', () => {
    if (!doc) return;
    snapshot('start over');
    items = srcPages.map((_, i) => ({ id: nextId++, src: i, turns: 0 }));
    selected.clear();
    render();
    announce('Back to the original order, with nothing deleted or turned.');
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
