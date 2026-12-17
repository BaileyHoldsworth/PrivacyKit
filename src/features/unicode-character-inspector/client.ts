import { $, onInput } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import {
  decodeNames,
  inspect,
  renderRange,
  normalisations,
  renderNorm,
  invisNote,
  nameOf,
  categoryOf,
  esc,
  hex4,
  SAMPLE,
  MAX_INSPECT,
  MAX_ROWS,
  PAGE_ROWS,
  type NameMap,
  type HtmlNamed,
  type Inspection,
  type NormRow,
} from './inspect';

const root = document.querySelector<HTMLElement>('[data-tool="unicode-character-inspector"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#uci-input', root)!;
  const sampleBtn = $<HTMLButtonElement>('#uci-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#uci-clear', root)!;
  const stG = $('#uci-st-g', root)!;
  const stCp = $('#uci-st-cp', root)!;
  const stU16 = $('#uci-st-u16', root)!;
  const stU8 = $('#uci-st-u8', root)!;
  const invis = $('#uci-invis', root)!;
  const table = $<HTMLTableElement>('#uci-table', root)!;
  const tableNote = $('#uci-table-note', root)!;
  const copyListBtn = $<HTMLButtonElement>('#uci-copy-list', root)!;
  const moreBtn = $<HTMLButtonElement>('#uci-more', root)!;
  const normBody = $('#uci-norm-body', root)!;
  const find = $<HTMLInputElement>('#uci-find', root)!;
  const findError = $('#uci-find-error', root)!;
  const results = $<HTMLUListElement>('#uci-results', root)!;

  let names: NameMap | null = null;
  let htmlNamed: HtmlNamed | null = null;
  let lastIns: Inspection | null = null;
  let lastNorm: NormRow[] = [];
  let nextCluster = 0;
  let loadFailed = false;

  // The name table (about 38 KB compressed) and the HTML entity list load
  // after the page, so the first paint never waits for them.
  const ready = Promise.all([import('./names-data'), import('./html-named')])
    .then(([data, named]) => {
      names = decodeNames(data.DICT, data.TABLE);
      htmlNamed = named.htmlNamed;
    })
    .catch(() => {
      loadFailed = true;
    });

  const fmt = (n: number) => n.toLocaleString();

  async function render(): Promise<void> {
    await ready;
    const full = input.value;
    const text = full.length > MAX_INSPECT ? full.slice(0, MAX_INSPECT) : full;
    const ins = inspect(text, names);
    lastIns = ins;
    stG.textContent = fmt(ins.graphemes);
    stCp.textContent = fmt(ins.codePoints);
    stU16.textContent = fmt(ins.utf16);
    stU8.textContent = fmt(ins.utf8);
    invis.textContent = invisNote(ins);

    table.querySelectorAll('tbody').forEach((t) => t.remove());
    nextCluster = 0;
    appendRows();

    const notes: string[] = [];
    if (full.length > MAX_INSPECT) notes.push(`Only the first ${fmt(MAX_INSPECT)} of ${fmt(full.length)} UTF-16 units were inspected; the counts above cover that part.`);
    if (ins.truncatedRows) notes.push(`The table can list up to the first ${fmt(MAX_ROWS)} code points.`);
    if (!ins.segmenter) notes.push('This browser has no Intl.Segmenter, so each code point is shown as its own character.');
    if (loadFailed) notes.push('The character name table could not be loaded, so most names are missing. Reload the page to try again.');
    tableNote.textContent = notes.join(' ');

    lastNorm = normalisations(text);
    normBody.innerHTML = renderNorm(lastNorm);
  }

  function shownRows(): number {
    let n = 0;
    for (let i = 0; i < nextCluster && lastIns; i++) n += lastIns.clusters[i]!.rows.length;
    return n;
  }

  function appendRows(): void {
    if (!lastIns) return;
    const { html, next } = renderRange(lastIns, htmlNamed, nextCluster, PAGE_ROWS);
    table.insertAdjacentHTML('beforeend', html);
    nextCluster = next;
    const total = lastIns.clusters.reduce((a, c) => a + c.rows.length, 0);
    const left = total - shownRows();
    moreBtn.hidden = left <= 0;
    moreBtn.textContent = `Show ${fmt(Math.min(left, PAGE_ROWS))} more of ${fmt(left)} remaining`;
  }

  moreBtn.addEventListener('click', appendRows);

  // ---------- lookup ----------

  function parseCodePoint(q: string): number | null {
    let m = /^(?:u\+|0x|\\u\{?|\\x\{?|&#x)([0-9a-f]{1,8})\}?;?$/i.exec(q);
    if (m) return parseInt(m[1]!, 16);
    m = /^\\U([0-9a-f]{8})$/.exec(q);
    if (m) return parseInt(m[1]!, 16);
    m = /^&#([0-9]{1,8});?$/.exec(q);
    if (m) return parseInt(m[1]!, 10);
    m = /^[0-9a-f]{2,6}$/i.exec(q);
    if (m) return parseInt(q, 16);
    return null;
  }

  function resultItem(cp: number): string {
    const ch = String.fromCodePoint(cp);
    const cat = categoryOf(ch);
    const info = nameOf(cp, ch, cat, names);
    const shown = cat === 'Mn' || cat === 'Me' || cat === 'Mc' ? '◌' + ch : cat.startsWith('C') || cat.startsWith('Z') ? '' : ch;
    return `<li><span class="uci-res-glyph" aria-hidden="true">${esc(shown)}</span><code>U+${hex4(cp)}</code><span class="uci-res-name">${esc(info.name)}</span><button class="btn btn-ghost btn-sm" type="button" data-uci-add="${cp}" aria-label="Add U+${hex4(cp)} to the text">Add</button></li>`;
  }

  async function lookup(): Promise<void> {
    const q = find.value.trim();
    findError.textContent = '';
    results.innerHTML = '';
    if (!q) return;
    await ready;
    const cp = parseCodePoint(q);
    if (cp !== null) {
      if (cp > 0x10ffff) {
        findError.textContent = `${q} is beyond U+10FFFF, the last code point Unicode can ever assign.`;
        return;
      }
      results.innerHTML = resultItem(cp);
      return;
    }
    // A pasted character (anything that is not a plain ASCII search word).
    if (/[^\x20-\x7e]/.test(q) && Array.from(q).length <= 8) {
      results.innerHTML = Array.from(q)
        .map((c) => resultItem(c.codePointAt(0)!))
        .join('');
      return;
    }
    if (!names) {
      findError.textContent = 'The name table did not load, so only code point lookups work right now.';
      return;
    }
    const words = q.toUpperCase().split(/\s+/).filter(Boolean);
    const hits: [number, string][] = [];
    for (const [c, n] of names) {
      if (words.every((w) => n.includes(w))) hits.push([c, n]);
    }
    if (!hits.length) {
      findError.textContent = `No bundled character name contains “${q}”. Names are in English and use Unicode’s wording, for example “black heart” rather than “love”.`;
      return;
    }
    const exact = q.toUpperCase();
    hits.sort((a, b) => Number(b[1] === exact) - Number(a[1] === exact) || a[1].length - b[1].length || a[0] - b[0]);
    const shown = hits.slice(0, 30);
    results.innerHTML = shown.map(([c]) => resultItem(c)).join('');
    if (hits.length > shown.length) findError.textContent = `${hits.length} matches; showing the 30 shortest names. Add a word to narrow it down.`;
  }

  results.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-uci-add]');
    if (!btn) return;
    const cp = Number(btn.dataset.uciAdd);
    input.value += String.fromCodePoint(cp);
    void render();
  });

  normBody.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-uci-copy]');
    if (!btn) return;
    const row = lastNorm.find((r) => r.form === btn.dataset.uciCopy);
    if (row) void copyText(row.text);
  });

  copyListBtn.addEventListener('click', () => {
    if (!lastIns || !lastIns.clusters.length) return;
    const lines: string[] = [];
    for (const c of lastIns.clusters) for (const r of c.rows) lines.push(`U+${hex4(r.cp)}\t${r.name.name}`);
    void copyText(lines.join('\n'));
  });

  onInput(input, () => void render(), 150);
  onInput(find, () => void lookup(), 150);
  find.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void lookup();
    }
  });

  sampleBtn.addEventListener('click', () => {
    input.value = SAMPLE;
    void render();
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    void render();
    input.focus();
  });

  // Re-render once the data is in, in case the visitor typed before hydration.
  void render();
}
