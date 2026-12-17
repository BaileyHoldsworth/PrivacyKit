import { $, $$ } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { toMarkdown, parseMarkdownTable, normalise, type Align } from './table';

const root = document.querySelector<HTMLElement>('[data-tool="markdown-table-generator"]');

if (root) {
  const grid = $<HTMLTableElement>('#mdt-grid', root)!;
  const output = $<HTMLTextAreaElement>('#mdt-output', root)!;
  const padBox = $<HTMLInputElement>('#mdt-pad', root)!;
  const errorEl = $('#mdt-error', root)!;
  const statCols = $('#mdt-stat-cols', root)!;
  const statRows = $('#mdt-stat-rows', root)!;
  const importText = $<HTMLTextAreaElement>('#mdt-import-text', root)!;
  const importFormat = $<HTMLSelectElement>('#mdt-import-format', root)!;
  const importMsg = $('#mdt-import-msg', root)!;

  const MAX_COLS = 30;
  const MAX_BODY_ROWS = 500;
  const ALIGNS: [Align, string][] = [
    ['none', 'Default'],
    ['left', 'Left'],
    ['center', 'Centre'],
    ['right', 'Right'],
  ];

  // ---------- model (seeded from the server-rendered grid) ----------

  let align: Align[] = $$<HTMLSelectElement>('.mdt-align', grid).map((s) => s.value as Align);
  let rows: string[][] = [];
  for (const input of $$<HTMLInputElement>('.mdt-cell', grid)) {
    const r = Number(input.dataset.r);
    const c = Number(input.dataset.c);
    (rows[r] ??= [])[c] = input.value;
  }

  const cols = () => align.length;

  // ---------- output ----------

  let timer: ReturnType<typeof setTimeout> | undefined;
  function update(): void {
    output.value = toMarkdown({ rows, align }, padBox.checked);
    statCols.textContent = String(cols());
    statRows.textContent = String(rows.length - 1);
  }
  function scheduleUpdate(): void {
    clearTimeout(timer);
    // Big tables regenerate after a short pause instead of on every keystroke.
    if (rows.length * cols() > 2000) timer = setTimeout(update, 150);
    else update();
  }

  // ---------- rendering ----------

  const cssAlign = (a: Align) => (a === 'none' ? 'left' : a);

  function render(): void {
    const head = document.createElement('thead');
    const headRow = head.insertRow();
    const corner = document.createElement('th');
    corner.className = 'mdt-rowhead';
    corner.scope = 'col';
    corner.innerHTML = '<span class="visually-hidden">Row</span>';
    headRow.append(corner);
    align.forEach((a, c) => {
      const th = document.createElement('th');
      th.scope = 'col';
      const box = document.createElement('div');
      box.className = 'mdt-colctl';
      const sel = document.createElement('select');
      sel.className = 'select mdt-align';
      sel.dataset.c = String(c);
      sel.setAttribute('aria-label', `Alignment of column ${c + 1}`);
      for (const [v, label] of ALIGNS) sel.add(new Option(label, v, false, v === a));
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn-ghost btn-sm mdt-del-col';
      del.dataset.c = String(c);
      del.setAttribute('aria-label', `Remove column ${c + 1}`);
      del.textContent = '×';
      del.disabled = cols() === 1;
      box.append(sel, del);
      th.append(box);
      headRow.append(th);
    });

    const body = document.createElement('tbody');
    rows.forEach((row, r) => {
      const tr = body.insertRow();
      if (r === 0) tr.className = 'mdt-header-row';
      const th = document.createElement('th');
      th.className = 'mdt-rowhead';
      th.scope = 'row';
      if (r === 0) {
        th.innerHTML = '<span class="mdt-tag">Header</span>';
      } else {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn-ghost btn-sm mdt-del-row';
        del.dataset.r = String(r);
        del.setAttribute('aria-label', `Remove row ${r}`);
        del.textContent = '×';
        th.append(del);
      }
      tr.append(th);
      row.forEach((cell, c) => {
        const td = tr.insertCell();
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'mdt-cell';
        input.value = cell;
        input.dataset.r = String(r);
        input.dataset.c = String(c);
        input.autocomplete = 'off';
        input.style.textAlign = cssAlign(align[c]!);
        input.setAttribute('aria-label', r === 0 ? `Header, column ${c + 1}` : `Row ${r}, column ${c + 1}`);
        td.append(input);
      });
    });
    grid.replaceChildren(head, body);
    update();
  }

  function cellAt(r: number, c: number): HTMLInputElement | null {
    return grid.querySelector<HTMLInputElement>(`.mdt-cell[data-r="${r}"][data-c="${c}"]`);
  }

  function focusCell(r: number, c: number, caret: 'start' | 'end' | 'all' = 'end'): void {
    const el = cellAt(r, c);
    if (!el) return;
    el.focus();
    const n = el.value.length;
    if (caret === 'all') el.setSelectionRange(0, n);
    else el.setSelectionRange(caret === 'start' ? 0 : n, caret === 'start' ? 0 : n);
  }

  // ---------- structure edits ----------

  function insertRow(at: number): boolean {
    if (rows.length - 1 >= MAX_BODY_ROWS) {
      showToast(`Tables here are limited to ${MAX_BODY_ROWS} body rows`, 'error');
      return false;
    }
    rows.splice(at, 0, Array.from({ length: cols() }, () => ''));
    return true;
  }

  function addColumn(): boolean {
    if (cols() >= MAX_COLS) {
      showToast(`Tables here are limited to ${MAX_COLS} columns`, 'error');
      return false;
    }
    align.push('none');
    rows.forEach((row) => row.push(''));
    return true;
  }

  /** Write a block of cells with its top-left corner at (r, c), growing the table as needed. */
  function writeBlock(r0: number, c0: number, block: string[][]): { clipped: boolean } {
    let clipped = false;
    const needCols = Math.min(MAX_COLS, c0 + Math.max(...block.map((b) => b.length)));
    if (c0 + Math.max(...block.map((b) => b.length)) > MAX_COLS) clipped = true;
    while (cols() < needCols) addColumn();
    block.forEach((line, i) => {
      const r = r0 + i;
      if (r - 1 >= MAX_BODY_ROWS) {
        clipped = true;
        return;
      }
      while (rows.length <= r) rows.push(Array.from({ length: cols() }, () => ''));
      line.forEach((v, j) => {
        if (c0 + j < cols()) rows[r]![c0 + j] = v;
      });
    });
    return { clipped };
  }

  // ---------- parsing pasted or imported data ----------

  type PapaModule = typeof import('papaparse');
  let papaPromise: Promise<PapaModule> | null = null;
  async function loadPapa(): Promise<PapaModule> {
    const mod = await (papaPromise ??= import('papaparse'));
    return (mod as unknown as { default?: PapaModule }).default ?? mod;
  }

  async function parseData(
    text: string,
    format: string
  ): Promise<{ rows: string[][]; align: Align[] | null; kind: string } | null> {
    const clean = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    if (!clean.trim()) return null;
    if (format === 'markdown' || (format === 'auto' && parseMarkdownTable(clean))) {
      const t = parseMarkdownTable(clean);
      return t ? { rows: t.rows, align: t.align, kind: 'Markdown table' } : null;
    }
    const tsv = format === 'tsv' || (format === 'auto' && clean.includes('\t'));
    const Papa = await loadPapa();
    const res = Papa.parse<string[]>(clean, { delimiter: tsv ? '\t' : '', skipEmptyLines: 'greedy' });
    const data = res.data.filter((r) => Array.isArray(r));
    if (!data.length) return null;
    const delim = res.meta.delimiter;
    const kind = tsv ? 'tab-separated cells' : delim === ';' ? 'semicolon-separated values' : delim === '|' ? 'pipe-separated values' : 'CSV';
    return { rows: normalise(data), align: null, kind };
  }

  // ---------- events ----------

  grid.addEventListener('input', (e) => {
    const t = e.target as HTMLElement;
    if (!t.classList.contains('mdt-cell')) return;
    const input = t as HTMLInputElement;
    rows[Number(input.dataset.r)]![Number(input.dataset.c)] = input.value;
    scheduleUpdate();
  });

  grid.addEventListener('change', (e) => {
    const t = e.target as HTMLElement;
    if (!t.classList.contains('mdt-align')) return;
    const c = Number(t.dataset.c);
    align[c] = (t as HTMLSelectElement).value as Align;
    for (let r = 0; r < rows.length; r++) {
      const el = cellAt(r, c);
      if (el) el.style.textAlign = cssAlign(align[c]!);
    }
    update();
  });

  grid.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!btn) return;
    if (btn.classList.contains('mdt-del-row')) {
      const r = Number(btn.dataset.r);
      rows.splice(r, 1);
      render();
      const next = grid.querySelector<HTMLButtonElement>(`.mdt-del-row[data-r="${Math.min(r, rows.length - 1)}"]`);
      (next ?? cellAt(0, 0))?.focus();
    } else if (btn.classList.contains('mdt-del-col')) {
      if (cols() === 1) return;
      const c = Number(btn.dataset.c);
      align.splice(c, 1);
      rows.forEach((row) => row.splice(c, 1));
      render();
      grid.querySelector<HTMLButtonElement>(`.mdt-del-col[data-c="${Math.min(c, cols() - 1)}"]`)?.focus();
    }
  });

  grid.addEventListener('keydown', (e) => {
    const t = e.target as HTMLElement;
    if (!t.classList.contains('mdt-cell')) return;
    const input = t as HTMLInputElement;
    const r = Number(input.dataset.r);
    const c = Number(input.dataset.c);
    const atStart = input.selectionStart === 0 && input.selectionEnd === 0;
    const atEnd = input.selectionStart === input.value.length;
    if (e.key === 'ArrowUp' && r > 0) {
      e.preventDefault();
      focusCell(r - 1, c);
    } else if (e.key === 'ArrowDown' && r < rows.length - 1) {
      e.preventDefault();
      focusCell(r + 1, c);
    } else if (e.key === 'ArrowLeft' && atStart && c > 0) {
      e.preventDefault();
      focusCell(r, c - 1, 'end');
    } else if (e.key === 'ArrowRight' && atEnd && c < cols() - 1) {
      e.preventDefault();
      focusCell(r, c + 1, 'start');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        if (insertRow(r + 1)) {
          render();
          focusCell(r + 1, c);
        }
      } else if (r === rows.length - 1) {
        if (insertRow(rows.length)) {
          render();
          focusCell(r + 1, c);
        }
      } else {
        focusCell(r + 1, c);
      }
    }
  });

  // Cells copied from a spreadsheet arrive as tab-separated lines: spread them out.
  grid.addEventListener('paste', (e) => {
    const t = e.target as HTMLElement;
    if (!t.classList.contains('mdt-cell')) return;
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return; // a single value: let the input handle it
    e.preventDefault();
    const r = Number(t.dataset.r);
    const c = Number(t.dataset.c);
    void parseData(text, 'auto').then((parsed) => {
      if (!parsed) return;
      const { clipped } = writeBlock(r, c, parsed.rows);
      render();
      focusCell(r, c, 'all');
      errorEl.textContent = clipped ? `Some pasted cells were left out: tables here hold up to ${MAX_COLS} columns and ${MAX_BODY_ROWS} body rows.` : '';
    });
  });

  $('#mdt-add-row', root)!.addEventListener('click', () => {
    if (insertRow(rows.length)) {
      render();
      focusCell(rows.length - 1, 0);
    }
  });

  $('#mdt-add-col', root)!.addEventListener('click', () => {
    if (addColumn()) {
      render();
      focusCell(0, cols() - 1);
    }
  });

  $('#mdt-clear', root)!.addEventListener('click', () => {
    align = ['none', 'none', 'none'];
    rows = Array.from({ length: 3 }, () => ['', '', '']);
    errorEl.textContent = '';
    render();
    focusCell(0, 0);
  });

  $('#mdt-import', root)!.addEventListener('click', async () => {
    errorEl.textContent = '';
    const parsed = await parseData(importText.value, importFormat.value);
    if (!parsed) {
      importMsg.textContent =
        importFormat.value === 'markdown'
          ? 'No Markdown table found. A table needs a header row followed by a delimiter row such as | --- | --- |.'
          : 'Nothing to import yet. Paste CSV, spreadsheet cells or a Markdown table above.';
      return;
    }
    let data = parsed.rows;
    let clipped = false;
    if (data.length - 1 > MAX_BODY_ROWS || (data[0]?.length ?? 0) > MAX_COLS) {
      clipped = true;
      data = data.slice(0, MAX_BODY_ROWS + 1).map((row) => row.slice(0, MAX_COLS));
    }
    rows = data.length === 1 ? [data[0]!, data[0]!.map(() => '')] : data;
    align = (parsed.align ?? rows[0]!.map(() => 'none' as Align)).slice(0, rows[0]!.length);
    render();
    const n = rows[0]!.length;
    importMsg.textContent = `Imported ${n} column${n === 1 ? '' : 's'} and ${rows.length - 1} body row${rows.length === 2 ? '' : 's'} from ${parsed.kind}; the first row became the header.${clipped ? ` The rest was left out: the limit is ${MAX_COLS} columns and ${MAX_BODY_ROWS} rows.` : ''}`;
  });

  padBox.addEventListener('change', update);

  $('#mdt-download', root)!.addEventListener('click', () => {
    if (!output.value) {
      showToast('Nothing to download yet', 'error');
      return;
    }
    downloadText(`${output.value}\n`, 'table.md', 'text/markdown');
  });

  update();
}
