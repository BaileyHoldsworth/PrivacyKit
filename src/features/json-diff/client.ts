import { diffArrays } from 'diff';
import { $ } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { diffJson, makeCanonical, sortDeep, type DiffResult, type Difference } from './jsondiff';

const root = document.querySelector<HTMLElement>('[data-tool="json-diff"]');

if (root) {
  const left = $<HTMLTextAreaElement>('#jdf-left', root)!;
  const right = $<HTMLTextAreaElement>('#jdf-right', root)!;
  const leftErr = $('#jdf-left-error', root)!;
  const rightErr = $('#jdf-right-error', root)!;
  const ignoreBox = $<HTMLInputElement>('#jdf-ignore-order', root)!;
  const showAllBox = $<HTMLInputElement>('#jdf-show-all', root)!;
  const status = $('#jdf-status', root)!;
  const hint = $('#jdf-hint', root)!;
  const statAdded = $('#jdf-stat-added', root)!;
  const statRemoved = $('#jdf-stat-removed', root)!;
  const statChanged = $('#jdf-stat-changed', root)!;
  const statSame = $('#jdf-stat-same', root)!;
  const list = $<HTMLOListElement>('#jdf-list', root)!;
  const listEmpty = $('#jdf-list-empty', root)!;
  const sbs = $('#jdf-sbs', root)!;

  // Two versions of a deployment config: keys reordered and reformatted on
  // the right, plus six real changes.
  const SAMPLE_LEFT = `{
  "service": "tram-tracker",
  "version": "2.3.1",
  "replicas": 2,
  "regions": ["syd", "mel"],
  "limits": { "cpu": "500m", "memory": "256Mi" },
  "features": { "liveMap": true, "betaRoutes": false },
  "owners": [{ "name": "Priya", "role": "lead" }]
}`;
  const SAMPLE_RIGHT = `{"version":"2.4.0","service":"tram-tracker","replicas":3,
"regions":["syd","mel","adl"],"limits":{"memory":"512Mi","cpu":"500m"},
"features":{"liveMap":true},"owners":[{"role":"lead","name":"Priya"}],
"healthCheck":"/status"}`;

  const LIVE_LIMIT = 300_000;
  const MAX_LIST = 1000;
  const MAX_ROWS = 3000;
  const CONTEXT = 3;

  let last: DiffResult | null = null;
  let runToken = 0;

  // ---------- parsing ----------

  function tidy(message: string): string {
    const m = message.trim().replace(/\s+/g, ' ').replace(/\.$/, '');
    return m.charAt(0).toUpperCase() + m.slice(1);
  }

  function posToLineCol(text: string, pos: number): { line: number; col: number } {
    let line = 1;
    let lineStart = 0;
    const end = Math.min(pos, text.length);
    for (let i = 0; i < end; i++) {
      if (text.charCodeAt(i) === 10) {
        line++;
        lineStart = i + 1;
      }
    }
    return { line, col: end - lineStart + 1 };
  }

  /** Parse one side; on failure write the message under that box and return undefined. */
  function parseSide(box: HTMLTextAreaElement, errEl: HTMLElement): { ok: true; value: unknown } | { ok: false } {
    const raw = box.value.charCodeAt(0) === 0xfeff ? box.value.slice(1) : box.value;
    try {
      const value: unknown = JSON.parse(raw);
      errEl.textContent = '';
      return { ok: true, value };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const clean = tidy(msg.replace(/^JSON\.parse:\s*/, '').replace(/ at line \d+ column \d+ of the JSON data$/, '')).slice(0, 160);
      const lc = /line (\d+) column (\d+)/i.exec(msg);
      const pos = /position (\d+)/i.exec(msg);
      const at = lc ? { line: Number(lc[1]), col: Number(lc[2]) } : pos ? posToLineCol(raw, Number(pos[1])) : null;
      errEl.textContent = at ? `Invalid JSON at line ${at.line}, column ${at.col}: ${clean}.` : `Invalid JSON: ${clean}.`;
      return { ok: false };
    }
  }

  // ---------- rendering ----------

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function preview(v: unknown): string {
    const s = JSON.stringify(v) ?? 'undefined';
    return s.length > 200 ? `${s.slice(0, 200)}…` : s;
  }

  const showPath = (p: string) => (p === '' ? '(whole document)' : p);

  function clearResults(message?: string): void {
    last = null;
    runToken++;
    status.hidden = true;
    for (const el of [statAdded, statRemoved, statChanged, statSame]) el.textContent = '–';
    list.hidden = true;
    list.textContent = '';
    listEmpty.hidden = false;
    listEmpty.textContent = message ?? 'Paste two JSON documents to list every added, removed and changed path.';
    sbs.innerHTML =
      '<p class="jdf-placeholder">Both documents appear here with keys in the same order, removed lines marked on the left and added lines on the right.</p>';
  }

  function renderList(diffs: Difference[]): void {
    if (!diffs.length) {
      list.hidden = true;
      listEmpty.hidden = false;
      listEmpty.textContent = ignoreBox.checked
        ? 'No differences. The documents hold the same data, ignoring key order, formatting and array order.'
        : 'No differences. The documents hold the same data; only key order or formatting differ, if anything.';
      return;
    }
    const label = { added: 'Added', removed: 'Removed', changed: 'Changed' } as const;
    const cls = { added: 'badge badge-ok', removed: 'badge badge-danger', changed: 'badge badge-warn' } as const;
    let html = '';
    for (const d of diffs.slice(0, MAX_LIST)) {
      html += `<li><div class="jdf-head"><span class="${cls[d.kind]}">${label[d.kind]}</span><code class="jdf-path">${esc(showPath(d.path))}</code></div>`;
      if (d.kind !== 'added') html += `<div class="jdf-val jdf-val-old"><span class="jdf-k">was</span>${esc(preview(d.before))}</div>`;
      if (d.kind !== 'removed') html += `<div class="jdf-val jdf-val-new"><span class="jdf-k">${d.kind === 'added' ? 'value' : 'now'}</span>${esc(preview(d.after))}</div>`;
      html += '</li>';
    }
    if (diffs.length > MAX_LIST) {
      html += `<li><span class="jdf-placeholder">${(diffs.length - MAX_LIST).toLocaleString()} more differences are not listed here; Copy list and JSON Patch include all of them.</span></li>`;
    }
    list.innerHTML = html;
    list.hidden = false;
    listEmpty.hidden = true;
  }

  type Row =
    | { t: 'same' | 'mod'; l: string; r: string; ln: number; rn: number }
    | { t: 'del'; l: string; ln: number }
    | { t: 'ins'; r: string; rn: number }
    | { t: 'gap'; n: number; all: boolean };

  const stripComma = (s: string) => (s.endsWith(',') ? s.slice(0, -1) : s);

  function collapse(rows: Row[]): Row[] {
    if (showAllBox.checked) return rows;
    const out: Row[] = [];
    let k = 0;
    while (k < rows.length) {
      if (rows[k]!.t !== 'same') {
        out.push(rows[k]!);
        k++;
        continue;
      }
      let e = k;
      while (e < rows.length && rows[e]!.t === 'same') e++;
      const head = k === 0 ? 0 : CONTEXT;
      const tail = e === rows.length ? 0 : CONTEXT;
      if (e - k > head + tail + 1) {
        out.push(...rows.slice(k, k + head));
        out.push({ t: 'gap', n: e - k - head - tail, all: k === 0 && e === rows.length });
        out.push(...rows.slice(e - tail, e));
      } else {
        out.push(...rows.slice(k, e));
      }
      k = e;
    }
    return out;
  }

  function renderTable(rows: Row[]): void {
    const shown = collapse(rows);
    const cell = (ln: number | null, text: string | null, kind: '' | 'del' | 'ins') => {
      if (text === null) return '<td class="jdf-ln"></td><td></td>';
      const sr = kind === 'del' ? '<span class="visually-hidden">Removed: </span>' : kind === 'ins' ? '<span class="visually-hidden">Added: </span>' : '';
      const c = kind ? ` class="jdf-${kind}"` : '';
      return `<td class="jdf-ln">${ln}</td><td${c}>${sr}${esc(text)}</td>`;
    };
    let html =
      '<table class="jdf-table"><thead><tr><th class="jdf-ln"><span class="visually-hidden">Line</span></th><th>Original</th><th class="jdf-ln"><span class="visually-hidden">Line</span></th><th>Changed</th></tr></thead><tbody>';
    for (const row of shown.slice(0, MAX_ROWS)) {
      if (row.t === 'gap') {
        const what = row.all ? `All ${row.n.toLocaleString()} lines match` : `${row.n.toLocaleString()} unchanged line${row.n === 1 ? '' : 's'}`;
        html += `<tr class="jdf-gap"><td colspan="4">${what}</td></tr>`;
      } else if (row.t === 'same') {
        html += `<tr>${cell(row.ln, row.l, '')}${cell(row.rn, row.r, '')}</tr>`;
      } else if (row.t === 'mod') {
        html += `<tr>${cell(row.ln, row.l, 'del')}${cell(row.rn, row.r, 'ins')}</tr>`;
      } else if (row.t === 'del') {
        html += `<tr>${cell(row.ln, row.l, 'del')}${cell(null, null, '')}</tr>`;
      } else {
        html += `<tr>${cell(null, null, '')}${cell(row.rn, row.r, 'ins')}</tr>`;
      }
    }
    if (shown.length > MAX_ROWS) {
      html += `<tr class="jdf-gap"><td colspan="4">${(shown.length - MAX_ROWS).toLocaleString()} more rows are not drawn. The list above covers every difference.</td></tr>`;
    }
    sbs.innerHTML = `${html}</tbody></table>`;
  }

  /** Line-align the two key-sorted documents. Async, so a big pair never blocks typing. */
  function sideBySide(a: unknown, b: unknown, token: number): void {
    const ignore = ignoreBox.checked;
    const canon = makeCanonical(ignore);
    const la = JSON.stringify(sortDeep(a, canon, ignore), null, 2).split('\n');
    const lb = JSON.stringify(sortDeep(b, canon, ignore), null, 2).split('\n');
    sbs.innerHTML = '<p class="jdf-placeholder">Lining up the two documents…</p>';
    diffArrays(la, lb, {
      comparator: (l: string, r: string) => stripComma(l) === stripComma(r),
      timeout: 4000,
      callback: (chunks) => {
        if (token !== runToken) return;
        if (!chunks) {
          sbs.innerHTML =
            '<p class="jdf-placeholder">These documents differ too much to line up side by side in reasonable time. The list above is complete.</p>';
          return;
        }
        const rows: Row[] = [];
        let i = 0;
        let j = 0;
        for (let c = 0; c < chunks.length; c++) {
          const ch = chunks[c]!;
          const n = ch.count ?? ch.value.length;
          if (!ch.added && !ch.removed) {
            for (let k = 0; k < n; k++) rows.push({ t: 'same', l: la[i + k]!, r: lb[j + k]!, ln: i + k + 1, rn: j + k + 1 });
            i += n;
            j += n;
          } else if (ch.removed) {
            const next = chunks[c + 1];
            const m = next && next.added ? (next.count ?? next.value.length) : 0;
            const paired = Math.min(n, m);
            for (let k = 0; k < paired; k++) rows.push({ t: 'mod', l: la[i + k]!, r: lb[j + k]!, ln: i + k + 1, rn: j + k + 1 });
            for (let k = paired; k < n; k++) rows.push({ t: 'del', l: la[i + k]!, ln: i + k + 1 });
            for (let k = paired; k < m; k++) rows.push({ t: 'ins', r: lb[j + k]!, rn: j + k + 1 });
            i += n;
            j += m;
            if (m) c++;
          } else {
            for (let k = 0; k < n; k++) rows.push({ t: 'ins', r: lb[j + k]!, rn: j + k + 1 });
            j += n;
          }
        }
        renderTable(rows);
      },
    });
  }

  // ---------- compare ----------

  function compare(): void {
    const token = ++runToken;
    const emptyL = !left.value.trim();
    const emptyR = !right.value.trim();
    if (emptyL || emptyR) {
      leftErr.textContent = '';
      rightErr.textContent = '';
      clearResults(
        emptyL && emptyR
          ? undefined
          : `Waiting for the ${emptyL ? 'original' : 'changed'} document. Paste it in the ${emptyL ? 'left' : 'right'} box.`
      );
      return;
    }
    const a = parseSide(left, leftErr);
    const b = parseSide(right, rightErr);
    if (!a.ok || !b.ok) {
      clearResults('Fix the JSON error shown under the box to compare.');
      return;
    }
    let result: DiffResult;
    try {
      result = diffJson(a.value, b.value, ignoreBox.checked);
    } catch {
      clearResults('These documents are nested too deeply to compare in the browser.');
      return;
    }
    last = result;
    const count = (k: Difference['kind']) => result.differences.filter((d) => d.kind === k).length;
    statAdded.textContent = count('added').toLocaleString();
    statRemoved.textContent = count('removed').toLocaleString();
    statChanged.textContent = count('changed').toLocaleString();
    statSame.textContent = result.unchanged.toLocaleString();
    const total = result.differences.length;
    status.textContent = total ? `${total.toLocaleString()} difference${total === 1 ? '' : 's'}` : 'Identical data';
    status.className = total ? 'badge badge-warn' : 'badge badge-ok';
    status.hidden = false;
    renderList(result.differences);
    sideBySide(a.value, b.value, token);
  }

  function updateHint(): void {
    const big = left.value.length + right.value.length > LIVE_LIMIT;
    hint.textContent = big
      ? 'Large documents: press Compare to run the comparison. Key order and whitespace are ignored.'
      : 'Results update as you type. Key order and whitespace are ignored; only the data is compared.';
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const onEdit = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      updateHint();
      if (left.value.length + right.value.length <= LIVE_LIMIT) compare();
    }, 300);
  };
  left.addEventListener('input', onEdit);
  right.addEventListener('input', onEdit);
  ignoreBox.addEventListener('change', compare);
  showAllBox.addEventListener('change', compare);

  $('#jdf-compare', root)!.addEventListener('click', compare);
  for (const box of [left, right]) {
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        compare();
      }
    });
  }

  $('#jdf-sample', root)!.addEventListener('click', () => {
    left.value = SAMPLE_LEFT;
    right.value = SAMPLE_RIGHT;
    updateHint();
    compare();
  });

  $('#jdf-clear', root)!.addEventListener('click', () => {
    left.value = '';
    right.value = '';
    leftErr.textContent = '';
    rightErr.textContent = '';
    updateHint();
    clearResults();
    left.focus();
  });

  $('#jdf-swap', root)!.addEventListener('click', () => {
    [left.value, right.value] = [right.value, left.value];
    compare();
  });

  function summary(diffs: Difference[]): string {
    return diffs
      .map((d) => {
        const p = showPath(d.path);
        if (d.kind === 'added') return `Added   ${p}: ${JSON.stringify(d.after)}`;
        if (d.kind === 'removed') return `Removed ${p}: ${JSON.stringify(d.before)}`;
        return `Changed ${p}: ${JSON.stringify(d.before)} became ${JSON.stringify(d.after)}`;
      })
      .join('\n');
  }

  $('#jdf-copy', root)!.addEventListener('click', () => {
    if (!last) {
      showToast('Nothing to copy yet: compare two documents first', 'error');
      return;
    }
    if (!last.differences.length) {
      showToast('The documents are identical, so there is nothing to list', 'error');
      return;
    }
    void copyText(summary(last.differences));
  });

  $('#jdf-patch', root)!.addEventListener('click', () => {
    if (!last) {
      showToast('Nothing to export yet: compare two documents first', 'error');
      return;
    }
    downloadText(`${JSON.stringify(last.patch, null, 2)}\n`, 'changes.patch.json', 'application/json-patch+json');
  });

  updateHint();
  if (left.value.trim() && right.value.trim()) compare();
}
