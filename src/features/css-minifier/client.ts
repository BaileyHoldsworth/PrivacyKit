import { $, $$, onInput } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';

// ================================================================ tokenizer
//
// A small CSS tokenizer modelled on CSS Syntax Level 3. It only has to be
// precise about the things that decide whether whitespace may go: strings,
// comments, unquoted url(), escapes (Tailwind's `.md\:flex`, `.\31 0`) and
// punctuation. Every token keeps its exact source text, so anything the
// minifier does not deliberately change comes out byte for byte.

export type TokType = 'ws' | 'comment' | 'string' | 'url' | 'word' | 'punct';
export interface Tok {
  t: TokType;
  v: string;
  line: number;
  loud?: boolean;
}
export interface Issue {
  line: number;
  msg: string;
}

const PUNCT = new Set(['{', '}', '(', ')', '[', ']', ';', ':', ',', '>', '+', '~', '!', '=', '*', '&', '|', '^', '$', '<', '/']);
const isWs = (c: string): boolean => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';
const isHex = (c: string): boolean => /[0-9a-fA-F]/.test(c);

export function tokenize(css: string): { tokens: Tok[]; issues: Issue[] } {
  const tokens: Tok[] = [];
  const issues: Issue[] = [];
  const n = css.length;
  let i = 0;
  let line = 1;
  const countLines = (s: string): void => {
    for (let k = 0; k < s.length; k++) if (s.charCodeAt(k) === 10) line++;
  };
  const push = (t: TokType, start: number, end: number, extra?: Partial<Tok>): void => {
    const v = css.slice(start, end);
    tokens.push({ t, v, line, ...extra });
    countLines(v);
  };

  // An escape: backslash plus 1-6 hex digits and one optional whitespace
  // character (which belongs to the escape), or backslash plus any one char.
  const escapeEnd = (j: number): number => {
    let k = j + 1;
    if (k >= n) return k;
    if (isHex(css[k]!)) {
      let m = 0;
      while (k < n && m < 6 && isHex(css[k]!)) {
        k++;
        m++;
      }
      if (k < n && isWs(css[k]!)) k += css[k] === '\r' && css[k + 1] === '\n' ? 2 : 1;
      return k;
    }
    return k + 1;
  };

  while (i < n) {
    const c = css[i]!;
    if (isWs(c)) {
      let j = i + 1;
      while (j < n && isWs(css[j]!)) j++;
      push('ws', i, j);
      i = j;
      continue;
    }
    if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      if (end === -1) {
        issues.push({ line, msg: 'Comment is never closed with */, so everything after it is treated as comment.' });
        push('comment', i, n, { loud: css[i + 2] === '!' });
        i = n;
      } else {
        push('comment', i, end + 2, { loud: css[i + 2] === '!' });
        i = end + 2;
      }
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let closed = false;
      while (j < n) {
        const d = css[j]!;
        if (d === '\\') {
          j += 2;
          continue;
        }
        if (d === c) {
          j++;
          closed = true;
          break;
        }
        if (d === '\n') break;
        j++;
      }
      if (!closed) issues.push({ line, msg: 'String is not closed before the end of the line.' });
      push('string', i, Math.min(j, n));
      i = Math.min(j, n);
      continue;
    }
    if (PUNCT.has(c)) {
      push('punct', i, i + 1);
      i++;
      continue;
    }
    // A word: identifiers, numbers, dimensions, hashes, at-keywords.
    let j = i;
    while (j < n) {
      const d = css[j]!;
      if (d === '\\') {
        j = escapeEnd(j);
        continue;
      }
      if (isWs(d) || PUNCT.has(d) || d === '"' || d === "'") break;
      j++;
    }
    const word = css.slice(i, j);
    // url( with an unquoted argument is a single token whose body is raw text:
    // comments and quotes inside it mean nothing.
    if (/^url$/i.test(word) && css[j] === '(') {
      let k = j + 1;
      while (k < n && isWs(css[k]!)) k++;
      if (css[k] !== '"' && css[k] !== "'") {
        let m = k;
        while (m < n && css[m] !== ')') m += css[m] === '\\' ? 2 : 1;
        if (m >= n) {
          issues.push({ line, msg: 'url( is never closed with ).' });
          push('url', i, n);
          i = n;
        } else {
          push('url', i, m + 1);
          i = m + 1;
        }
        continue;
      }
    }
    push('word', i, j);
    i = j;
  }
  return { tokens, issues };
}

// =================================================================== parser

export type Node =
  | { k: 'comment'; v: string; loud: boolean }
  | { k: 'block'; prelude: Tok[]; at: boolean; children: Node[]; line: number }
  | { k: 'stmt'; toks: Tok[]; at: boolean }
  | { k: 'decl'; name: Tok[]; value: Tok[]; custom: boolean };

const significant = (t: Tok): boolean => t.t !== 'ws' && t.t !== 'comment';

function trimToks(toks: Tok[]): Tok[] {
  let a = 0;
  let b = toks.length;
  while (a < b && toks[a]!.t === 'ws') a++;
  while (b > a && toks[b - 1]!.t === 'ws') b--;
  return toks.slice(a, b);
}

export function parse(tokens: Tok[], issues: Issue[]): Node[] {
  let i = 0;

  function block(depth: number, openLine: number): Node[] {
    const out: Node[] = [];
    while (i < tokens.length) {
      const tok = tokens[i]!;
      if (tok.t === 'ws') {
        i++;
        continue;
      }
      if (tok.t === 'comment') {
        out.push({ k: 'comment', v: tok.v, loud: !!tok.loud });
        i++;
        continue;
      }
      if (tok.t === 'punct' && tok.v === '}') {
        i++;
        if (depth > 0) return out;
        issues.push({ line: tok.line, msg: 'Extra } with no block to close; it was dropped.' });
        continue;
      }
      if (tok.t === 'punct' && tok.v === ';') {
        if (depth === 0) {
          issues.push({
            line: tok.line,
            msg: 'Stray ; between rules. Browsers treat it as part of the next selector and drop that rule; the output removes it.',
          });
        }
        i++;
        continue;
      }
      // Custom properties may hold {} blocks in their value, so braces nest.
      let custom = false;
      if (tok.t === 'word' && tok.v.startsWith('--')) {
        let k = i + 1;
        while (k < tokens.length && !significant(tokens[k]!)) k++;
        custom = tokens[k]?.t === 'punct' && tokens[k]!.v === ':';
      }
      const start = i;
      const startLine = tok.line;
      let level = 0;
      let end: ';' | '{' | '}' | 'eof' = 'eof';
      while (i < tokens.length) {
        const t = tokens[i]!;
        if (t.t === 'punct') {
          const v = t.v;
          if (v === '(' || v === '[' || (custom && v === '{')) level++;
          else if (v === ')' || v === ']' || (custom && v === '}' && level > 0)) level = Math.max(0, level - 1);
          else if (level === 0 && (v === ';' || v === '{' || v === '}')) {
            end = v;
            break;
          }
        }
        i++;
      }
      if (level > 0 && end === 'eof') issues.push({ line: startLine, msg: 'A ( or [ opened here is never closed.' });
      const toks = trimToks(tokens.slice(start, i));
      const at = toks[0]?.t === 'word' && toks[0].v.startsWith('@');
      if (end === '{') {
        i++;
        const children = block(depth + 1, startLine);
        out.push({ k: 'block', prelude: toks, at, children, line: startLine });
        continue;
      }
      if (end === ';') i++;
      // '}' is left for the loop above, which closes this block.
      if (!toks.length) continue;
      if (at) {
        out.push({ k: 'stmt', toks, at: true });
        continue;
      }
      let colon = -1;
      let lv = 0;
      for (let k = 0; k < toks.length; k++) {
        const t = toks[k]!;
        if (t.t !== 'punct') continue;
        if (t.v === '(' || t.v === '[') lv++;
        else if (t.v === ')' || t.v === ']') lv--;
        else if (t.v === ':' && lv === 0) {
          colon = k;
          break;
        }
      }
      if (colon > 0) {
        out.push({
          k: 'decl',
          name: trimToks(toks.slice(0, colon)),
          value: trimToks(toks.slice(colon + 1)),
          custom,
        });
      } else {
        out.push({ k: 'stmt', toks, at: false });
      }
    }
    if (depth > 0) issues.push({ line: openLine, msg: 'A { opened here is never closed with }.' });
    return out;
  }

  return block(0, 1);
}

// ================================================================== output

type Ctx = 'sel' | 'at' | 'value' | 'custom' | 'other';

export interface MinifyOptions {
  keepLoud: boolean;
  shortenHex: boolean;
  zeroUnits: boolean;
}

const ZERO_LENGTH =
  /^[+-]?(?:0+\.?0*|\.0+)(?:px|em|rem|ex|ch|vw|vh|vmin|vmax|vi|vb|svh|lvh|dvh|svw|lvw|dvw|cqw|cqh|cqi|cqb|cqmin|cqmax|cm|mm|q|in|pt|pc|lh|rlh)$/i;
// Properties where a bare 0 is read as a different component (flex, columns,
// font) or as a <number> rather than a length (line-height, tab-size), and
// @property's initial-value, which is matched against a declared syntax.
const NO_ZERO_STRIP = new Set([
  'flex',
  '-webkit-flex',
  '-ms-flex',
  '-webkit-box-flex',
  'columns',
  '-webkit-columns',
  '-moz-columns',
  'font',
  'line-height',
  'tab-size',
  '-moz-tab-size',
  'initial-value',
]);

function shortHex(v: string): string {
  const m = /^#([0-9a-f]{6}|[0-9a-f]{8})$/i.exec(v);
  if (!m) return v;
  const h = m[1]!.toLowerCase();
  for (let k = 0; k < h.length; k += 2) if (h[k] !== h[k + 1]) return v;
  let s = '#';
  for (let k = 0; k < h.length; k += 2) s += h[k];
  return s;
}

const IDENT_CHAR = /[A-Za-z0-9_\-\\\u0080-\uffff]/;

/**
 * A removed comment still separates tokens, so `1px/**\/2px` must not become
 * `1px2px`. True when gluing the two texts would merge them into one token.
 */
function wouldMerge(prev: string, next: string): boolean {
  const a = prev[prev.length - 1] ?? '';
  const b = next[0] ?? '';
  if (IDENT_CHAR.test(a) && (IDENT_CHAR.test(b) || b === '(')) return true;
  if (/[0-9]/.test(a) && (b === '%' || (b === '.' && /[0-9]/.test(next[1] ?? '')))) return true;
  return false;
}

interface JoinOpts {
  mode: 'min' | 'pretty';
  keepComments: boolean;
  keepLoud: boolean;
  transform?: (v: string, depth: number) => string;
}

/** Join a statement's tokens, deciding which whitespace survives. */
function joinTokens(toks: Tok[], ctx: Ctx, o: JoinOpts): string {
  let out = '';
  let prev: Tok | undefined;
  let gap: 'none' | 'ws' | 'comment' = 'none';
  const stack: string[] = [];
  for (const tok of toks) {
    if (tok.t === 'ws') {
      gap = 'ws';
      continue;
    }
    if (tok.t === 'comment' && !(o.keepComments || (o.keepLoud && tok.loud))) {
      if (gap === 'none') gap = 'comment';
      continue;
    }
    const top = stack.length ? stack[stack.length - 1]! : null;
    let space = false;
    if (prev) {
      if (gap === 'ws') space = keepSpace(prev, tok, ctx, top, o.mode);
      else if (gap === 'comment') space = wouldMerge(prev.v, tok.v);
      if (o.mode === 'pretty') space = space || forceSpace(prev, tok, ctx, top);
    }
    let v = tok.v;
    if (tok.t === 'url') v = tidyUrl(v);
    else if (tok.t === 'word' && o.transform) v = o.transform(v, stack.length);
    if (space) out += ' ';
    else if (out.endsWith('/') && v.startsWith('*')) out += ' ';
    out += v;
    if (tok.t === 'punct') {
      if (tok.v === '(' || tok.v === '[') stack.push(tok.v);
      else if ((tok.v === ')' || tok.v === ']') && stack.length) stack.pop();
    }
    prev = tok;
    gap = 'none';
  }
  return out;
}

/** url(  a.png  ) to url(a.png): space just inside the parentheses is not part of the URL. */
function tidyUrl(v: string): string {
  const m = /^(url\()\s*([\s\S]*?)\s*\)$/i.exec(v);
  return m ? `${m[1]}${m[2]})` : v;
}

const isComb = (v: string): boolean => v === '>' || v === '+' || v === '~';

function keepSpace(p: Tok, nx: Tok, ctx: Ctx, top: string | null, mode: 'min' | 'pretty'): boolean {
  if (ctx === 'custom') return true;
  const pv = p.t === 'punct' ? p.v : '';
  const nv = nx.t === 'punct' ? nx.v : '';
  if (pv === '(' || pv === '[' || nv === ')' || nv === ']') return false;
  if (nv === ',' || nv === ';') return false;
  if (ctx === 'sel' && top === '[' && (pv || nv)) return false;
  if (mode === 'pretty') {
    if (ctx === 'at' && top === '(' && nv === ':') return false;
    if (ctx === 'value' && pv === '!') return false;
    return true;
  }
  if (pv === ',' || pv === '{' || pv === '}' || pv === ';' || nv === '{' || nv === '}') return false;
  switch (ctx) {
    case 'sel':
      if (top === null) return !isComb(pv) && !isComb(nv);
      return true;
    case 'at':
      return !(top === '(' && pv === ':');
    case 'value':
      if (pv === '/' || nv === '/' || pv === '!' || nv === '!') return false;
      return true;
    default:
      return true;
  }
}

/** Spaces the beautifier adds even where the source had none. */
function forceSpace(p: Tok, nx: Tok, ctx: Ctx, top: string | null): boolean {
  if (ctx === 'custom') return false;
  const pv = p.t === 'punct' ? p.v : '';
  const nv = nx.t === 'punct' ? nx.v : '';
  if (pv === ',' && nv !== ')' && nv !== ']') return true;
  // `~=` and friends only occur inside [ ], so at top level these are combinators.
  if (ctx === 'sel' && top === null && (isComb(pv) || isComb(nv))) return true;
  if (ctx === 'at' && top === '(' && pv === ':') return true;
  if (ctx === 'value' && nv === '!') return true;
  return false;
}

function valueTransform(prop: string, o: MinifyOptions, value: Tok[]): ((v: string, depth: number) => string) | undefined {
  if (!o.shortenHex && !o.zeroUnits) return undefined;
  // Old IE filters (progid:...) take 8-digit ARGB colours, which must stay long.
  if (value.some((t) => t.t === 'word' && /^progid$/i.test(t.v))) return undefined;
  const noZero = NO_ZERO_STRIP.has(prop.toLowerCase());
  return (v, depth) => {
    if (o.shortenHex && v.startsWith('#')) return shortHex(v);
    // Inside calc(), min() and other functions a unitless 0 is a <number>,
    // not a length, and `calc(0 + 1em)` is invalid, so only top level.
    if (o.zeroUnits && depth === 0 && !noZero && ZERO_LENGTH.test(v)) return '0';
    return v;
  };
}

const nameOf = (toks: Tok[]): string =>
  toks
    .filter(significant)
    .map((t) => t.v)
    .join('');

export function minify(css: string, o: MinifyOptions): { css: string; issues: Issue[] } {
  const { tokens, issues } = tokenize(css);
  const nodes = parse(tokens, issues);
  const jo = (extra?: Partial<JoinOpts>): JoinOpts => ({ mode: 'min', keepComments: false, keepLoud: o.keepLoud, ...extra });

  function emit(list: Node[], inBlock: boolean): string {
    const parts: string[] = [];
    for (const node of list) {
      switch (node.k) {
        case 'comment':
          if (o.keepLoud && node.loud) parts.push(node.v);
          break;
        case 'block':
          parts.push(`${joinTokens(node.prelude, node.at ? 'at' : 'sel', jo())}{${emit(node.children, true)}}`);
          break;
        case 'stmt':
          parts.push(`${joinTokens(node.toks, node.at ? 'at' : 'other', jo())};`);
          break;
        case 'decl': {
          const prop = nameOf(node.name);
          const value = node.custom
            ? joinTokens(node.value, 'custom', jo())
            : joinTokens(node.value, 'value', jo({ transform: valueTransform(prop, o, node.value) }));
          parts.push(`${prop}:${value};`);
          break;
        }
      }
    }
    // The last declaration in a block needs no semicolon.
    if (inBlock && parts.length) {
      const last = list.filter((x) => x.k !== 'comment' || (o.keepLoud && x.loud)).pop();
      if (last && (last.k === 'decl' || (last.k === 'stmt' && !last.at))) parts[parts.length - 1] = parts[parts.length - 1]!.replace(/;$/, '');
    }
    return parts.join('');
  }

  return { css: emit(nodes, false), issues };
}

/** Split a selector list on its top-level commas. */
function splitTopCommas(toks: Tok[]): Tok[][] {
  const out: Tok[][] = [[]];
  let lv = 0;
  for (const t of toks) {
    if (t.t === 'punct') {
      if (t.v === '(' || t.v === '[') lv++;
      else if (t.v === ')' || t.v === ']') lv--;
      else if (t.v === ',' && lv === 0) {
        out.push([]);
        continue;
      }
    }
    out[out.length - 1]!.push(t);
  }
  return out.map(trimToks).filter((x) => x.length);
}

/** Re-indent a multi-line comment's continuation lines to the new level. */
function indentComment(v: string): string {
  return v.replace(/\r\n?/g, '\n');
}

export function beautify(css: string, indentUnit: string): { css: string; issues: Issue[] } {
  const { tokens, issues } = tokenize(css);
  const nodes = parse(tokens, issues);
  const jo: JoinOpts = { mode: 'pretty', keepComments: true, keepLoud: true };
  const lines: string[] = [];

  function emit(list: Node[], level: number): void {
    const ind = indentUnit.repeat(level);
    let prevKind: Node['k'] | null = null;
    for (const node of list) {
      const isBlock = node.k === 'block';
      if (prevKind && (isBlock || prevKind === 'block') && !(prevKind === 'comment' && isBlock)) lines.push('');
      switch (node.k) {
        case 'comment':
          lines.push(ind + indentComment(node.v));
          break;
        case 'block': {
          let head: string;
          if (node.at) {
            head = ind + joinTokens(node.prelude, 'at', jo);
          } else {
            const sels = splitTopCommas(node.prelude).map((s) => joinTokens(s, 'sel', jo));
            head = sels.map((s, k) => ind + s + (k < sels.length - 1 ? ',' : '')).join('\n');
          }
          if (!node.children.length) {
            lines.push(`${head} {}`);
          } else {
            lines.push(`${head} {`);
            emit(node.children, level + 1);
            lines.push(`${ind}}`);
          }
          break;
        }
        case 'stmt':
          lines.push(`${ind}${joinTokens(node.toks, node.at ? 'at' : 'other', jo)};`);
          break;
        case 'decl': {
          const prop = nameOf(node.name);
          const value = node.custom
            ? node.value.map((t) => t.v).join('').trim()
            : joinTokens(node.value, 'value', jo);
          lines.push(`${ind}${prop}: ${value};`);
          break;
        }
      }
      prevKind = node.k;
    }
  }

  emit(nodes, 0);
  return { css: lines.join('\n') + (lines.length ? '\n' : ''), issues };
}

/** Flags `//` line comments, which are Sass/Less syntax and not CSS. */
export function looksLikePreprocessor(css: string): boolean {
  const stripped = css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|url\([^)]*\)/gi, '');
  return /(^|[\s;{}])\/\/[^\n]*/.test(stripped) || /(^|\n)\s*\$[\w-]+\s*:/.test(stripped);
}

export const SAMPLE = `/*! Harbour theme v2.1 | MIT licence */
:root {
  --brand: #3366ff;
  --gap: calc(1rem + 2px);
}

/* Card layout */
.card > .card__title,
.card:hover .card__meta {
  color: #333333;
  margin: 0px auto 0.5rem;
  padding: 0px calc(var(--gap) - 4px);
  background: url( "img/wave.svg" ) no-repeat, #FFFFFF;
  font: 600 14px / 1.4 "Helvetica Neue", Arial, sans-serif;
}

@media (max-width: 640px) {
  .card { transition: opacity 0s ease, transform .2s; }
}
`;

export const DEFAULT_OPTIONS: MinifyOptions = { keepLoud: true, shortenHex: true, zeroUnits: true };

// ===================================================================== DOM

const LIVE_LIMIT = 200_000;

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="css-minifier"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const input = $<HTMLTextAreaElement>('#cssm-input', root)!;
  const output = $<HTMLTextAreaElement>('#cssm-output', root)!;
  const modeRadios = $$<HTMLInputElement>('input[name="cssm-mode"]', root);
  const minOpts = $('#cssm-min-opts', root)!;
  const prettyOpts = $('#cssm-pretty-opts', root)!;
  const keepLoud = $<HTMLInputElement>('#cssm-loud', root)!;
  const hex = $<HTMLInputElement>('#cssm-hex', root)!;
  const zero = $<HTMLInputElement>('#cssm-zero', root)!;
  const indentSel = $<HTMLSelectElement>('#cssm-indent', root)!;
  const runBtn = $<HTMLButtonElement>('#cssm-run', root)!;
  const issuesEl = $('#cssm-issues', root)!;
  const outLabel = $('#cssm-output-label', root)!;
  const statIn = $('#cssm-stat-in', root)!;
  const statOut = $('#cssm-stat-out', root)!;
  const statSaved = $('#cssm-stat-saved', root)!;
  const statGzip = $('#cssm-stat-gzip', root)!;
  const fileInput = $<HTMLInputElement>('#cssm-file', root)!;
  let fileName = 'styles';
  let gzipToken = 0;

  const mode = (): 'min' | 'pretty' => (modeRadios.find((r) => r.checked)?.value === 'pretty' ? 'pretty' : 'min');
  const bytes = (s: string): number => new TextEncoder().encode(s).length;

  async function gzipSize(text: string): Promise<number | null> {
    if (typeof CompressionStream === 'undefined') return null;
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
    return (await new Response(stream).arrayBuffer()).byteLength;
  }

  function syncControls(): void {
    const m = mode();
    minOpts.hidden = m !== 'min';
    prettyOpts.hidden = m !== 'pretty';
    runBtn.textContent = m === 'min' ? 'Minify CSS' : 'Beautify CSS';
    outLabel.textContent = m === 'min' ? 'Minified CSS' : 'Beautified CSS';
  }

  function run(): void {
    const css = input.value;
    if (!css.trim()) {
      output.value = '';
      issuesEl.textContent = '';
      for (const el of [statIn, statOut, statSaved, statGzip]) el.textContent = '–';
      return;
    }
    let result: { css: string; issues: Issue[] };
    try {
      result =
        mode() === 'min'
          ? minify(css, { keepLoud: keepLoud.checked, shortenHex: hex.checked, zeroUnits: zero.checked })
          : beautify(css, indentSel.value === 'tab' ? '\t' : ' '.repeat(Number(indentSel.value)));
    } catch {
      issuesEl.textContent = 'Something in this stylesheet could not be processed. Check for unusual syntax near the end.';
      return;
    }
    output.value = result.css;
    const notes = result.issues.slice(0, 4).map((x) => `Line ${x.line}: ${x.msg}`);
    if (result.issues.length > 4) notes.push(`and ${result.issues.length - 4} more.`);
    if (looksLikePreprocessor(css)) {
      notes.unshift('This looks like Sass or Less (// comments or $variables). Compile it to CSS first; line comments are not valid CSS.');
    }
    issuesEl.textContent = notes.join(' ');

    const a = bytes(css);
    const b = bytes(result.css);
    statIn.textContent = formatBytes(a);
    statOut.textContent = formatBytes(b);
    const pct = a ? ((a - b) / a) * 100 : 0;
    statSaved.textContent = pct >= 0 ? `${pct.toFixed(1)}%` : `+${(-pct).toFixed(1)}% larger`;
    const token = ++gzipToken;
    statGzip.textContent = '…';
    void gzipSize(result.css).then((g) => {
      if (token === gzipToken) statGzip.textContent = g === null ? 'n/a' : formatBytes(g);
    });
  }

  function maybeRun(): void {
    if (input.value.length > LIVE_LIMIT) {
      issuesEl.textContent = `This stylesheet is over ${formatBytes(LIVE_LIMIT)}, so live updates are paused. Press ${runBtn.textContent} to process it.`;
      return;
    }
    run();
  }

  // Big inputs run on demand; the status is painted first so a multi-second
  // job never looks like a frozen page.
  function runLarge(): void {
    if (input.value.length <= LIVE_LIMIT) {
      run();
      return;
    }
    runBtn.disabled = true;
    issuesEl.textContent = 'Working on it…';
    requestAnimationFrame(() =>
      setTimeout(() => {
        run();
        runBtn.disabled = false;
      }, 0)
    );
  }

  onInput(input, maybeRun, 200);
  runBtn.addEventListener('click', runLarge);
  for (const r of modeRadios) r.addEventListener('change', () => (syncControls(), maybeRun()));
  for (const el of [keepLoud, hex, zero]) el.addEventListener('change', maybeRun);
  indentSel.addEventListener('change', maybeRun);

  $('#cssm-sample', root)!.addEventListener('click', () => {
    input.value = SAMPLE;
    fileName = 'styles';
    run();
    input.focus();
  });
  $('#cssm-clear', root)!.addEventListener('click', () => {
    input.value = '';
    run();
    input.focus();
  });
  $('#cssm-open', root)!.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      showToast('That file is over 20 MB, too large to process in the browser comfortably', 'error');
      return;
    }
    input.value = await file.text();
    fileName = file.name.replace(/(\.min)?\.(css|scss|less|txt)$/i, '') || 'styles';
    runLarge();
  });
  $('#cssm-download', root)!.addEventListener('click', () => {
    if (!output.value) {
      showToast('Nothing to download yet; paste some CSS first', 'error');
      return;
    }
    downloadText(output.value, mode() === 'min' ? `${fileName}.min.css` : `${fileName}.css`, 'text/css');
  });

  syncControls();
  runBtn.disabled = false;
  run();
}
