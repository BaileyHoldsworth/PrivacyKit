import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PDFDocument, PDFField, PDFFont, PDFForm, PDFOperator, PDFPage, PDFRef, PDFTextField } from 'pdf-lib';
import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { openForEditing, openPdf, PdfPasswordError, readBytes, renderPage, sweepUnreachable, withSuffix, type PdfLib } from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="fill-pdf-form"]');

type Kind = 'text' | 'multiline' | 'checkbox' | 'radio' | 'dropdown' | 'combo' | 'list';
type Value = string | string[] | boolean;

interface Spot {
  page: number;
  rect: [number, number, number, number];
}

interface FieldInfo {
  /** Position in pdf-lib's getFields() list, stable for the same bytes. */
  index: number;
  name: string;
  label: string;
  kind: Kind;
  readOnly: boolean;
  required: boolean;
  options: string[];
  multi: boolean;
  maxLength?: number;
  password: boolean;
  initial: Value;
  spots: Spot[];
  page: number;
  wrap?: HTMLElement;
  error?: HTMLElement;
}

/**
 * Flatten every field: paint each visible widget's normal appearance into its
 * page, then remove the widgets and the AcroForm. Unlike pdf-lib's own
 * flatten(), widgets with no appearance (an unsigned signature box, say) are
 * skipped instead of aborting, and each appearance is placed with the
 * BBox/Matrix-to-Rect mapping of ISO 32000-1, 12.5.5.
 */
function flattenForm(l: PdfLib, doc: PDFDocument, form: PDFForm): void {
  const { PDFName, PDFDict, PDFArray, PDFNumber, PDFRef: Ref, PDFStream } = l;
  form.updateFieldAppearances();
  const pages = doc.getPages();
  const pageOfAnnot = new Map<PDFRef, PDFPage>();
  for (const p of pages) for (const r of p.node.Annots()?.asArray() ?? []) if (r instanceof Ref) pageOfAnnot.set(r, p);
  const pageByRef = new Map(pages.map((p) => [p.ref, p] as const));
  const nums = (v: unknown): number[] | null =>
    v instanceof PDFArray ? v.asArray().map((x) => (x instanceof PDFNumber ? x.asNumber() : NaN)) : null;
  const ops = new Map<PDFPage, PDFOperator[]>();
  const widgetRefs = new Set<PDFRef>();

  for (const field of form.getFields()) {
    for (const widget of field.acroField.getWidgets()) {
      const wref = doc.context.getObjectRef(widget.dict);
      if (wref) widgetRefs.add(wref);
      let page = wref ? pageOfAnnot.get(wref) : undefined;
      if (!page) {
        const p = widget.dict.get(PDFName.of('P'));
        if (p instanceof Ref) page = pageByRef.get(p);
      }
      const flags = widget.dict.lookup(PDFName.of('F'));
      const f = flags instanceof PDFNumber ? flags.asNumber() : 0;
      if (!page || f & 2 || f & 32) continue; // Hidden or NoView
      const ap = widget.dict.lookup(PDFName.of('AP'));
      if (!(ap instanceof PDFDict)) continue;
      let entry = ap.get(PDFName.of('N'));
      let obj = entry instanceof Ref ? doc.context.lookup(entry) : entry;
      if (obj instanceof PDFDict) {
        const state = widget.dict.lookup(PDFName.of('AS'));
        if (!(state instanceof PDFName)) continue;
        entry = obj.get(state);
        obj = entry instanceof Ref ? doc.context.lookup(entry) : entry;
      }
      if (!(obj instanceof PDFStream)) continue;
      const ref = entry instanceof Ref ? entry : doc.context.register(obj);
      const r = nums(widget.dict.lookup(PDFName.of('Rect')));
      if (!r || r.length < 4 || r.some((n) => !Number.isFinite(n))) continue;
      const rx = Math.min(r[0]!, r[2]!);
      const ry = Math.min(r[1]!, r[3]!);
      const rw = Math.abs(r[2]! - r[0]!);
      const rh = Math.abs(r[3]! - r[1]!);
      const bb = nums(obj.dict.lookup(PDFName.of('BBox'))) ?? [0, 0, rw, rh];
      const m = nums(obj.dict.lookup(PDFName.of('Matrix'))) ?? [1, 0, 0, 1, 0, 0];
      if (bb.length < 4 || m.length < 6 || [...bb, ...m].some((n) => !Number.isFinite(n))) continue;
      const [a, b, c, d, e, g] = m as [number, number, number, number, number, number];
      const pts = [
        [bb[0]!, bb[1]!],
        [bb[2]!, bb[1]!],
        [bb[0]!, bb[3]!],
        [bb[2]!, bb[3]!],
      ].map(([x, y]) => [a * x! + c * y! + e, b * x! + d * y! + g] as const);
      const tx = pts.map((p) => p[0]);
      const ty = pts.map((p) => p[1]);
      const tx1 = Math.min(...tx);
      const ty1 = Math.min(...ty);
      const tw = Math.max(...tx) - tx1;
      const th = Math.max(...ty) - ty1;
      const sx = tw > 0 ? rw / tw : 1;
      const sy = th > 0 ? rh / th : 1;
      const key = page.node.newXObject('FlatWidget', ref);
      const list = ops.get(page) ?? [];
      list.push(
        l.pushGraphicsState(),
        l.concatTransformationMatrix(sx, 0, 0, sy, rx - tx1 * sx, ry - ty1 * sy),
        l.drawObject(key),
        l.popGraphicsState()
      );
      ops.set(page, list);
    }
  }

  for (const [page, list] of ops) {
    const start = doc.context.register(doc.context.contentStream([l.pushGraphicsState()]));
    const end = doc.context.register(doc.context.contentStream([l.popGraphicsState()]));
    const added = doc.context.register(doc.context.contentStream(list));
    if (page.node.wrapContentStreams(start, end)) page.node.addContentStream(added);
    else page.node.set(PDFName.of('Contents'), doc.context.obj([added]));
  }
  for (const p of pages) {
    const annots = p.node.Annots();
    if (!annots) continue;
    for (let i = annots.size() - 1; i >= 0; i--) {
      const r = annots.get(i);
      if (r instanceof Ref && widgetRefs.has(r)) annots.remove(i);
    }
    if (annots.size() === 0) p.node.delete(PDFName.of('Annots'));
  }
  doc.catalog.delete(PDFName.of('AcroForm'));
}

if (root) {
  const PREVIEW_CSS_WIDTH = 620;
  const AUTO_PREVIEW_MAX_BYTES = 4 * 1024 * 1024;

  const dropzone = $('#fpf-dropzone', root)!;
  const dropTitle = $('#fpf-drop-title', root)!;
  const statName = $('#fpf-stat-name', root)!;
  const statPages = $('#fpf-stat-pages', root)!;
  const statFields = $('#fpf-stat-fields', root)!;
  const errorEl = $('#fpf-error', root)!;
  const noteEl = $('#fpf-note', root)!;
  const formEl = $('#fpf-form', root)!;
  const emptyEl = formEl.querySelector('.fpf-empty')!;
  const resetBtn = $<HTMLButtonElement>('#fpf-reset', root)!;
  const prevBtn = $<HTMLButtonElement>('#fpf-prev', root)!;
  const nextBtn = $<HTMLButtonElement>('#fpf-next', root)!;
  const pageLabel = $('#fpf-page-label', root)!;
  const preview = $('#fpf-preview', root)!;
  const previewEmpty = preview.querySelector('.fpf-preview-empty')!;
  const refreshBtn = $<HTMLButtonElement>('#fpf-refresh', root)!;
  const flattenBox = $<HTMLInputElement>('#fpf-flatten', root)!;
  const saveBtn = $<HTMLButtonElement>('#fpf-save', root)!;
  const clearBtn = $<HTMLButtonElement>('#fpf-clear', root)!;
  const statusEl = $('#fpf-status', root)!;
  const IDLE_STATUS = statusEl.textContent?.trim() ?? '';

  let gen = 0;
  let renderGen = 0;
  let busy = false;
  let lib: PdfLib | null = null;
  let bytes: Uint8Array | null = null;
  let fileName = '';
  let pageCount = 0;
  let fields: FieldInfo[] = [];
  let helv: PDFFont | null = null;
  /** The pdf.js document the preview draws from: the original, or the latest filled copy. */
  let shown: PDFDocumentProxy | null = null;
  let original: PDFDocumentProxy | null = null;
  let currentPage = 1;
  let activeField: FieldInfo | null = null;
  let previewTimer: ReturnType<typeof setTimeout> | undefined;

  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

  // ---------- Reading the form ----------

  function prettify(name: string): string {
    const last = name.split('.').filter(Boolean).pop() ?? name;
    const words = last
      .replace(/\[\d+\]$/, '')
      .replace(/([a-z])([A-Z])/g, (_m, a: string, b: string) => `${a} ${b.toLowerCase()}`)
      .replace(/[_-]+/g, ' ')
      .trim();
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : name;
  }

  /** A text field's value; a rich-text field with no plain value reads as empty. */
  function textOf(field: { getText(): string | undefined }): string {
    try {
      return field.getText() ?? '';
    } catch {
      return '';
    }
  }

  function describeFields(doc: PDFDocument, l: PdfLib): { list: FieldInfo[]; signatures: number; buttons: number } {
    const { PDFName, PDFString, PDFHexString, PDFRef } = l;
    // Map every annotation reference to its page so each widget knows where it sits.
    const pageOf = new Map<unknown, number>();
    doc.getPages().forEach((page, i) => {
      const annots = page.node.Annots();
      if (!annots) return;
      for (const ref of annots.asArray()) if (ref instanceof PDFRef) pageOf.set(ref, i);
    });
    const pageIndexByRef = new Map(doc.getPages().map((p, i) => [p.ref, i] as const));

    const form = doc.getForm();
    const list: FieldInfo[] = [];
    let signatures = 0;
    let buttons = 0;
    form.getFields().forEach((field: PDFField, index) => {
      if (field instanceof l.PDFSignature) {
        signatures++;
        return;
      }
      if (field instanceof l.PDFButton) {
        buttons++;
        return;
      }
      const spots: Spot[] = [];
      for (const widget of field.acroField.getWidgets()) {
        const ref = doc.context.getObjectRef(widget.dict);
        let page = ref ? pageOf.get(ref) : undefined;
        if (page === undefined) {
          const p = widget.dict.get(PDFName.of('P'));
          if (p instanceof PDFRef) page = pageIndexByRef.get(p);
        }
        const r = widget.getRectangle();
        spots.push({ page: page ?? 0, rect: [r.x, r.y, r.x + r.width, r.y + r.height] });
      }
      const tu = field.acroField.dict.lookup(PDFName.of('TU'));
      const tooltip = tu instanceof PDFString || tu instanceof PDFHexString ? tu.decodeText().trim() : '';
      const name = field.getName();
      const base = {
        index,
        name,
        label: tooltip || prettify(name),
        readOnly: field.isReadOnly(),
        required: field.isRequired(),
        options: [] as string[],
        multi: false,
        password: false,
        spots,
        page: spots[0]?.page ?? 0,
      };
      try {
        if (field instanceof l.PDFTextField) {
          list.push({
            ...base,
            kind: field.isMultiline() ? 'multiline' : 'text',
            maxLength: field.getMaxLength(),
            password: field.isPassword(),
            initial: textOf(field),
          });
        } else if (field instanceof l.PDFCheckBox) {
          list.push({ ...base, kind: 'checkbox', initial: field.isChecked() });
        } else if (field instanceof l.PDFRadioGroup) {
          list.push({ ...base, kind: 'radio', options: field.getOptions(), initial: field.getSelected() ?? '' });
        } else if (field instanceof l.PDFDropdown) {
          const editable = field.isEditable();
          list.push({
            ...base,
            kind: editable ? 'combo' : 'dropdown',
            options: field.getOptions(),
            initial: field.getSelected()[0] ?? '',
          });
        } else if (field instanceof l.PDFOptionList) {
          list.push({
            ...base,
            kind: 'list',
            options: field.getOptions(),
            multi: field.isMultiselect(),
            initial: field.getSelected(),
          });
        }
      } catch {
        /* a field pdf-lib can't read is left out rather than breaking the form */
      }
    });
    list.sort((a, b) => {
      if (a.page !== b.page) return a.page - b.page;
      const ay = a.spots[0]?.rect[3] ?? 0;
      const by = b.spots[0]?.rect[3] ?? 0;
      if (Math.abs(ay - by) > 4) return by - ay;
      return (a.spots[0]?.rect[0] ?? 0) - (b.spots[0]?.rect[0] ?? 0);
    });
    return { list, signatures, buttons };
  }

  // ---------- Building the HTML form ----------

  function inputId(f: FieldInfo, suffix = ''): string {
    return `fpf-f-${f.index}${suffix}`;
  }

  function buildField(f: FieldInfo): HTMLElement {
    const flags = [f.required ? 'required' : '', f.readOnly ? 'read-only' : ''].filter(Boolean).join(', ');
    const labelText = f.label + (flags ? ` (${flags})` : '');
    const hint = document.createElement('span');
    hint.className = 'field-hint fpf-name';
    hint.id = inputId(f, '-hint');
    hint.textContent = f.name + (f.maxLength ? ` · up to ${f.maxLength} characters` : '');
    const error = document.createElement('p');
    error.className = 'field-error';
    error.id = inputId(f, '-error');
    error.setAttribute('aria-live', 'polite');
    f.error = error;
    const describedBy = `${hint.id} ${error.id}`;

    if (f.kind === 'checkbox') {
      const wrap = document.createElement('div');
      wrap.className = 'field fpf-field';
      const row = document.createElement('label');
      row.className = 'checkbox-row';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.id = inputId(f);
      box.checked = f.initial === true;
      box.disabled = f.readOnly;
      box.setAttribute('aria-describedby', describedBy);
      row.append(box, ` ${labelText}`);
      wrap.append(row, hint, error);
      return wrap;
    }

    if (f.kind === 'radio') {
      const set = document.createElement('fieldset');
      set.className = 'fpf-field';
      set.setAttribute('aria-describedby', describedBy);
      const legend = document.createElement('legend');
      legend.textContent = labelText;
      const choices = document.createElement('div');
      choices.className = 'fpf-choices';
      const opts = [...f.options, ''];
      opts.forEach((opt, k) => {
        const row = document.createElement('label');
        row.className = 'checkbox-row';
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = inputId(f);
        radio.value = opt;
        radio.id = inputId(f, `-${k}`);
        radio.checked = f.initial === opt;
        radio.disabled = f.readOnly;
        row.append(radio, ` ${opt || 'No answer'}`);
        choices.append(row);
      });
      set.append(legend, choices, hint, error);
      return set;
    }

    const wrap = document.createElement('div');
    wrap.className = 'field fpf-field';
    const label = document.createElement('label');
    label.htmlFor = inputId(f);
    label.textContent = labelText;
    let control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

    if (f.kind === 'text' || f.kind === 'combo') {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'pane';
      input.value = String(f.initial ?? '');
      input.autocomplete = 'off';
      if (f.maxLength) input.maxLength = f.maxLength;
      if (f.kind === 'combo' && f.options.length) {
        const dl = document.createElement('datalist');
        dl.id = inputId(f, '-options');
        for (const o of f.options) {
          const opt = document.createElement('option');
          opt.value = o;
          dl.append(opt);
        }
        input.setAttribute('list', dl.id);
        wrap.append(dl);
      }
      control = input;
    } else if (f.kind === 'multiline') {
      const ta = document.createElement('textarea');
      ta.className = 'pane';
      ta.rows = 3;
      ta.value = String(f.initial ?? '');
      if (f.maxLength) ta.maxLength = f.maxLength;
      control = ta;
    } else {
      const sel = document.createElement('select');
      sel.className = 'select';
      if (f.kind === 'list') {
        sel.multiple = f.multi;
        sel.size = Math.min(Math.max(f.options.length, 2), 6);
      } else {
        const none = document.createElement('option');
        none.value = '';
        none.textContent = 'No answer';
        sel.append(none);
      }
      const chosen = Array.isArray(f.initial) ? f.initial : [String(f.initial ?? '')];
      for (const o of f.options) {
        const opt = document.createElement('option');
        opt.value = o;
        opt.textContent = o;
        opt.selected = chosen.includes(o);
        sel.append(opt);
      }
      if (f.kind === 'dropdown' && !chosen[0]) sel.value = '';
      control = sel;
    }
    control.id = inputId(f);
    control.disabled = f.readOnly;
    control.setAttribute('aria-describedby', describedBy);
    if (f.required) control.setAttribute('aria-required', 'true');
    wrap.prepend(label);
    wrap.append(control, hint, error);
    return wrap;
  }

  function renderForm(): void {
    formEl.replaceChildren();
    if (!fields.length) {
      formEl.append(emptyEl);
      return;
    }
    const byPage = new Map<number, FieldInfo[]>();
    for (const f of fields) {
      const arr = byPage.get(f.page) ?? [];
      arr.push(f);
      byPage.set(f.page, arr);
    }
    for (const [page, group] of byPage) {
      const set = document.createElement('fieldset');
      set.className = 'fpf-page';
      const legend = document.createElement('legend');
      legend.textContent = `Page ${page + 1}`;
      set.append(legend);
      for (const f of group) {
        const el = buildField(f);
        el.dataset.idx = String(f.index);
        f.wrap = el;
        set.append(el);
      }
      formEl.append(set);
    }
  }

  /** The current answer in the HTML form for one field. */
  function valueOf(f: FieldInfo): Value {
    if (f.kind === 'checkbox') return ($<HTMLInputElement>(`#${inputId(f)}`, root!)?.checked ?? false) as boolean;
    if (f.kind === 'radio') {
      const on = f.wrap?.querySelector<HTMLInputElement>('input[type=radio]:checked');
      return on ? on.value : '';
    }
    const el = $<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`#${inputId(f)}`, root!);
    if (!el) return f.initial;
    if (el instanceof HTMLSelectElement && el.multiple) return Array.from(el.selectedOptions).map((o) => o.value);
    if (el instanceof HTMLSelectElement && f.kind === 'list') return el.value ? [el.value] : [];
    return el.value;
  }

  const same = (a: Value, b: Value) =>
    Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b;

  function changedFields(): FieldInfo[] {
    return fields.filter((f) => !f.readOnly && !same(valueOf(f), f.initial));
  }

  /** First character Helvetica (WinAnsi) can't draw, or null. */
  function badChar(text: string): string | null {
    if (!helv || !text) return null;
    try {
      helv.encodeText(text.replace(/[\r\n\t]/g, ' '));
      return null;
    } catch {
      for (const ch of text) {
        if (/[\r\n\t]/.test(ch)) continue;
        try {
          helv.encodeText(ch);
        } catch {
          return ch;
        }
      }
      return null;
    }
  }

  /** Check every text answer; returns the number of fields with a problem. */
  function validate(): number {
    let bad = 0;
    for (const f of fields) {
      if (!f.error) continue;
      f.error.textContent = '';
      const control = $(`#${inputId(f)}`, root!);
      control?.removeAttribute('aria-invalid');
      if (f.readOnly) continue;
      const v = valueOf(f);
      const texts = typeof v === 'string' ? [v] : Array.isArray(v) ? v : [];
      for (const t of texts) {
        const ch = badChar(t);
        if (ch) {
          f.error.textContent = `“${ch}” can’t be drawn in this form: filled values use Helvetica, which covers Western European characters only.`;
          control?.setAttribute('aria-invalid', 'true');
          bad++;
          break;
        }
      }
    }
    return bad;
  }

  // ---------- Preview ----------

  let sheetEl: HTMLElement | null = null;
  let sheetView: { width: number; height: number; convertToViewportPoint(x: number, y: number): number[] } | null = null;
  let renderedDoc: PDFDocumentProxy | null = null;
  let renderedPage = 0;

  /** Outline the focused field's widgets on the page currently drawn. */
  function drawHighlights(): void {
    if (!sheetEl || !sheetView) return;
    for (const old of sheetEl.querySelectorAll('.fpf-hit')) old.remove();
    const base = sheetView;
    if (activeField) {
      for (const spot of activeField.spots) {
        if (spot.page !== renderedPage - 1) continue;
        const [x1, y1] = base.convertToViewportPoint(spot.rect[0], spot.rect[1]) as [number, number];
        const [x2, y2] = base.convertToViewportPoint(spot.rect[2], spot.rect[3]) as [number, number];
        const hit = document.createElement('span');
        hit.className = 'fpf-hit';
        hit.style.left = `${(Math.min(x1, x2) / base.width) * 100}%`;
        hit.style.top = `${(Math.min(y1, y2) / base.height) * 100}%`;
        hit.style.width = `${(Math.abs(x2 - x1) / base.width) * 100}%`;
        hit.style.height = `${(Math.abs(y2 - y1) / base.height) * 100}%`;
        sheetEl.append(hit);
      }
    }
    preview.setAttribute(
      'aria-label',
      `Page ${renderedPage} of ${renderedDoc?.numPages ?? pageCount}` +
        (renderedDoc === original ? ', as originally saved.' : ', with your answers filled in.') +
        (activeField && activeField.spots.some((s) => s.page === renderedPage - 1) ? ` The field “${activeField.label}” is outlined.` : '')
    );
  }

  async function drawPreview(): Promise<void> {
    const doc = shown;
    if (!doc) return;
    currentPage = Math.min(Math.max(1, currentPage), doc.numPages);
    pageLabel.textContent = `Page ${currentPage} of ${doc.numPages}`;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= doc.numPages;
    if (sheetEl && renderedDoc === doc && renderedPage === currentPage) {
      drawHighlights();
      return;
    }
    const my = ++renderGen;
    try {
      const page = await doc.getPage(currentPage);
      const base = page.getViewport({ scale: 1 });
      const width = Math.min(PREVIEW_CSS_WIDTH, preview.clientWidth || PREVIEW_CSS_WIDTH);
      const scale = (width * Math.min(2, window.devicePixelRatio || 1)) / base.width;
      const canvas = await renderPage(page, scale, { maxPixels: 6_000_000 });
      page.cleanup();
      if (my !== renderGen) return;
      const sheet = document.createElement('div');
      sheet.className = 'fpf-sheet';
      sheet.append(canvas);
      preview.replaceChildren(sheet);
      sheetEl = sheet;
      sheetView = base;
      renderedDoc = doc;
      renderedPage = currentPage;
      drawHighlights();
    } catch {
      if (my !== renderGen) return;
      sheetEl = null;
      renderedDoc = null;
      preview.replaceChildren(previewEmpty);
      previewEmpty.textContent = 'This page couldn’t be drawn, but its fields can still be filled.';
    }
  }

  function setShown(doc: PDFDocumentProxy | null): void {
    if (shown && shown !== original && shown !== doc) void shown.loadingTask.destroy();
    shown = doc;
  }

  async function refreshPreview(): Promise<void> {
    if (!bytes || busy) return;
    const my = gen;
    if (validate() > 0) {
      statusEl.textContent = 'Fix the highlighted characters before previewing.';
      return;
    }
    if (!changedFields().length) {
      setShown(original);
      void drawPreview();
      return;
    }
    try {
      const out = await build(false);
      if (my !== gen) return;
      const doc = await openPdf(out);
      if (my !== gen) {
        void doc.loadingTask.destroy();
        return;
      }
      setShown(doc);
      void drawPreview();
    } catch {
      /* the preview is best-effort; saving reports real errors */
    }
  }

  function schedulePreview(): void {
    clearTimeout(previewTimer);
    if (!bytes || bytes.length > AUTO_PREVIEW_MAX_BYTES) return;
    previewTimer = setTimeout(() => void refreshPreview(), 700);
  }

  // ---------- Filling ----------

  /**
   * pdf-lib's auto-size for multiline fields (a /DA size of 0) picks sizes far
   * too large once lines wrap, so choose the largest size from 12 pt down that
   * fits the box, as Acrobat does, and write it into the field.
   */
  function fitMultiline(l: PdfLib, field: PDFTextField, text: string): void {
    if (!helv) return;
    const tf = /(\/[^\0\t\n\f\r ]+[\0\t\n\f\r ]+)(\d*\.\d+|\d+)([\0\t\n\f\r ]+Tf)/;
    const sizeIn = (da: string | undefined) => {
      const m = da ? tf.exec(da) : null;
      return m ? Number(m[2]) : undefined;
    };
    const widgets = field.acroField.getWidgets();
    const widget = widgets[0];
    if (!widget) return;
    // pdf-lib reads the widget's /DA first and falls back to the field's.
    const current = sizeIn(widget.getDefaultAppearance()) ?? sizeIn(field.acroField.getDefaultAppearance());
    if (current && current > 0) return;
    const r = widget.getRectangle();
    const bounds = { x: 0, y: 0, width: Math.max(1, Math.abs(r.width) - 6), height: Math.max(1, Math.abs(r.height) - 6) };
    let size = 12;
    for (; size > 4; size -= 0.5) {
      const out = l.layoutMultilineText(text, { alignment: l.TextAlignment.Left, fontSize: size, font: helv, bounds });
      if (out.lines.length * out.lineHeight <= bounds.height) break;
    }
    field.setFontSize(size);
    for (const w of widgets) {
      const da = w.getDefaultAppearance();
      if (da && tf.test(da)) w.setDefaultAppearance(da.replace(tf, `$1${size}$3`));
    }
  }

  async function build(flatten: boolean): Promise<Uint8Array> {
    if (!lib || !bytes) throw new Error('nothing loaded');
    const doc = await lib.PDFDocument.load(bytes, { updateMetadata: false });
    const acro = doc.catalog.getAcroForm();
    // pdf-lib can't keep an XFA copy in step with new answers, so drop it.
    acro?.dict.delete(lib.PDFName.of('XFA'));
    const form = doc.getForm();
    const all = form.getFields();
    for (const f of changedFields()) {
      const field = all[f.index];
      if (!field || field.getName() !== f.name) continue;
      const v = valueOf(f);
      if (field instanceof lib.PDFTextField) {
        if (field.isRichFormatted()) field.disableRichFormatting();
        const text = typeof v === 'string' && v ? v : undefined;
        if (text && field.isMultiline()) fitMultiline(lib, field, text);
        field.setText(text);
      }
      else if (field instanceof lib.PDFCheckBox) {
        if (v === true) field.check();
        else field.uncheck();
      } else if (field instanceof lib.PDFRadioGroup) {
        if (typeof v === 'string' && v) field.select(v);
        else field.clear();
      } else if (field instanceof lib.PDFDropdown) {
        if (typeof v === 'string' && v) field.select(v);
        else field.clear();
      } else if (field instanceof lib.PDFOptionList) {
        const list = Array.isArray(v) ? v : [];
        if (list.length) field.select(list);
        else field.clear();
      }
    }
    if (flatten) {
      flattenForm(lib, doc, form);
      await sweepUnreachable(lib, doc);
    }
    return doc.save({ updateFieldAppearances: !flatten, objectsPerTick: 100 });
  }

  async function save(): Promise<void> {
    if (!bytes || busy || !fields.length) return;
    const my = gen;
    errorEl.textContent = '';
    const bad = validate();
    if (bad) {
      statusEl.textContent = `${plural(bad, 'field')} ${bad === 1 ? 'has' : 'have'} characters the form’s font can’t draw. Nothing was downloaded.`;
      const first = fields.find((f) => f.error?.textContent);
      if (first) $(`#${inputId(first)}`, root!)?.focus();
      return;
    }
    const flatten = flattenBox.checked;
    const changed = changedFields();
    const missing = fields.filter((f) => f.required && !f.readOnly && isEmpty(valueOf(f)));
    busy = true;
    refresh();
    statusEl.textContent = flatten ? 'Filling and flattening the form…' : 'Filling the form…';
    try {
      const out = await build(flatten);
      if (my !== gen) return;
      const name = withSuffix(fileName, flatten ? '-filled-flat' : '-filled');
      downloadBlob(new Blob([out as BlobPart], { type: 'application/pdf' }), name);
      showToast(`Saved ${name}`);
      statusEl.textContent =
        `Saved ${name} (${formatBytes(out.length)}): ${plural(changed.length, 'answer')} changed` +
        (flatten ? ', and every field flattened into the page.' : ', fields still editable.') +
        (missing.length ? ` Still empty but marked required: ${missing.map((f) => f.label).join(', ')}.` : '');
      try {
        const doc = await openPdf(out);
        if (my !== gen) {
          void doc.loadingTask.destroy();
          return;
        }
        setShown(doc);
        void drawPreview();
      } catch {
        /* preview only */
      }
    } catch (err) {
      if (my !== gen) return;
      const msg = err instanceof Error ? err.message : '';
      errorEl.textContent = /WinAnsi/.test(msg)
        ? 'One of the answers uses a character the form’s font can’t draw. Remove it and try again.'
        : flatten
          ? 'Flattening this form failed: one of its fields has no drawable appearance pdf-lib can use. Saving without flattening usually works.'
          : 'Filling this form failed. Its field structure may be damaged in a way pdf-lib can’t write; re-saving it from a PDF reader first often helps.';
      statusEl.textContent = 'Nothing was downloaded.';
    } finally {
      if (my === gen) {
        busy = false;
        refresh();
      }
    }
  }

  const isEmpty = (v: Value) => (Array.isArray(v) ? v.length === 0 : v === '' || v === false);

  // ---------- State ----------

  function refresh(): void {
    const loaded = bytes !== null;
    saveBtn.disabled = busy || !loaded || fields.length === 0;
    saveBtn.textContent = busy ? 'Working…' : 'Fill and download';
    refreshBtn.disabled = busy || !loaded || fields.length === 0;
    resetBtn.disabled = busy || !loaded || fields.length === 0;
    flattenBox.disabled = busy;
    clearBtn.disabled = busy || (!loaded && !errorEl.textContent);
    dropzone.classList.toggle('is-compact', loaded);
    dropTitle.textContent = loaded ? 'Open a different PDF: drop it here or click' : 'Drop a PDF form here or click to browse';
  }

  function note(text: string): void {
    noteEl.textContent = text;
    noteEl.hidden = !text;
  }

  function reset(): void {
    gen++;
    renderGen++;
    clearTimeout(previewTimer);
    setShown(null);
    if (original) void original.loadingTask.destroy();
    original = null;
    lib = null;
    bytes = null;
    helv = null;
    fields = [];
    fileName = '';
    pageCount = 0;
    currentPage = 1;
    activeField = null;
    statName.textContent = '–';
    statPages.textContent = '–';
    statFields.textContent = '–';
    errorEl.textContent = '';
    note('');
    renderForm();
    preview.replaceChildren(previewEmpty);
    sheetEl = null;
    sheetView = null;
    renderedDoc = null;
    renderedPage = 0;
    previewEmpty.textContent = 'The first page of your form shows here.';
    preview.setAttribute('aria-label', 'Page preview. Open a PDF form to see its first page.');
    pageLabel.textContent = 'Page – of –';
    prevBtn.disabled = true;
    nextBtn.disabled = true;
    statusEl.textContent = IDLE_STATUS;
  }

  async function loadFile(file: File): Promise<void> {
    reset();
    const my = gen;
    statusEl.textContent = `Reading ${file.name || 'the file'}…`;
    refresh();
    let opened;
    try {
      opened = await openForEditing(file);
    } catch (err) {
      if (my !== gen) return;
      errorEl.textContent =
        err instanceof PdfPasswordError
          ? 'This PDF needs a password to open. Make an unprotected copy with Unlock PDF first, then fill that copy here.'
          : err instanceof Error && /encrypted/.test(err.message)
            ? `${err.message} Unlock PDF can remove the restriction first.`
            : err instanceof Error
              ? err.message
              : 'The PDF could not be opened.';
      statusEl.textContent = 'Nothing was opened.';
      refresh();
      return;
    }
    if (my !== gen) {
      if (opened.view) void opened.view.loadingTask.destroy();
      return;
    }
    try {
      bytes = await readBytes(file);
    } catch {
      if (opened.view) void opened.view.loadingTask.destroy();
      errorEl.textContent = 'The file couldn’t be read from disk. Try choosing it again.';
      refresh();
      return;
    }
    lib = opened.lib;
    original = opened.view;
    shown = original;
    fileName = file.name || 'form.pdf';
    pageCount = opened.pageCount;
    statName.textContent = fileName;
    statPages.textContent = String(pageCount);

    const doc = opened.doc;
    const acro = doc.catalog.getAcroForm();
    const hasXfa = !!acro?.dict.has(lib.PDFName.of('XFA'));
    acro?.dict.delete(lib.PDFName.of('XFA'));
    let signatures = 0;
    let buttons = 0;
    try {
      helv = await doc.embedFont(lib.StandardFonts.Helvetica);
      const found = describeFields(doc, lib);
      fields = found.list;
      signatures = found.signatures;
      buttons = found.buttons;
    } catch {
      fields = [];
      errorEl.textContent = 'The form’s field list couldn’t be read. It may be damaged; re-saving it from a PDF reader first often helps.';
    }
    if (my !== gen) return;
    const fillable = fields.filter((f) => !f.readOnly).length;
    statFields.textContent = String(fillable);
    renderForm();

    const notes: string[] = [];
    if (!fields.length && hasXfa) {
      notes.push(
        'This is an XFA form, built with Adobe LiveCycle or AEM Designer. Its fields live in an XML package that only Adobe Acrobat and Reader can fill, so they can’t be shown here. If the page reads “Please wait…”, that message is all a non-Adobe reader sees.'
      );
    } else if (!fields.length) {
      notes.push(
        'This PDF has no fillable fields: any boxes and lines are part of the printed page. To type onto it anyway, use Sign PDF, which places text such as a name or date anywhere on a page.'
      );
    } else if (hasXfa) {
      notes.push('This form also carries an XFA copy for Adobe readers. It is left out of the filled file so every reader shows the same answers.');
    }
    if (signatures) notes.push(`${plural(signatures, 'signature field')} left untouched: a digital signature needs a signing app, and Sign PDF can stamp a drawn signature instead.`);
    if (buttons) notes.push(`${plural(buttons, 'push button')} (such as Print or Reset) ${buttons === 1 ? 'is' : 'are'} kept but not shown here.`);
    note(notes.join(' '));

    statusEl.textContent = fields.length
      ? `Found ${plural(fillable, 'fillable field')} on ${plural(new Set(fields.map((f) => f.page)).size, 'page')}. Fill them in, then press Fill and download.`
      : 'Nothing to fill in this file.';
    if (!original) {
      previewEmpty.textContent = 'This PDF couldn’t be drawn for a preview, but its fields can still be filled.';
    }
    refresh();
    void drawPreview();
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

  const fieldFor = (el: EventTarget | null): FieldInfo | null => {
    const wrap = (el as HTMLElement | null)?.closest?.<HTMLElement>('.fpf-field');
    if (!wrap) return null;
    const idx = Number(wrap.dataset.idx);
    return fields.find((f) => f.index === idx) ?? null;
  };

  formEl.addEventListener('focusin', (e) => {
    const f = fieldFor(e.target);
    if (!f || f === activeField) return;
    activeField?.wrap?.classList.remove('is-active');
    activeField = f;
    f.wrap?.classList.add('is-active');
    if (shown) {
      currentPage = Math.min(f.page + 1, shown.numPages);
      void drawPreview();
    }
  });

  formEl.addEventListener('input', (e) => {
    const f = fieldFor(e.target);
    if (f?.error?.textContent) validate();
    schedulePreview();
  });
  formEl.addEventListener('change', () => schedulePreview());

  resetBtn.addEventListener('click', () => {
    renderForm();
    setShown(original);
    void drawPreview();
    statusEl.textContent = 'Every field is back to the value saved in the file.';
  });
  prevBtn.addEventListener('click', () => {
    currentPage--;
    void drawPreview();
  });
  nextBtn.addEventListener('click', () => {
    currentPage++;
    void drawPreview();
  });
  refreshBtn.addEventListener('click', () => void refreshPreview());
  saveBtn.addEventListener('click', () => void save());
  clearBtn.addEventListener('click', () => {
    busy = false;
    reset();
    refresh();
    dropzone.focus();
  });

  refresh();
}
