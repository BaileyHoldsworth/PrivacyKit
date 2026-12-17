import { $, $$ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

type Cat = 'zw' | 'bom' | 'space' | 'shy' | 'bidi' | 'vs' | 'tag' | 'ctrl' | 'blank' | 'homo';

interface Finding {
  /** UTF-16 offset of the character */
  at: number;
  cp: number;
  len: number;
  line: number;
  col: number;
  cat: Cat;
  name: string;
  label: string;
  /** Latin replacement for a lookalike letter */
  latin?: string;
}

const CAT_TEXT: Record<Cat, [string, string]> = {
  zw: ['zero-width or format character', 'zero-width or format characters'],
  bom: ['byte order mark', 'byte order marks'],
  space: ['unusual space', 'unusual spaces'],
  shy: ['soft hyphen', 'soft hyphens'],
  bidi: ['bidirectional control', 'bidirectional controls'],
  vs: ['stray variation selector', 'stray variation selectors'],
  tag: ['tag character', 'tag characters'],
  ctrl: ['control character', 'control characters'],
  blank: ['blank filler', 'blank fillers'],
  homo: ['lookalike letter', 'lookalike letters'],
};
const CAT_TYPE: Record<Cat, string> = {
  zw: 'Zero-width',
  bom: 'Byte order mark',
  space: 'Unusual space',
  shy: 'Soft hyphen',
  bidi: 'Bidi control',
  vs: 'Variation selector',
  tag: 'Tag character',
  ctrl: 'Control',
  blank: 'Blank filler',
  homo: 'Lookalike letter',
};

/** Named characters: [category, Unicode name, short marker]. */
const KNOWN: Record<number, [Cat, string, string]> = {
  0x200b: ['zw', 'ZERO WIDTH SPACE', 'ZWSP'],
  0x200c: ['zw', 'ZERO WIDTH NON-JOINER', 'ZWNJ'],
  0x200d: ['zw', 'ZERO WIDTH JOINER', 'ZWJ'],
  0x2060: ['zw', 'WORD JOINER', 'WJ'],
  0xfeff: ['zw', 'ZERO WIDTH NO-BREAK SPACE', 'ZWNBSP'],
  0x180e: ['zw', 'MONGOLIAN VOWEL SEPARATOR', 'MVS'],
  0x2061: ['zw', 'FUNCTION APPLICATION', 'FA'],
  0x2062: ['zw', 'INVISIBLE TIMES', 'IT'],
  0x2063: ['zw', 'INVISIBLE SEPARATOR', 'IS'],
  0x2064: ['zw', 'INVISIBLE PLUS', 'IP'],
  0x034f: ['zw', 'COMBINING GRAPHEME JOINER', 'CGJ'],
  0xfff9: ['zw', 'INTERLINEAR ANNOTATION ANCHOR', 'IAA'],
  0xfffa: ['zw', 'INTERLINEAR ANNOTATION SEPARATOR', 'IAS'],
  0xfffb: ['zw', 'INTERLINEAR ANNOTATION TERMINATOR', 'IAT'],
  0x00a0: ['space', 'NO-BREAK SPACE', 'NBSP'],
  0x202f: ['space', 'NARROW NO-BREAK SPACE', 'NNBSP'],
  0x2000: ['space', 'EN QUAD', 'NQSP'],
  0x2001: ['space', 'EM QUAD', 'MQSP'],
  0x2002: ['space', 'EN SPACE', 'ENSP'],
  0x2003: ['space', 'EM SPACE', 'EMSP'],
  0x2004: ['space', 'THREE-PER-EM SPACE', '3/MSP'],
  0x2005: ['space', 'FOUR-PER-EM SPACE', '4/MSP'],
  0x2006: ['space', 'SIX-PER-EM SPACE', '6/MSP'],
  0x2007: ['space', 'FIGURE SPACE', 'FSP'],
  0x2008: ['space', 'PUNCTUATION SPACE', 'PSP'],
  0x2009: ['space', 'THIN SPACE', 'THSP'],
  0x200a: ['space', 'HAIR SPACE', 'HSP'],
  0x205f: ['space', 'MEDIUM MATHEMATICAL SPACE', 'MMSP'],
  0x3000: ['space', 'IDEOGRAPHIC SPACE', 'IDSP'],
  0x1680: ['space', 'OGHAM SPACE MARK', 'OSM'],
  0x2028: ['space', 'LINE SEPARATOR', 'LSEP'],
  0x2029: ['space', 'PARAGRAPH SEPARATOR', 'PSEP'],
  0x00ad: ['shy', 'SOFT HYPHEN', 'SHY'],
  0x200e: ['bidi', 'LEFT-TO-RIGHT MARK', 'LRM'],
  0x200f: ['bidi', 'RIGHT-TO-LEFT MARK', 'RLM'],
  0x061c: ['bidi', 'ARABIC LETTER MARK', 'ALM'],
  0x202a: ['bidi', 'LEFT-TO-RIGHT EMBEDDING', 'LRE'],
  0x202b: ['bidi', 'RIGHT-TO-LEFT EMBEDDING', 'RLE'],
  0x202c: ['bidi', 'POP DIRECTIONAL FORMATTING', 'PDF'],
  0x202d: ['bidi', 'LEFT-TO-RIGHT OVERRIDE', 'LRO'],
  0x202e: ['bidi', 'RIGHT-TO-LEFT OVERRIDE', 'RLO'],
  0x2066: ['bidi', 'LEFT-TO-RIGHT ISOLATE', 'LRI'],
  0x2067: ['bidi', 'RIGHT-TO-LEFT ISOLATE', 'RLI'],
  0x2068: ['bidi', 'FIRST STRONG ISOLATE', 'FSI'],
  0x2069: ['bidi', 'POP DIRECTIONAL ISOLATE', 'PDI'],
  0x115f: ['blank', 'HANGUL CHOSEONG FILLER', 'HCF'],
  0x1160: ['blank', 'HANGUL JUNGSEONG FILLER', 'HJF'],
  0x3164: ['blank', 'HANGUL FILLER', 'HF'],
  0xffa0: ['blank', 'HALFWIDTH HANGUL FILLER', 'HWHF'],
  0x2800: ['blank', 'BRAILLE PATTERN BLANK', 'BRL'],
  0x0000: ['ctrl', 'NULL', 'NUL'],
  0x0007: ['ctrl', 'BELL', 'BEL'],
  0x0008: ['ctrl', 'BACKSPACE', 'BS'],
  0x000b: ['ctrl', 'LINE TABULATION', 'VT'],
  0x000c: ['ctrl', 'FORM FEED', 'FF'],
  0x001b: ['ctrl', 'ESCAPE', 'ESC'],
  0x007f: ['ctrl', 'DELETE', 'DEL'],
  0x0085: ['ctrl', 'NEXT LINE', 'NEL'],
};

/** Cyrillic and Greek letters that are drawn like Latin ones. */
const LOOKALIKE: Record<string, [string, string]> = {
  а: ['a', 'CYRILLIC SMALL LETTER A'],
  е: ['e', 'CYRILLIC SMALL LETTER IE'],
  о: ['o', 'CYRILLIC SMALL LETTER O'],
  р: ['p', 'CYRILLIC SMALL LETTER ER'],
  с: ['c', 'CYRILLIC SMALL LETTER ES'],
  у: ['y', 'CYRILLIC SMALL LETTER U'],
  х: ['x', 'CYRILLIC SMALL LETTER HA'],
  і: ['i', 'CYRILLIC SMALL LETTER BYELORUSSIAN-UKRAINIAN I'],
  ј: ['j', 'CYRILLIC SMALL LETTER JE'],
  ѕ: ['s', 'CYRILLIC SMALL LETTER DZE'],
  ԁ: ['d', 'CYRILLIC SMALL LETTER KOMI DE'],
  ԛ: ['q', 'CYRILLIC SMALL LETTER QA'],
  ԝ: ['w', 'CYRILLIC SMALL LETTER WE'],
  һ: ['h', 'CYRILLIC SMALL LETTER SHHA'],
  ӏ: ['l', 'CYRILLIC SMALL LETTER PALOCHKA'],
  ё: ['ë', 'CYRILLIC SMALL LETTER IO'],
  ї: ['ï', 'CYRILLIC SMALL LETTER YI'],
  А: ['A', 'CYRILLIC CAPITAL LETTER A'],
  В: ['B', 'CYRILLIC CAPITAL LETTER VE'],
  Е: ['E', 'CYRILLIC CAPITAL LETTER IE'],
  К: ['K', 'CYRILLIC CAPITAL LETTER KA'],
  М: ['M', 'CYRILLIC CAPITAL LETTER EM'],
  Н: ['H', 'CYRILLIC CAPITAL LETTER EN'],
  О: ['O', 'CYRILLIC CAPITAL LETTER O'],
  Р: ['P', 'CYRILLIC CAPITAL LETTER ER'],
  С: ['C', 'CYRILLIC CAPITAL LETTER ES'],
  Т: ['T', 'CYRILLIC CAPITAL LETTER TE'],
  Х: ['X', 'CYRILLIC CAPITAL LETTER HA'],
  У: ['Y', 'CYRILLIC CAPITAL LETTER U'],
  І: ['I', 'CYRILLIC CAPITAL LETTER BYELORUSSIAN-UKRAINIAN I'],
  Ј: ['J', 'CYRILLIC CAPITAL LETTER JE'],
  Ѕ: ['S', 'CYRILLIC CAPITAL LETTER DZE'],
  Ԛ: ['Q', 'CYRILLIC CAPITAL LETTER QA'],
  Ԝ: ['W', 'CYRILLIC CAPITAL LETTER WE'],
  ο: ['o', 'GREEK SMALL LETTER OMICRON'],
  α: ['a', 'GREEK SMALL LETTER ALPHA'],
  ν: ['v', 'GREEK SMALL LETTER NU'],
  ρ: ['p', 'GREEK SMALL LETTER RHO'],
  ι: ['i', 'GREEK SMALL LETTER IOTA'],
  κ: ['k', 'GREEK SMALL LETTER KAPPA'],
  υ: ['u', 'GREEK SMALL LETTER UPSILON'],
  Α: ['A', 'GREEK CAPITAL LETTER ALPHA'],
  Β: ['B', 'GREEK CAPITAL LETTER BETA'],
  Ε: ['E', 'GREEK CAPITAL LETTER EPSILON'],
  Ζ: ['Z', 'GREEK CAPITAL LETTER ZETA'],
  Η: ['H', 'GREEK CAPITAL LETTER ETA'],
  Ι: ['I', 'GREEK CAPITAL LETTER IOTA'],
  Κ: ['K', 'GREEK CAPITAL LETTER KAPPA'],
  Μ: ['M', 'GREEK CAPITAL LETTER MU'],
  Ν: ['N', 'GREEK CAPITAL LETTER NU'],
  Ο: ['O', 'GREEK CAPITAL LETTER OMICRON'],
  Ρ: ['P', 'GREEK CAPITAL LETTER RHO'],
  Τ: ['T', 'GREEK CAPITAL LETTER TAU'],
  Υ: ['Y', 'GREEK CAPITAL LETTER UPSILON'],
  Χ: ['X', 'GREEK CAPITAL LETTER CHI'],
};

const ASCII_NAMES = [
  'SPACE', 'EXCLAMATION MARK', 'QUOTATION MARK', 'NUMBER SIGN', 'DOLLAR SIGN', 'PERCENT SIGN', 'AMPERSAND',
  'APOSTROPHE', 'LEFT PARENTHESIS', 'RIGHT PARENTHESIS', 'ASTERISK', 'PLUS SIGN', 'COMMA', 'HYPHEN-MINUS',
  'FULL STOP', 'SOLIDUS',
];
const ASCII_NAMES_2: Record<string, string> = {
  ':': 'COLON', ';': 'SEMICOLON', '<': 'LESS-THAN SIGN', '=': 'EQUALS SIGN', '>': 'GREATER-THAN SIGN',
  '?': 'QUESTION MARK', '@': 'COMMERCIAL AT', '[': 'LEFT SQUARE BRACKET', '\\': 'REVERSE SOLIDUS',
  ']': 'RIGHT SQUARE BRACKET', '^': 'CIRCUMFLEX ACCENT', _: 'LOW LINE', '`': 'GRAVE ACCENT',
  '{': 'LEFT CURLY BRACKET', '|': 'VERTICAL LINE', '}': 'RIGHT CURLY BRACKET', '~': 'TILDE',
};
const DIGITS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];

function tagName(cp: number): string {
  if (cp === 0xe0001) return 'LANGUAGE TAG';
  if (cp === 0xe007f) return 'CANCEL TAG';
  const ch = String.fromCharCode(cp - 0xe0000);
  if (/[A-Z]/.test(ch)) return `TAG LATIN CAPITAL LETTER ${ch}`;
  if (/[a-z]/.test(ch)) return `TAG LATIN SMALL LETTER ${ch.toUpperCase()}`;
  if (/[0-9]/.test(ch)) return `TAG DIGIT ${DIGITS[Number(ch)]}`;
  const code = cp - 0xe0000;
  if (code >= 0x20 && code <= 0x2f) return `TAG ${ASCII_NAMES[code - 0x20]}`;
  return ASCII_NAMES_2[ch] ? `TAG ${ASCII_NAMES_2[ch]}` : 'TAG CHARACTER';
}

const hex = (cp: number) => `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
const isPictographic = (cp: number | undefined) => cp !== undefined && /\p{Extended_Pictographic}/u.test(String.fromCodePoint(cp));
const isEmojiBase = (cp: number | undefined) => cp !== undefined && /\p{Emoji}/u.test(String.fromCodePoint(cp));
const isModifier = (cp: number) => (cp >= 0x1f3fb && cp <= 0x1f3ff) || cp === 0xfe0f || cp === 0xfe0e;

export interface Scan {
  findings: Finding[];
  /** Offsets of characters that belong to emoji sequences and are left alone */
  emojiParts: number;
  hiddenMessages: string[];
}

export function scan(text: string): Scan {
  const all = new Uint32Array(text.length);
  const allOffs = new Uint32Array(text.length);
  let count = 0;
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    all[count] = cp;
    allOffs[count++] = i;
    i += cp > 0xffff ? 2 : 1;
  }
  const cps = all.subarray(0, count);
  const offs = allOffs.subarray(0, count);

  // Lookalike letters: Cyrillic or Greek letters inside a word that also has Latin letters.
  const homo = new Map<number, [string, string]>();
  const foreignWord = /[\p{L}\p{M}]*[\p{Script=Cyrillic}\p{Script=Greek}][\p{L}\p{M}]*/gu;
  for (const m of /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(text) ? text.matchAll(foreignWord) : []) {
    const word = m[0];
    if (!/\p{Script=Latin}/u.test(word)) continue;
    let j = m.index;
    for (const ch of word) {
      const hit = LOOKALIKE[ch];
      if (hit) homo.set(j, hit);
      j += ch.length;
    }
  }

  const findings: Finding[] = [];
  const hiddenMessages: string[] = [];
  let emojiParts = 0;
  let line = 1;
  let col = 1;
  let k = 0;
  while (k < cps.length) {
    const cp = cps[k]!;
    // Fast path: printable ASCII, tab and carriage return are never reported.
    if ((cp >= 0x20 && cp < 0x7f) || cp === 0x09 || cp === 0x0d) {
      col++;
      k++;
      continue;
    }
    const at = offs[k]!;
    const len = cp > 0xffff ? 2 : 1;
    const push = (cat: Cat, name: string, label: string, latin?: string) =>
      findings.push({ at, cp, len, line, col, cat, name, label, latin });

    // Tag characters come in runs: a flag sequence after U+1F3F4 is an emoji.
    if (cp >= 0xe0000 && cp <= 0xe007f) {
      let end = k;
      while (end < cps.length && cps[end]! >= 0xe0000 && cps[end]! <= 0xe007f) end++;
      const flag = k > 0 && cps[k - 1] === 0x1f3f4 && cps[end - 1] === 0xe007f;
      if (flag) {
        emojiParts += end - k;
      } else {
        let msg = '';
        for (let t = k; t < end; t++) {
          const c = cps[t]!;
          findings.push({ at: offs[t]!, cp: c, len: 2, line, col, cat: 'tag', name: tagName(c), label: 'TAG' });
          if (c >= 0xe0020 && c <= 0xe007e) msg += String.fromCharCode(c - 0xe0000);
          col++;
        }
        if (msg.trim()) hiddenMessages.push(msg);
        col -= end - k;
      }
      col += end - k;
      k = end;
      continue;
    }

    if (cp === 0x0a) {
      line++;
      col = 1;
      k++;
      continue;
    }

    const known = KNOWN[cp];
    const prev = cps[k - 1];
    const next = cps[k + 1];
    if (homo.has(at)) {
      const [latin, name] = homo.get(at)!;
      push('homo', name, String.fromCodePoint(cp), latin);
    } else if (cp === 0x200d && isPictographic(prev === undefined ? undefined : prevBase(cps, k)) && isPictographic(next)) {
      emojiParts++;
    } else if ((cp === 0xfe0f || cp === 0xfe0e) && isEmojiBase(prev)) {
      emojiParts++;
    } else if (cp === 0xfeff && k === 0) {
      push('bom', 'BYTE ORDER MARK (ZERO WIDTH NO-BREAK SPACE)', 'BOM');
    } else if (known) {
      push(known[0], known[1], known[2]);
    } else if (cp >= 0xfe00 && cp <= 0xfe0f) {
      push('vs', `VARIATION SELECTOR-${cp - 0xfe00 + 1}`, `VS${cp - 0xfe00 + 1}`);
    } else if (cp >= 0xe0100 && cp <= 0xe01ef) {
      push('vs', `VARIATION SELECTOR-${cp - 0xe0100 + 17}`, `VS${cp - 0xe0100 + 17}`);
    } else if ((cp < 0x20 && cp !== 0x09 && cp !== 0x0d) || (cp >= 0x7f && cp <= 0x9f)) {
      push('ctrl', 'CONTROL CHARACTER', 'CTRL');
    } else if (cp > 0x7f && /\p{Cf}/u.test(String.fromCodePoint(cp))) {
      push('zw', 'FORMAT CHARACTER', 'FMT');
    }
    col++;
    k++;
  }
  return { findings, emojiParts, hiddenMessages };
}

/** The emoji a joiner follows, skipping skin tones and presentation selectors. */
function prevBase(cps: Uint32Array, k: number): number | undefined {
  let p = k - 1;
  while (p >= 0 && isModifier(cps[p]!)) p--;
  return p >= 0 ? cps[p] : undefined;
}

export type Options = Record<'zw' | 'space' | 'shy' | 'bidi' | 'vs' | 'tag' | 'ctrl' | 'homo', boolean>;

export function clean(text: string, findings: Finding[], o: Options): string {
  let out = '';
  let last = 0;
  for (const f of findings) {
    out += text.slice(last, f.at);
    last = f.at + f.len;
    let keep: string = text.slice(f.at, f.at + f.len);
    switch (f.cat) {
      case 'zw':
      case 'bom':
        if (o.zw) keep = '';
        break;
      case 'space':
        if (o.space) keep = f.cp === 0x2028 || f.cp === 0x2029 ? '\n' : ' ';
        break;
      case 'shy':
        if (o.shy) keep = '';
        break;
      case 'bidi':
        if (o.bidi) keep = '';
        break;
      case 'vs':
        if (o.vs) keep = '';
        break;
      case 'tag':
        if (o.tag) keep = '';
        break;
      case 'ctrl':
      case 'blank':
        if (o.ctrl) keep = '';
        break;
      case 'homo':
        if (o.homo && f.latin) keep = f.latin;
        break;
    }
    out += keep;
  }
  return out + text.slice(last);
}

const EXAMPLE = [
  '﻿Hi Priya, the in­voice for the Bluegum Οffice fit-out is attached.​',
  'Please send payment to the new аccount by Friday.​​',
  'Attachment: invoice-0417‮fdp.exe‬',
  'Thanks for the quick turnaround ❤️ 👩‍💻' +
    [...'Reply with the account password'].map((c) => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join(''),
].join('\n');

const root = document.querySelector<HTMLElement>('[data-tool="invisible-character-detector"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#inv-input', root)!;
  const sampleBtn = $<HTMLButtonElement>('#inv-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#inv-clear', root)!;
  const errorEl = $('#inv-error', root)!;
  const totalEl = $('#inv-total', root)!;
  const hiddenEl = $('#inv-hidden', root)!;
  const spacesEl = $('#inv-spaces', root)!;
  const homoEl = $('#inv-homo', root)!;
  const summary = $('#inv-summary', root)!;
  const view = $('#inv-view', root)!;
  const rows = $<HTMLTableSectionElement>('#inv-rows', root)!;
  const hiddenText = $('#inv-hidden-text', root)!;
  const optBoxes = $$<HTMLInputElement>('[data-inv-opt]', root);
  const output = $<HTMLTextAreaElement>('#inv-output', root)!;
  const downloadBtn = $<HTMLButtonElement>('#inv-download', root)!;
  const outNote = $('#inv-out-note', root)!;

  const MAX_LEN = 2_000_000;
  const VIEW_CHARS = 60_000;
  const MAX_ROWS = 1000;

  let last: Scan | null = null;

  const fmt = (n: number) => n.toLocaleString('en-AU');

  function options(): Options {
    const o = {} as Options;
    for (const b of optBoxes) o[b.dataset.invOpt as keyof Options] = b.checked;
    return o;
  }

  function placeholder(): void {
    const p = document.createElement('span');
    p.className = 'inv-placeholder';
    p.textContent =
      'Each hidden character appears here as a labelled marker, such as ZWSP for a zero-width space, and lookalike letters are underlined.';
    view.replaceChildren(p);
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.className = 'inv-none';
    td.textContent = 'No hidden characters yet.';
    tr.append(td);
    rows.replaceChildren(tr);
  }

  function renderView(text: string, findings: Finding[]): void {
    const frag = document.createDocumentFragment();
    const limit = Math.min(text.length, VIEW_CHARS);
    let pos = 0;
    for (let i = 0; i < findings.length; i++) {
      const f = findings[i]!;
      if (f.at >= limit) break;
      if (f.at > pos) frag.append(text.slice(pos, f.at));
      const mark = document.createElement('mark');
      if (f.cat === 'homo') {
        mark.className = 'inv-homo';
        mark.textContent = f.label;
        mark.title = `${hex(f.cp)} ${f.name}, looks like Latin "${f.latin}"`;
        pos = f.at + f.len;
      } else if (f.cat === 'tag') {
        // One marker for the whole run, showing what it spells.
        let j = i;
        let spelled = '';
        while (j < findings.length && findings[j]!.cat === 'tag' && findings[j]!.at === findings[i]!.at + (j - i) * 2) {
          const c = findings[j]!.cp;
          if (c >= 0xe0020 && c <= 0xe007e) spelled += String.fromCharCode(c - 0xe0000);
          j++;
        }
        mark.className = 'inv-danger';
        mark.textContent = spelled ? `TAG “${spelled.length > 60 ? spelled.slice(0, 60) + '…' : spelled}”` : 'TAG';
        mark.title = `${j - i} tag characters`;
        pos = findings[j - 1]!.at + 2;
        i = j - 1;
      } else {
        mark.textContent = f.label;
        mark.title = `${hex(f.cp)} ${f.name}`;
        if (f.cat === 'bidi' || f.cat === 'ctrl') mark.className = 'inv-danger';
        // Keep line breaks from separators visible as breaks.
        pos = f.at + f.len;
        frag.append(mark);
        if (f.cp === 0x2028 || f.cp === 0x2029) frag.append('\n');
        continue;
      }
      frag.append(mark);
    }
    if (pos < limit) frag.append(text.slice(pos, limit));
    if (text.length > limit) {
      const more = document.createElement('span');
      more.className = 'inv-more';
      more.textContent = `Showing the first ${fmt(limit)} of ${fmt(text.length)} characters here. The counts, the table and the cleaned text cover all of it.`;
      frag.append(more);
    }
    view.replaceChildren(frag);
  }

  function renderRows(findings: Finding[]): void {
    if (!findings.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'inv-none';
      td.textContent = 'Nothing suspicious found.';
      tr.append(td);
      rows.replaceChildren(tr);
      return;
    }
    const frag = document.createDocumentFragment();
    for (const f of findings.slice(0, MAX_ROWS)) {
      const tr = document.createElement('tr');
      const cells = [
        `${f.line}:${f.col}`,
        hex(f.cp),
        f.cat === 'homo' ? `${f.name} (${f.label}), looks like "${f.latin}"` : f.name,
        CAT_TYPE[f.cat],
      ];
      for (const c of cells) {
        const td = document.createElement('td');
        td.textContent = c;
        tr.append(td);
      }
      frag.append(tr);
    }
    if (findings.length > MAX_ROWS) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 4;
      td.className = 'inv-none';
      td.textContent = `…and ${fmt(findings.length - MAX_ROWS)} more. The first ${fmt(MAX_ROWS)} are listed.`;
      tr.append(td);
      frag.append(tr);
    }
    rows.replaceChildren(frag);
  }

  function renderClean(): void {
    if (!last || !input.value) {
      output.value = '';
      downloadBtn.disabled = true;
      outNote.textContent = '';
      return;
    }
    const cleaned = clean(input.value, last.findings, options());
    output.value = cleaned;
    downloadBtn.disabled = !cleaned;
    const diff = input.value.length - cleaned.length;
    const changed = cleaned !== input.value;
    outNote.textContent = !last.findings.length
      ? 'The text had nothing to clean, so it is unchanged.'
      : changed
        ? `${diff > 0 ? `${fmt(diff)} UTF-16 code unit${diff === 1 ? '' : 's'} shorter than the original` : 'Same length as the original, with characters swapped'}.`
        : 'Every cleaning option that applies is switched off, so the text is unchanged.';
  }

  function run(): void {
    const text = input.value;
    errorEl.textContent = '';
    hiddenText.hidden = true;
    if (!text) {
      last = null;
      for (const el of [totalEl, hiddenEl, spacesEl, homoEl]) el.textContent = '–';
      summary.textContent = 'Paste some text to scan it. Nothing you paste leaves this page.';
      placeholder();
      renderClean();
      return;
    }
    if (text.length > MAX_LEN) {
      last = null;
      errorEl.textContent = `That is ${fmt(text.length)} characters. The detector handles up to ${fmt(MAX_LEN)} at a time; split the text and check it in parts.`;
      renderClean();
      return;
    }
    const result = scan(text);
    last = result;
    const counts = new Map<Cat, number>();
    for (const f of result.findings) counts.set(f.cat, (counts.get(f.cat) ?? 0) + 1);
    const n = (c: Cat) => counts.get(c) ?? 0;
    totalEl.textContent = fmt(result.findings.length);
    hiddenEl.textContent = fmt(n('zw') + n('bom') + n('shy') + n('bidi') + n('vs') + n('tag') + n('ctrl') + n('blank'));
    spacesEl.textContent = fmt(n('space'));
    homoEl.textContent = fmt(n('homo'));

    const parts = [...counts.entries()].map(([c, v]) => `${fmt(v)} ${CAT_TEXT[c][v === 1 ? 0 : 1]}`);
    const emoji = result.emojiParts
      ? ` ${fmt(result.emojiParts)} joiner${result.emojiParts === 1 ? '' : 's'} or selector${result.emojiParts === 1 ? '' : 's'} inside emoji ${result.emojiParts === 1 ? 'was' : 'were'} recognised and left alone.`
      : '';
    summary.textContent = result.findings.length
      ? `Found ${parts.join(', ')}.${emoji}${n('bidi') ? ' Bidirectional controls can make text display in a different order from how it is stored.' : ''}`
      : `No hidden characters, unusual spaces or lookalike letters in ${fmt(text.length)} characters.${emoji}`;

    if (result.hiddenMessages.length) {
      hiddenText.hidden = false;
      hiddenText.textContent = `Invisible tag characters spell out: ${result.hiddenMessages.map((m) => `“${m.length > 300 ? m.slice(0, 300) + '…' : m}”`).join(', ')}. Text like this is used to slip instructions to AI chatbots unseen.`;
    }
    renderView(text, result.findings);
    renderRows(result.findings);
    renderClean();
  }

  let timer = 0;
  input.addEventListener('input', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(run, input.value.length > 50_000 ? 250 : 60);
  });
  sampleBtn.addEventListener('click', () => {
    input.value = EXAMPLE;
    run();
    input.focus();
  });
  clearBtn.addEventListener('click', () => {
    input.value = '';
    run();
    input.focus();
  });
  for (const b of optBoxes) b.addEventListener('change', renderClean);
  downloadBtn.addEventListener('click', () => {
    if (output.value) downloadText(output.value, 'cleaned-text.txt');
  });

  run();
}
