/**
 * Pure Unicode inspection helpers shared by the build-time render in
 * Ui.astro and the browser client. No DOM access here.
 */
import { BLOCKS } from './blocks';

export type NameMap = Map<number, string>;
export type HtmlNamed = (ch: string) => string | null;

// ---------- name table ----------

export function decodeNames(dict: string, table: string): NameMap {
  const words = dict.split(' ');
  const map: NameMap = new Map();
  for (const seg of table.split('\u0000')) {
    const bar = seg.indexOf('|');
    let cp = parseInt(seg.slice(0, bar), 36);
    for (const enc of seg.slice(bar + 1).split('\n')) {
      if (enc) {
        let out = '';
        let afterToken = false;
        for (let i = 0; i < enc.length; i++) {
          const c = enc.charCodeAt(i);
          if (c >= 0x100) {
            if (out) out += ' ';
            out += words[c - 0x100];
            afterToken = true;
          } else {
            if (afterToken) out += ' ';
            afterToken = false;
            out += enc[i];
          }
        }
        map.set(cp, out);
      }
      cp++;
    }
  }
  return map;
}

// ---------- blocks ----------

export function blockOf(cp: number): string {
  let lo = 0;
  let hi = BLOCKS.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const b = BLOCKS[mid]!;
    if (cp < b[0]) hi = mid - 1;
    else if (cp > b[1]) lo = mid + 1;
    else return b[2];
  }
  return 'No block (unassigned area)';
}

// ---------- general category ----------

export const CATEGORY_LABELS: Record<string, string> = {
  Lu: 'Letter, uppercase',
  Ll: 'Letter, lowercase',
  Lt: 'Letter, titlecase',
  Lm: 'Letter, modifier',
  Lo: 'Letter, other',
  Mn: 'Mark, nonspacing',
  Mc: 'Mark, spacing combining',
  Me: 'Mark, enclosing',
  Nd: 'Number, decimal digit',
  Nl: 'Number, letter',
  No: 'Number, other',
  Pc: 'Punctuation, connector',
  Pd: 'Punctuation, dash',
  Ps: 'Punctuation, open',
  Pe: 'Punctuation, close',
  Pi: 'Punctuation, initial quote',
  Pf: 'Punctuation, final quote',
  Po: 'Punctuation, other',
  Sm: 'Symbol, math',
  Sc: 'Symbol, currency',
  Sk: 'Symbol, modifier',
  So: 'Symbol, other',
  Zs: 'Separator, space',
  Zl: 'Separator, line',
  Zp: 'Separator, paragraph',
  Cc: 'Other, control',
  Cf: 'Other, format',
  Cs: 'Other, surrogate',
  Co: 'Other, private use',
  Cn: 'Other, not assigned',
};

// Ordered roughly by how often each category turns up in real text.
const CATEGORY_TESTS = ['Ll', 'Lu', 'Zs', 'Po', 'Lo', 'Nd', 'So', 'Mn', 'Cf', 'Cc', 'Pd', 'Ps', 'Pe', 'Sm', 'Sc', 'Sk', 'Pi', 'Pf', 'Pc', 'Lm', 'Lt', 'Mc', 'Me', 'Nl', 'No', 'Zl', 'Zp', 'Co', 'Cs', 'Cn'].map(
  (c) => [c, new RegExp(`^\\p{gc=${c}}$`, 'u')] as const
);

export function categoryOf(ch: string): string {
  for (const [c, re] of CATEGORY_TESTS) if (re.test(ch)) return c;
  return 'Cn';
}

// ---------- names ----------

const JAMO_L = ['G', 'GG', 'N', 'D', 'DD', 'R', 'M', 'B', 'BB', 'S', 'SS', '', 'J', 'JJ', 'C', 'K', 'T', 'P', 'H'];
const JAMO_V = ['A', 'AE', 'YA', 'YAE', 'EO', 'E', 'YEO', 'YE', 'O', 'WA', 'WAE', 'OE', 'YO', 'U', 'WEO', 'WE', 'WI', 'YU', 'EU', 'YI', 'I'];
const JAMO_T = ['', 'G', 'GG', 'GS', 'N', 'NJ', 'NH', 'D', 'L', 'LG', 'LM', 'LB', 'LS', 'LT', 'LP', 'LH', 'M', 'B', 'BS', 'S', 'SS', 'NG', 'J', 'C', 'K', 'T', 'P', 'H'];

export const hex4 = (cp: number) => cp.toString(16).toUpperCase().padStart(4, '0');

const UNIFIED = /^\p{Unified_Ideograph}$/u;

export interface NameInfo {
  name: string;
  /** false when the name is a description we made up rather than a Unicode name. */
  official: boolean;
}

export function nameOf(cp: number, ch: string, cat: string, names: NameMap | null): NameInfo {
  const fromTable = names?.get(cp);
  if (fromTable) return { name: fromTable, official: true };
  if (cp >= 0xac00 && cp <= 0xd7a3) {
    const s = cp - 0xac00;
    return { name: `HANGUL SYLLABLE ${JAMO_L[Math.floor(s / 588)]}${JAMO_V[Math.floor((s % 588) / 28)]}${JAMO_T[s % 28]}`, official: true };
  }
  if (cat !== 'Cn' && cat !== 'Cs' && UNIFIED.test(ch)) return { name: `CJK UNIFIED IDEOGRAPH-${hex4(cp)}`, official: true };
  if (cat !== 'Cn' && ((cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0x2f800 && cp <= 0x2fa1f))) {
    return { name: `CJK COMPATIBILITY IDEOGRAPH-${hex4(cp)}`, official: true };
  }
  if (cat !== 'Cn' && ((cp >= 0x17000 && cp <= 0x187ff) || (cp >= 0x18d00 && cp <= 0x18d7f))) return { name: `TANGUT IDEOGRAPH-${hex4(cp)}`, official: true };
  if (cat !== 'Cn' && cp >= 0x18b00 && cp <= 0x18cff) return { name: `KHITAN SMALL SCRIPT CHARACTER-${hex4(cp)}`, official: true };
  if (cat !== 'Cn' && cp >= 0x1b170 && cp <= 0x1b2ff) return { name: `NUSHU CHARACTER-${hex4(cp)}`, official: true };
  if (cp >= 0xfe00 && cp <= 0xfe0f) return { name: `VARIATION SELECTOR-${cp - 0xfe00 + 1}`, official: true };
  if (cp >= 0xe0100 && cp <= 0xe01ef) return { name: `VARIATION SELECTOR-${cp - 0xe0100 + 17}`, official: true };
  if (cp >= 0x1f1e6 && cp <= 0x1f1ff) return { name: `REGIONAL INDICATOR SYMBOL LETTER ${String.fromCharCode(65 + cp - 0x1f1e6)}`, official: true };
  if (cp === 0x2800) return { name: 'BRAILLE PATTERN BLANK', official: true };
  if (cp > 0x2800 && cp <= 0x28ff) {
    const bits = cp - 0x2800;
    let dots = '';
    for (let b = 0; b < 8; b++) if (bits & (1 << b)) dots += String(b + 1);
    return { name: `BRAILLE PATTERN DOTS-${dots}`, official: true };
  }
  if (cp === 0xe0001) return { name: 'LANGUAGE TAG', official: true };
  if (cp === 0xe007f) return { name: 'CANCEL TAG', official: true };
  if (cp >= 0xe0020 && cp <= 0xe007e) {
    const base = names?.get(cp - 0xe0000);
    if (base) return { name: `TAG ${base}`, official: true };
  }
  if (cat === 'Cs') return { name: `Lone surrogate ${hex4(cp)} (half of a UTF-16 pair, invalid on its own)`, official: false };
  if (cat === 'Co') return { name: 'Private use character (meaning set by whoever uses it)', official: false };
  if ((cp >= 0xfdd0 && cp <= 0xfdef) || (cp & 0xfffe) === 0xfffe) return { name: 'Noncharacter (reserved for internal use)', official: false };
  if (cat === 'Cn') return { name: 'Unassigned in this browser’s Unicode version', official: false };
  return { name: 'Name not bundled for this block', official: false };
}

// ---------- invisible / special characters ----------

const ABBR: Record<number, string> = {
  0x09: 'TAB',
  0x0a: 'LF',
  0x0d: 'CR',
  0x20: 'SP',
  0xa0: 'NBSP',
  0xad: 'SHY',
  0x034f: 'CGJ',
  0x061c: 'ALM',
  0x115f: 'HCF',
  0x1160: 'HJF',
  0x180e: 'MVS',
  0x2000: 'NQSP',
  0x2001: 'MQSP',
  0x2002: 'ENSP',
  0x2003: 'EMSP',
  0x2004: '3/MSP',
  0x2005: '4/MSP',
  0x2006: '6/MSP',
  0x2007: 'FSP',
  0x2008: 'PSP',
  0x2009: 'THSP',
  0x200a: 'HSP',
  0x200b: 'ZWSP',
  0x200c: 'ZWNJ',
  0x200d: 'ZWJ',
  0x200e: 'LRM',
  0x200f: 'RLM',
  0x2028: 'LSEP',
  0x2029: 'PSEP',
  0x202a: 'LRE',
  0x202b: 'RLE',
  0x202c: 'PDF',
  0x202d: 'LRO',
  0x202e: 'RLO',
  0x202f: 'NNBSP',
  0x205f: 'MMSP',
  0x2060: 'WJ',
  0x2061: 'f()',
  0x2062: 'x',
  0x2063: ',',
  0x2064: '+',
  0x2066: 'LRI',
  0x2067: 'RLI',
  0x2068: 'FSI',
  0x2069: 'PDI',
  0x2800: 'BLANK',
  0x3000: 'IDSP',
  0x3164: 'HF',
  0xfeff: 'BOM',
  0xffa0: 'HWHF',
};

export function isInvisible(cp: number, cat: string): boolean {
  if (cp === 0x20) return false;
  return (
    cat === 'Cc' ||
    cat === 'Cf' ||
    cat === 'Zs' ||
    cat === 'Zl' ||
    cat === 'Zp' ||
    (cp >= 0xfe00 && cp <= 0xfe0f) ||
    (cp >= 0xe0100 && cp <= 0xe01ef) ||
    cp === 0x034f ||
    cp === 0x115f ||
    cp === 0x1160 ||
    cp === 0x3164 ||
    cp === 0xffa0 ||
    cp === 0x2800
  );
}

/** Text to show in the glyph cell, plus whether it is a stand-in label. */
export function glyphFor(cp: number, ch: string, cat: string): { text: string; label: boolean } {
  if (cp in ABBR) return { text: ABBR[cp]!, label: true };
  if (cp >= 0xfe00 && cp <= 0xfe0f) return { text: `VS${cp - 0xfe00 + 1}`, label: true };
  if (cp >= 0xe0100 && cp <= 0xe01ef) return { text: `VS${cp - 0xe0100 + 17}`, label: true };
  if (cp >= 0xe0000 && cp <= 0xe007f) return { text: 'TAG', label: true };
  if (cat === 'Cc' || cat === 'Cf' || cat === 'Zs' || cat === 'Cs' || cat === 'Cn' || cat === 'Zl' || cat === 'Zp') return { text: hex4(cp), label: true };
  if (cat === 'Mn' || cat === 'Me' || cat === 'Mc') return { text: '◌' + ch, label: false };
  return { text: ch, label: false };
}

// ---------- encodings ----------

export function utf8Of(cp: number, cat: string): string {
  if (cat === 'Cs') return 'none';
  const bytes: number[] = [];
  if (cp < 0x80) bytes.push(cp);
  else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
  else if (cp < 0x10000) bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  else bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
  return bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

export function utf16Of(cp: number): string {
  if (cp < 0x10000) return hex4(cp);
  const v = cp - 0x10000;
  return `${hex4(0xd800 + (v >> 10))} ${hex4(0xdc00 + (v & 0x3ff))}`;
}

export function jsEscape(cp: number): string {
  return cp < 0x10000 ? `\\u${hex4(cp)}` : `\\u{${cp.toString(16).toUpperCase()}}`;
}

export function cssEscape(cp: number): string {
  return `\\${cp.toString(16).toUpperCase()}`;
}

// ---------- inspection ----------

/** The opening example: a decomposed é, a ZWJ emoji with a skin tone, a ligature, a flag, the ohm sign and a zero-width space. */
export const SAMPLE =
  'Ame' +
  String.fromCharCode(0x301) +
  'lie ' +
  String.fromCodePoint(0x1f469, 0x1f3fd, 0x200d, 0x1f4bb) +
  ' ' +
  String.fromCodePoint(0xfb01) +
  'x ' +
  String.fromCodePoint(0x1f1e6, 0x1f1fa) +
  ' ' +
  String.fromCodePoint(0x2126, 0x200b) +
  '!';

/** Analysis is capped so a pasted novel cannot freeze the tab. */
export const MAX_INSPECT = 20000;

export interface CodePointRow {
  cp: number;
  ch: string;
  cat: string;
  name: NameInfo;
  block: string;
  invisible: boolean;
}

export interface Cluster {
  text: string;
  rows: CodePointRow[];
}

export interface Inspection {
  clusters: Cluster[];
  graphemes: number;
  codePoints: number;
  utf16: number;
  utf8: number;
  invisibles: CodePointRow[];
  truncatedRows: boolean;
  segmenter: boolean;
}

export const MAX_ROWS = 5000;
/** Rows added to the table per render, so one keystroke never lays out thousands. */
export const PAGE_ROWS = 200;

const MAYBE_INVISIBLE = /^[\p{Cc}\p{Cf}\p{Z}\u034f\u115f\u1160\u2800\u3164\uffa0\ufe00-\ufe0f\u{e0100}-\u{e01ef}]$/u;

export function segmentGraphemes(text: string): { parts: string[]; segmenter: boolean } {
  const Seg = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Seg) {
    const parts: string[] = [];
    for (const s of new Seg(undefined, { granularity: 'grapheme' }).segment(text)) parts.push(s.segment);
    return { parts, segmenter: true };
  }
  return { parts: Array.from(text), segmenter: false };
}

export function inspect(text: string, names: NameMap | null): Inspection {
  const { parts, segmenter } = segmentGraphemes(text);
  const clusters: Cluster[] = [];
  const invisibles: CodePointRow[] = [];
  let codePoints = 0;
  let rowsShown = 0;
  let truncatedRows = false;
  for (const part of parts) {
    const rows: CodePointRow[] = [];
    for (const ch of part) {
      codePoints++;
      const cp = ch.codePointAt(0)!;
      if (rowsShown >= MAX_ROWS) {
        // Past the table cap only invisible characters matter, so skip the
        // full category lookup for everything that cannot be one.
        truncatedRows = true;
        if (cp < 0x7f && cp >= 0x20) continue;
        if (invisibles.length >= 50 || !MAYBE_INVISIBLE.test(ch)) continue;
        const c2 = categoryOf(ch);
        if (isInvisible(cp, c2)) invisibles.push({ cp, ch, cat: c2, name: nameOf(cp, ch, c2, names), block: '', invisible: true });
        continue;
      }
      const cat = categoryOf(ch);
      const invisible = isInvisible(cp, cat);
      const row: CodePointRow = { cp, ch, cat, name: nameOf(cp, ch, cat, names), block: blockOf(cp), invisible };
      if (invisible && invisibles.length < 50) invisibles.push(row);
      rows.push(row);
      rowsShown++;
    }
    if (rows.length) clusters.push({ text: part, rows });
  }
  return {
    clusters,
    graphemes: parts.length,
    codePoints,
    utf16: text.length,
    utf8: new TextEncoder().encode(text).length,
    invisibles,
    truncatedRows,
    segmenter,
  };
}

export function invisNote(ins: Inspection): string {
  const n = ins.invisibles.length;
  if (!n) return '';
  const list = ins.invisibles
    .slice(0, 8)
    .map((r) => `U+${hex4(r.cp)} ${r.name.name}`)
    .join(', ');
  const more = n > 8 ? ` and ${n >= 50 ? 'many' : n - 8} more` : '';
  return `Contains ${n >= 50 ? 'at least 50' : n} invisible or formatting ${n === 1 ? 'character' : 'characters'}: ${list}${more}. Joiners and variation selectors inside emoji are expected; anywhere else they are often stray.`;
}

// ---------- HTML rendering (strings, so the build and the browser share it) ----------

export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Table rows for clusters from index `from`, stopping once `maxRows` code points are out. */
export function renderRange(ins: Inspection, htmlNamed: HtmlNamed | null, from: number, maxRows: number): { html: string; next: number } {
  let html = '';
  let rows = 0;
  let i = from;
  for (; i < ins.clusters.length && rows < maxRows; i++) {
    const cluster = ins.clusters[i]!;
    rows += cluster.rows.length;
    html += '<tbody>';
    if (cluster.rows.length > 1) {
      const shown = cluster.rows.map((r) => glyphFor(r.cp, r.ch, r.cat)).some((g) => g.label) && cluster.text.trim() === '' ? '' : cluster.text;
      html += `<tr class="uci-gh"><th colspan="8" scope="rowgroup"><span class="uci-gh-glyph">${esc(shown)}</span> Grapheme ${i + 1}: ${cluster.rows.length} code points shown as one character</th></tr>`;
    }
    for (const r of cluster.rows) {
      const g = glyphFor(r.cp, r.ch, r.cat);
      const named = htmlNamed ? htmlNamed(r.ch) : null;
      const html1 = named ? `${esc(named)}<br>&amp;#x${r.cp.toString(16).toUpperCase()};` : `&amp;#x${r.cp.toString(16).toUpperCase()};`;
      html += `<tr${r.invisible ? ' class="uci-invis"' : ''}>`;
      html += `<td class="uci-glyph"${g.label ? ' data-label=""' : ''}>${esc(g.text)}</td>`;
      html += `<td class="uci-mono">U+${hex4(r.cp)}</td>`;
      html += `<td class="uci-name"><span${r.name.official ? '' : ' class="uci-unofficial"'}>${esc(r.name.name)}</span><small>${esc(r.block)}${r.invisible ? ' · invisible' : ''}</small></td>`;
      html += `<td><abbr title="${esc(CATEGORY_LABELS[r.cat] ?? r.cat)}">${r.cat}</abbr><small>${esc(CATEGORY_LABELS[r.cat] ?? '')}</small></td>`;
      html += `<td class="uci-mono">${utf8Of(r.cp, r.cat)}</td>`;
      html += `<td class="uci-mono">${utf16Of(r.cp)}</td>`;
      html += `<td class="uci-mono">${html1}</td>`;
      html += `<td class="uci-mono">${esc(jsEscape(r.cp))}<br>${esc(cssEscape(r.cp))}</td>`;
      html += '</tr>';
    }
    html += '</tbody>';
  }
  if (!html && from === 0) html = '<tbody><tr><td colspan="8" class="uci-empty">Type or paste text above to list its code points.</td></tr></tbody>';
  return { html, next: i };
}

export function renderRows(ins: Inspection, htmlNamed: HtmlNamed | null): string {
  return renderRange(ins, htmlNamed, 0, PAGE_ROWS).html;
}

export interface NormRow {
  form: 'NFC' | 'NFD' | 'NFKC' | 'NFKD';
  text: string;
  codePoints: number;
  same: boolean;
  /** Characters this form rewrites, as "before" and "after" code point lists. */
  changes: { shown: string; from: string; to: string }[];
  changeCount: number;
}

const cpList = (s: string) =>
  Array.from(s)
    .map((c) => `U+${hex4(c.codePointAt(0)!)}`)
    .join(' ');

export function normalisations(text: string): NormRow[] {
  const { parts } = segmentGraphemes(text);
  return (['NFC', 'NFD', 'NFKC', 'NFKD'] as const).map((form) => {
    const out = text.normalize(form);
    const changes: NormRow['changes'] = [];
    if (out === text) return { form, text: out, codePoints: Array.from(out).length, same: true, changes, changeCount: 0 };
    const seen = new Set<string>();
    let changeCount = 0;
    // Normalisation works within grapheme clusters, so comparing cluster by
    // cluster pinpoints what each form rewrites.
    for (const part of parts) {
      // ASCII is the same in every normalisation form.
      if (part.length === 1 && part.charCodeAt(0) < 0x80) continue;
      const n = part.normalize(form);
      if (n === part) continue;
      changeCount++;
      if (seen.has(part) || changes.length >= 6) continue;
      seen.add(part);
      changes.push({ shown: part, from: cpList(part), to: cpList(n) });
    }
    return { form, text: out, codePoints: Array.from(out).length, same: out === text, changes, changeCount };
  });
}

const NORM_DESC: Record<NormRow['form'], string> = {
  NFC: 'Composed',
  NFD: 'Decomposed',
  NFKC: 'Compatibility, composed',
  NFKD: 'Compatibility, decomposed',
};

export function renderNorm(rows: NormRow[]): string {
  return rows
    .map((r) => {
      let detail = r.same ? 'No change' : '';
      if (!r.same) {
        detail = r.changes.map((c) => `<span class="uci-change"><span class="uci-change-glyph">${esc(c.shown)}</span> ${c.from} to ${c.to}</span>`).join('');
        const rest = r.changeCount - r.changes.length;
        if (rest > 0) detail += `<span class="uci-change">and ${rest.toLocaleString('en-AU')} more</span>`;
      }
      return `<tr><th scope="row">${r.form}<small>${NORM_DESC[r.form]}</small></th><td class="uci-mono">${r.codePoints.toLocaleString('en-AU')}</td><td>${
        r.same ? '<span class="badge">Unchanged</span>' : '<span class="badge badge-warn">Differs</span>'
      }</td><td class="uci-list">${detail}</td><td><button class="btn btn-ghost btn-sm" type="button" data-uci-copy="${r.form}" aria-label="Copy the text in ${r.form}">Copy</button></td></tr>`;
    })
    .join('');
}
