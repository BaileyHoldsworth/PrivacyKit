import type { PDFDocument, PDFPage, PDFRef } from 'pdf-lib';
import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import {
  isPdfFile,
  loadPdfjs,
  loadPdfLib,
  openPdf,
  parsePageRanges,
  PdfPasswordError,
  readBytes,
  renderThumbnail,
} from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="merge-pdf"]');

if (root) {
  // Everything is held in the tab's memory: each source is read in full at
  // merge time and the output exists as one byte array before it downloads.
  const MAX_FILES = 100;
  const MAX_TOTAL_BYTES = 400 * 1024 * 1024;
  const THUMB_WIDTH = 52;

  type PdfLib = Awaited<ReturnType<typeof loadPdfLib>>;

  const dropzone = $('#mp-dropzone', root)!;
  const dropTitle = $('#mp-drop-title', root)!;
  const list = $<HTMLOListElement>('#mp-list', root)!;
  const emptyNote = $('#mp-empty', root)!;
  const clearBtn = $<HTMLButtonElement>('#mp-clear', root)!;
  const selectBtn = $<HTMLButtonElement>('#mp-select', root)!;
  const sortBtn = $<HTMLButtonElement>('#mp-sort', root)!;
  const filenameInput = $<HTMLInputElement>('#mp-filename', root)!;
  const mergeBtn = $<HTMLButtonElement>('#mp-merge', root)!;
  const errorEl = $('#mp-error', root)!;
  const statFiles = $('#mp-stat-files', root)!;
  const statPages = $('#mp-stat-pages', root)!;
  const statSize = $('#mp-stat-size', root)!;
  const statusEl = $('#mp-status', root)!;
  const announceEl = $('#mp-announce', root)!;

  type State = 'reading' | 'ready' | 'excluded';

  interface Entry {
    id: number;
    file: File;
    state: State;
    pageCount: number;
    /** 1-based pages in the order typed; null = the whole file. */
    selection: number[] | null;
    selectionError: string | null;
    li: HTMLLIElement;
    pos: HTMLElement;
    thumb: HTMLElement;
    meta: HTMLElement;
    msg: HTMLElement;
    pagesInput: HTMLInputElement;
    pagesNote: HTMLElement;
    upBtn: HTMLButtonElement;
    downBtn: HTMLButtonElement;
    removeBtn: HTMLButtonElement;
  }

  const entries: Entry[] = [];
  let nextId = 1;
  let reading = 0;
  let readQueue: Promise<void> = Promise.resolve();
  let busy = false;
  let dragEntry: Entry | null = null;

  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const displayName = (e: Entry) => e.file.name || 'unnamed.pdf';
  // House style has no em dashes; the shared lib's messages still use them.
  const tidy = (msg: string) => msg.replace(/\s*\u2014\s*/g, '; ');

  /** Raised mid-merge when one particular file can't be used. */
  class FileProblem extends Error {
    constructor(
      readonly entry: Entry,
      message: string
    ) {
      super(message);
    }
  }

  // ---------- Row construction (textContent only: filenames are untrusted) ----------

  function button(label: string, aria: string, ghost = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = ghost ? 'btn btn-ghost btn-sm' : 'btn btn-sm';
    b.textContent = label;
    b.setAttribute('aria-label', aria);
    return b;
  }

  function makeEntry(file: File): Entry {
    const id = nextId++;
    const name = file.name || 'unnamed.pdf';
    const li = document.createElement('li');
    li.className = 'mp-row';
    li.dataset.id = String(id);

    const pos = document.createElement('span');
    pos.className = 'mp-pos';

    const thumb = document.createElement('div');
    thumb.className = 'mp-thumb';
    thumb.title = 'Drag to reorder';
    thumb.setAttribute('aria-hidden', 'true');
    thumb.textContent = '…';

    const info = document.createElement('div');
    info.className = 'mp-info';
    const nameEl = document.createElement('span');
    nameEl.className = 'mp-name';
    nameEl.textContent = name;
    const meta = document.createElement('span');
    meta.className = 'mp-meta field-hint';
    meta.textContent = `Reading… · ${formatBytes(file.size)}`;
    const msg = document.createElement('span');
    msg.className = 'mp-msg field-error';
    msg.hidden = true;
    info.append(nameEl, meta, msg);

    const pages = document.createElement('div');
    pages.className = 'field mp-pages';
    const label = document.createElement('label');
    label.htmlFor = `mp-pages-${id}`;
    label.textContent = 'Pages';
    const pagesInput = document.createElement('input');
    pagesInput.type = 'text';
    pagesInput.id = `mp-pages-${id}`;
    pagesInput.className = 'pane';
    pagesInput.autocomplete = 'off';
    pagesInput.spellcheck = false;
    pagesInput.placeholder = 'All pages';
    pagesInput.disabled = true;
    pagesInput.setAttribute('aria-label', `Pages to take from ${name}`);
    pagesInput.setAttribute('aria-describedby', `mp-pages-${id}-note`);
    const pagesNote = document.createElement('span');
    pagesNote.id = `mp-pages-${id}-note`;
    pagesNote.className = 'field-hint';
    pagesNote.hidden = true;
    pages.append(label, pagesInput, pagesNote);

    const actions = document.createElement('div');
    actions.className = 'mp-actions';
    const upBtn = button('Move up', `Move up: ${name}`);
    const downBtn = button('Move down', `Move down: ${name}`);
    const removeBtn = button('Remove', `Remove: ${name}`, true);
    actions.append(upBtn, downBtn, removeBtn);

    li.append(pos, thumb, info, pages, actions);

    const entry: Entry = {
      id,
      file,
      state: 'reading',
      pageCount: 0,
      selection: null,
      selectionError: null,
      li,
      pos,
      thumb,
      meta,
      msg,
      pagesInput,
      pagesNote,
      upBtn,
      downBtn,
      removeBtn,
    };

    upBtn.addEventListener('click', () => moveBy(entry, -1));
    downBtn.addEventListener('click', () => moveBy(entry, 1));
    removeBtn.addEventListener('click', () => removeEntry(entry));
    pagesInput.addEventListener('input', () => {
      validateSelection(entry);
      invalidateResult();
      updateUi();
    });

    // Drag by the thumbnail only, so text in the Pages box stays selectable.
    thumb.addEventListener('pointerdown', () => {
      if (!busy) li.draggable = true;
    });
    thumb.addEventListener('pointerup', () => (li.draggable = false));
    li.addEventListener('dragstart', (ev) => {
      if (!li.draggable || !ev.dataTransfer) return;
      dragEntry = entry;
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', name);
      li.classList.add('mp-dragging');
    });
    li.addEventListener('dragend', () => {
      li.draggable = false;
      li.classList.remove('mp-dragging');
      clearDropMarks();
      dragEntry = null;
    });

    return entry;
  }

  function setMessage(entry: Entry, text: string): void {
    entry.msg.textContent = text;
    entry.msg.hidden = text === '';
  }

  function setMeta(entry: Entry, parts: string[], badges: { text: string; kind?: 'warn' | 'danger' }[] = []): void {
    entry.meta.replaceChildren();
    entry.meta.append(document.createTextNode(parts.join(' · ')));
    for (const b of badges) {
      const span = document.createElement('span');
      span.className = b.kind ? `badge badge-${b.kind}` : 'badge';
      span.textContent = b.text;
      entry.meta.append(span);
    }
  }

  function exclude(entry: Entry, badge: string, message: string): void {
    entry.state = 'excluded';
    entry.selection = null;
    entry.selectionError = null;
    entry.li.classList.add('is-excluded');
    entry.msg.className = 'mp-msg field-error';
    entry.pagesInput.disabled = true;
    entry.pagesInput.removeAttribute('aria-invalid');
    entry.pagesNote.hidden = true;
    const parts = entry.pageCount ? [plural(entry.pageCount, 'page'), formatBytes(entry.file.size)] : [formatBytes(entry.file.size)];
    setMeta(entry, parts, [{ text: badge, kind: 'danger' }]);
    setMessage(entry, message);
    if (!entry.thumb.querySelector('canvas')) entry.thumb.textContent = '✕';
  }

  function freeThumb(entry: Entry): void {
    const canvas = entry.thumb.querySelector('canvas');
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  // ---------- Page selection ----------

  function validateSelection(entry: Entry): void {
    const raw = entry.pagesInput.value;
    entry.selection = null;
    entry.selectionError = null;
    if (entry.state === 'ready' && raw.replace(/[\s,]/g, '') !== '') {
      const result = parsePageRanges(raw, entry.pageCount);
      if ('error' in result) entry.selectionError = tidy(result.error);
      else entry.selection = result.pages;
    }
    const note = entry.pagesNote;
    if (entry.selectionError) {
      note.className = 'field-error';
      note.textContent = entry.selectionError;
      note.hidden = false;
      entry.pagesInput.setAttribute('aria-invalid', 'true');
    } else {
      entry.pagesInput.removeAttribute('aria-invalid');
      note.className = 'field-hint';
      note.textContent = entry.selection ? `${entry.selection.length} of ${entry.pageCount}` : '';
      note.hidden = !entry.selection;
    }
  }

  const pagesFor = (e: Entry) => (e.selection ? e.selection.length : e.pageCount);

  // ---------- Reading files (pdf.js, one at a time) ----------

  /**
   * By default pdf.js starts (and on destroy, terminates) a fresh module
   * worker for every document, which costs a few hundred ms per file. Handing
   * it one long-lived worker through GlobalWorkerOptions.workerPort lets every
   * file in the list share it; loadingTask.destroy() then only releases that
   * document, not the worker.
   */
  let sharedWorker: Promise<void> | null = null;
  function shareWorker(): Promise<void> {
    sharedWorker ??= loadPdfjs()
      .then((pdfjs) => {
        const opts = pdfjs.GlobalWorkerOptions;
        if (!opts.workerPort && opts.workerSrc && typeof Worker !== 'undefined') {
          opts.workerPort = new Worker(opts.workerSrc, { type: 'module' });
        }
      })
      .catch(() => undefined); // openPdf reports any loading problem itself
    return sharedWorker;
  }

  async function analyse(entry: Entry): Promise<void> {
    if (!entries.includes(entry)) return;
    let bytes: Uint8Array;
    try {
      bytes = await readBytes(entry.file);
    } catch {
      exclude(entry, 'Unreadable', 'The browser couldn’t read this file from disk. It may have been moved or deleted since you chose it.');
      return;
    }
    if (!entries.includes(entry)) return;

    let doc: Awaited<ReturnType<typeof openPdf>>;
    try {
      await shareWorker();
      doc = await openPdf(bytes);
    } catch (err) {
      if (err instanceof PdfPasswordError) {
        exclude(
          entry,
          'Password-protected',
          'This PDF needs a password to open, so its pages can’t be read or copied. It will be left out. Save an unlocked copy from an app where you know the password, then add that instead.'
        );
      } else {
        exclude(
          entry,
          'Damaged',
          `${err instanceof Error ? tidy(err.message) : 'The PDF could not be opened.'} It will be left out of the merge.`
        );
      }
      return;
    }

    try {
      entry.pageCount = doc.numPages;
      const info = ((await doc.getMetadata().catch(() => null))?.info ?? {}) as Record<string, unknown>;
      if (!entries.includes(entry)) return;
      if (entry.pageCount < 1) {
        exclude(entry, 'Damaged', 'pdf.js found no pages in this file, so there is nothing to merge from it.');
        return;
      }
      if (info.EncryptFilterName) {
        exclude(
          entry,
          'Encrypted',
          'This PDF opens without a password but is encrypted with an owner (permissions) password. pdf-lib, which writes the merged file, can’t decrypt it, so copying its pages would produce scrambled output. It will be left out.'
        );
        return;
      }
      const badges: { text: string; kind?: 'warn' }[] = [];
      const notes: string[] = [];
      if (info.IsSignaturesPresent) {
        badges.push({ text: 'Signed', kind: 'warn' });
        notes.push('its digital signature won’t be valid in the merged copy');
      }
      if (info.IsAcroFormPresent) {
        badges.push({ text: 'Form' });
        notes.push('form fields may stop being fillable');
      }
      if (info.IsXFAPresent) notes.push('XFA form content isn’t carried over');
      entry.state = 'ready';
      setMeta(entry, [plural(entry.pageCount, 'page'), formatBytes(entry.file.size)], badges);
      if (notes.length) {
        entry.msg.className = 'mp-msg field-hint';
        setMessage(entry, `Note: ${notes.join('; ')}.`);
      }
      entry.pagesInput.disabled = busy;
      validateSelection(entry);
      updateUi();

      try {
        const canvas = await renderThumbnail(doc, 1, THUMB_WIDTH);
        canvas.style.width = '';
        canvas.style.height = '';
        if (entries.includes(entry)) entry.thumb.replaceChildren(canvas);
        else canvas.width = 0;
      } catch {
        entry.thumb.textContent = 'PDF';
      }
    } finally {
      // pdf.js 6 has no doc.destroy(); destroying the loading task frees the
      // document and terminates the worker it started.
      await doc.loadingTask.destroy().catch(() => undefined);
    }
  }

  function enqueue(entry: Entry): void {
    reading++;
    readQueue = readQueue
      .then(() => analyse(entry))
      .catch(() => {
        if (entry.state === 'reading') exclude(entry, 'Damaged', 'This file could not be read as a PDF.');
      })
      .then(async () => {
        reading--;
        updateUi();
        await tick();
      });
  }

  // ---------- Adding, ordering, removing ----------

  async function handleFiles(files: File[]): Promise<void> {
    if (!files.length) return;
    errorEl.textContent = '';
    const skipped: string[] = [];
    let total = entries.reduce((sum, e) => sum + e.file.size, 0);
    let added = 0;
    for (const file of files) {
      const name = file.name || 'unnamed file';
      if (entries.length >= MAX_FILES) {
        skipped.push(`${name} (the list is full at ${MAX_FILES} files)`);
        continue;
      }
      if (file.size === 0) {
        skipped.push(`${name} (empty, 0 bytes)`);
        continue;
      }
      if (!(await isPdfFile(file).catch(() => false))) {
        skipped.push(`${name} (not a PDF)`);
        continue;
      }
      if (total + file.size > MAX_TOTAL_BYTES) {
        skipped.push(`${name} (would take the total past ${formatBytes(MAX_TOTAL_BYTES)})`);
        continue;
      }
      total += file.size;
      const entry = makeEntry(file);
      entries.push(entry);
      list.appendChild(entry.li);
      enqueue(entry);
      added++;
    }
    if (skipped.length) {
      errorEl.textContent = `Skipped ${plural(skipped.length, 'file')}: ${skipped.join('; ')}.`;
    }
    if (added) {
      invalidateResult();
      announce(`Added ${plural(added, 'file')}. ${entries.length} in the list.`);
    }
    renderOrder();
  }

  function renderOrder(): void {
    entries.forEach((e, i) => {
      const at = list.children[i];
      if (at !== e.li) list.insertBefore(e.li, at ?? null);
      e.pos.textContent = String(i + 1);
    });
    updateUi();
  }

  function moveTo(entry: Entry, to: number): void {
    const from = entries.indexOf(entry);
    if (from < 0 || to < 0 || to >= entries.length || to === from) return;
    entries.splice(from, 1);
    entries.splice(to, 0, entry);
    renderOrder();
    invalidateResult();
    announce(`${displayName(entry)} moved to position ${to + 1} of ${entries.length}.`);
  }

  function moveBy(entry: Entry, delta: -1 | 1): void {
    if (busy) return;
    moveTo(entry, entries.indexOf(entry) + delta);
    // Re-inserting the row drops focus; put it back on the same control, or
    // on its twin when the row has reached the end of the list.
    const preferred = delta < 0 ? entry.upBtn : entry.downBtn;
    const fallback = delta < 0 ? entry.downBtn : entry.upBtn;
    (preferred.disabled ? fallback : preferred).focus();
  }

  function removeEntry(entry: Entry): void {
    if (busy) return;
    const idx = entries.indexOf(entry);
    if (idx < 0) return;
    entries.splice(idx, 1);
    freeThumb(entry);
    entry.li.remove();
    invalidateResult();
    renderOrder();
    announce(`Removed ${displayName(entry)}. ${plural(entries.length, 'file')} left.`);
    const next = entries[idx] ?? entries[idx - 1];
    (next ? next.removeBtn : selectBtn).focus();
  }

  /** Natural order, so "scan-2.pdf" comes before "scan-10.pdf". Pressing again on a sorted list reverses it. */
  const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  function sortByName(): void {
    if (busy || entries.length < 2) return;
    const asc = [...entries].sort((a, b) => byName.compare(displayName(a), displayName(b)) || a.id - b.id);
    const alreadyAsc = asc.every((e, i) => e === entries[i]);
    const next = alreadyAsc ? asc.reverse() : asc;
    entries.splice(0, entries.length, ...next);
    renderOrder();
    invalidateResult();
    announce(`Sorted by file name, ${alreadyAsc ? 'Z to A' : 'A to Z'}.`);
  }

  function clearAll(): void {
    if (busy) return;
    for (const e of entries) freeThumb(e);
    entries.length = 0;
    list.replaceChildren();
    errorEl.textContent = '';
    invalidateResult();
    renderOrder();
    announce('List cleared.');
    selectBtn.focus();
  }

  // ---------- Drag to reorder (pointer bonus; the buttons are the main path) ----------

  function clearDropMarks(): void {
    for (const e of entries) e.li.classList.remove('mp-drop-before', 'mp-drop-after');
  }

  function dropTarget(ev: DragEvent): { entry: Entry; after: boolean } | null {
    const li = (ev.target as Element | null)?.closest?.('.mp-row') as HTMLLIElement | null;
    const entry = li ? entries.find((e) => e.li === li) : undefined;
    if (!li || !entry) return null;
    const box = li.getBoundingClientRect();
    return { entry, after: ev.clientY > box.top + box.height / 2 };
  }

  const carriesFiles = (ev: DragEvent) => Array.from(ev.dataTransfer?.types ?? []).includes('Files');

  list.addEventListener('dragover', (ev) => {
    if (dragEntry) {
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
      clearDropMarks();
      const t = dropTarget(ev);
      if (t && t.entry !== dragEntry) t.entry.li.classList.add(t.after ? 'mp-drop-after' : 'mp-drop-before');
    } else if (carriesFiles(ev)) {
      ev.preventDefault();
    }
  });

  list.addEventListener('dragleave', (ev) => {
    if (!list.contains(ev.relatedTarget as Node | null)) clearDropMarks();
  });

  list.addEventListener('drop', (ev) => {
    ev.preventDefault();
    clearDropMarks();
    if (dragEntry) {
      const t = dropTarget(ev);
      if (!t || t.entry === dragEntry) return;
      const moving = dragEntry;
      const without = entries.filter((e) => e !== moving);
      const at = without.indexOf(t.entry) + (t.after ? 1 : 0);
      moveTo(moving, at);
    } else if (ev.dataTransfer?.files.length && !busy) {
      void handleFiles(Array.from(ev.dataTransfer.files));
    }
  });

  // ---------- Merge (pdf-lib) ----------

  function outputName(): string {
    let name = filenameInput.value
      .trim()
      .replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-')
      .replace(/^\.+/, '');
    if (!name || /^\.pdf$/i.test(name)) name = 'merged';
    if (!/\.pdf$/i.test(name)) name += '.pdf';
    return name;
  }

  function annotRefs(lib: PdfLib, page: PDFPage): PDFRef[] {
    const annots = page.node.Annots();
    if (!annots) return [];
    return annots.asArray().filter((x): x is PDFRef => x instanceof lib.PDFRef);
  }

  /**
   * Copy `indices` (0-based) of `src` onto the end of `out`.
   *
   * pdf-lib's copyPages follows every reference out of a page. A link
   * annotation pointing at another page (or an annotation's /P back-pointer)
   * then drags in that page's /Parent and with it the donor's whole page tree,
   * so pages the user left out would ride along as hidden objects. We pre-seed
   * the copier's reference map so that page-tree nodes and unchosen pages
   * (and their annotations) resolve to null, and chosen pages resolve to their
   * new references, which keeps internal links between chosen pages working.
   * Falls back to plain copyPages if the copier's internals ever change; the
   * unreachable-object sweep before saving still removes most strays then.
   */
  async function copyInto(lib: PdfLib, out: PDFDocument, src: PDFDocument, indices: number[]): Promise<void> {
    const copier = lib.PDFObjectCopier.for(src.context, out.context);
    const seen = (copier as unknown as { traversedObjects?: unknown }).traversedObjects;
    if (!(seen instanceof Map)) {
      const copied = await out.copyPages(src, indices);
      for (const page of copied) out.addPage(page);
      return;
    }
    const map = seen as Map<unknown, unknown>;
    const srcPages = src.getPages();
    const chosen = new Set(indices);
    const keptAnnots = new Set<PDFRef>();
    for (const i of indices) for (const ref of annotRefs(lib, srcPages[i]!)) keptAnnots.add(ref);

    const Parent = lib.PDFName.of('Parent');
    srcPages.forEach((page, i) => {
      let parent = page.node.get(Parent);
      while (parent instanceof lib.PDFRef && !map.has(parent)) {
        map.set(parent, lib.PDFNull);
        const node = src.context.lookup(parent);
        parent = node instanceof lib.PDFDict ? node.get(Parent) : undefined;
      }
      if (!chosen.has(i)) {
        map.set(page.ref, lib.PDFNull);
        for (const ref of annotRefs(lib, page)) if (!keptAnnots.has(ref)) map.set(ref, lib.PDFNull);
      }
    });
    const newRefs = indices.map((i) => {
      const ref = out.context.nextRef();
      map.set(srcPages[i]!.ref, ref);
      return ref;
    });

    for (let k = 0; k < indices.length; k++) {
      const leaf = copier.copy(srcPages[indices[k]!]!.node);
      out.context.assign(newRefs[k]!, leaf);
      out.addPage(lib.PDFPage.of(leaf, newRefs[k]!, out));
      if (k % 25 === 24) await tick();
    }
  }

  /** Delete every indirect object the finished document no longer reaches. */
  async function sweepUnreachable(lib: PdfLib, doc: PDFDocument): Promise<number> {
    const ctx = doc.context;
    const reachable = new Set<PDFRef>();
    const stack: unknown[] = [ctx.trailerInfo.Root, ctx.trailerInfo.Info];
    let steps = 0;
    while (stack.length) {
      const obj = stack.pop();
      if (obj instanceof lib.PDFRef) {
        if (reachable.has(obj)) continue;
        reachable.add(obj);
        stack.push(ctx.lookup(obj));
      } else if (obj instanceof lib.PDFDict) {
        for (const [, value] of obj.entries()) stack.push(value);
      } else if (obj instanceof lib.PDFArray) {
        for (const value of obj.asArray()) stack.push(value);
      } else if (obj instanceof lib.PDFStream) {
        stack.push(obj.dict);
      }
      if (++steps % 5000 === 0) await tick();
    }
    let removed = 0;
    for (const [ref] of ctx.enumerateIndirectObjects()) {
      if (!reachable.has(ref)) {
        ctx.delete(ref);
        removed++;
      }
    }
    return removed;
  }

  async function merge(): Promise<void> {
    if (busy) return;
    errorEl.textContent = '';
    const included = entries.filter((e) => e.state === 'ready');
    if (reading > 0) {
      errorEl.textContent = 'Still reading some files. Wait until every row shows its page count.';
      return;
    }
    if (included.length === 0) {
      errorEl.textContent = 'There are no readable PDFs in the list to merge.';
      return;
    }
    const invalid = included.find((e) => e.selectionError);
    if (invalid) {
      errorEl.textContent = `Fix the page selection for “${displayName(invalid)}” first: ${invalid.selectionError}`;
      invalid.pagesInput.focus();
      return;
    }

    const filename = outputName();
    busy = true;
    invalidateResult();
    updateUi();
    const started = performance.now();
    try {
      const lib = await loadPdfLib();
      const out = await lib.PDFDocument.create();
      let pageTotal = 0;
      for (let i = 0; i < included.length; i++) {
        const entry = included[i]!;
        statusEl.textContent = `Merging file ${i + 1} of ${included.length}: ${displayName(entry)}…`;
        await tick();
        let src: PDFDocument;
        try {
          const bytes = await readBytes(entry.file);
          src = await lib.PDFDocument.load(bytes, { updateMetadata: false, parseSpeed: lib.ParseSpeeds.Fast });
        } catch (err) {
          // pdf-lib's error classes are ES5-transpiled, so instanceof fails on
          // them; match the message too.
          if (err instanceof lib.EncryptedPDFError || /\bis encrypted\b/i.test(String((err as Error)?.message))) {
            throw new FileProblem(entry, 'pdf-lib reports this file as encrypted and can’t rewrite it.');
          }
          throw new FileProblem(entry, 'pdf-lib couldn’t parse this file’s structure; it looks damaged.');
        }
        const count = src.getPageCount();
        const wanted = entry.selection ?? Array.from({ length: count }, (_, p) => p + 1);
        const tooFar = wanted.find((p) => p > count);
        if (count === 0 || tooFar !== undefined) {
          throw new FileProblem(
            entry,
            `pdf-lib found ${plural(count, 'page')} where pdf.js counted ${entry.pageCount}, so the file looks damaged.`
          );
        }
        try {
          await copyInto(lib, out, src, wanted.map((p) => p - 1));
        } catch {
          throw new FileProblem(entry, 'Copying pages from this file failed; part of its structure looks damaged.');
        }
        pageTotal += wanted.length;
        await tick();
      }

      statusEl.textContent = `Writing ${filename} (${plural(pageTotal, 'page')})…`;
      await tick();
      await sweepUnreachable(lib, out);
      const bytes = await out.save({
        addDefaultPage: false,
        updateFieldAppearances: false,
        objectsPerTick: 200,
      });
      const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
      downloadBlob(blob, filename);
      const ms = performance.now() - started;
      const took = ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`;
      statSize.textContent = formatBytes(blob.size);
      statusEl.textContent =
        `Merged ${plural(included.length, 'file')} into ${filename}: ${plural(pageTotal, 'page')}, ` +
        `${formatBytes(blob.size)}, in ${took}. The download has started.`;
      showToast(`Saved ${filename}`);
    } catch (err) {
      if (err instanceof FileProblem) {
        exclude(err.entry, 'Excluded', `${err.message} It has been left out.`);
        errorEl.textContent = `“${displayName(err.entry)}” couldn’t be merged and has been left out. Press Merge PDFs again to combine the rest, or remove it.`;
        statusEl.textContent = 'Merge stopped. Nothing was downloaded.';
      } else {
        errorEl.textContent =
          'The merge failed before the file was written. If the files are very large, the tab may have run out of memory, so try fewer or smaller files.';
        statusEl.textContent = 'Merge stopped. Nothing was downloaded.';
      }
    } finally {
      busy = false;
      updateUi();
    }
  }

  // ---------- UI state ----------

  function announce(text: string): void {
    announceEl.textContent = text;
  }

  /** Any change to the list or selections makes the last merged size stale. */
  function invalidateResult(): void {
    statSize.textContent = '–';
  }

  function updateUi(): void {
    const ready = entries.filter((e) => e.state === 'ready');
    const hasInvalid = ready.some((e) => e.selectionError);
    entries.forEach((e, i) => {
      e.upBtn.disabled = busy || i === 0;
      e.downBtn.disabled = busy || i === entries.length - 1;
      e.removeBtn.disabled = busy;
      e.pagesInput.disabled = busy || e.state !== 'ready';
    });
    emptyNote.hidden = entries.length > 0;
    dropzone.classList.toggle('mp-compact', entries.length > 0);
    dropTitle.textContent = entries.length ? 'or drop more here' : 'or drop them here';
    selectBtn.textContent = entries.length ? 'Add more PDFs' : 'Select PDF files';
    selectBtn.disabled = busy;
    clearBtn.disabled = busy || entries.length === 0;
    sortBtn.disabled = busy || entries.length < 2;
    mergeBtn.disabled = busy || reading > 0 || ready.length === 0;
    mergeBtn.textContent = busy ? 'Merging…' : 'Merge PDFs';
    root!.setAttribute('aria-busy', busy ? 'true' : 'false');

    statFiles.textContent = ready.length ? String(ready.length) : '–';
    const pages = ready.reduce((sum, e) => sum + (e.selectionError ? 0 : pagesFor(e)), 0);
    statPages.textContent = ready.length ? pages.toLocaleString() : '–';

    if (busy) return;
    if (reading > 0) {
      statusEl.textContent = `Reading ${plural(reading, 'file')}…`;
    } else if (statSize.textContent === '–') {
      const excluded = entries.length - ready.length;
      if (entries.length === 0) statusEl.textContent = 'Add two or more PDFs, set the order, then press Merge PDFs.';
      else if (ready.length === 0) statusEl.textContent = 'None of the files in the list can be merged.';
      else
        statusEl.textContent =
          `Ready: ${plural(ready.length, 'file')}, ${plural(pages, 'page')}` +
          (excluded ? ` (${excluded} left out)` : '') +
          (hasInvalid ? '. Fix the highlighted page selection first.' : '.');
    }
  }

  // ---------- Wiring ----------

  wireDropzone(
    dropzone,
    (files) => {
      if (!busy) void handleFiles(files);
    },
    'application/pdf,.pdf'
  );
  clearBtn.addEventListener('click', clearAll);
  sortBtn.addEventListener('click', sortByName);
  // The button sits inside the drop zone, whose own click opens the picker.
  // Stop its Enter/Space keydown reaching the zone's key handler, or the
  // picker would be asked to open twice.
  selectBtn.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') ev.stopPropagation();
  });
  mergeBtn.addEventListener('click', () => void merge());
  filenameInput.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !mergeBtn.disabled) void merge();
  });

  updateUi();
}
