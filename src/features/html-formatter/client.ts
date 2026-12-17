import { $, $$, onInput } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';

// ================================================================== model
//
// A forgiving HTML parser written for formatting, not rendering. It keeps the
// exact source text of anything it must not touch (comments, raw text, <pre>),
// applies the HTML rules for optional end tags (<li>, <p>, <td>...) so the
// tree has the same shape a browser builds, and never executes or fetches
// anything: it is string processing only.

export interface Attr {
  name: string;
  value: string | null;
  quote: '"' | "'" | '';
}
export interface El {
  kind: 'el';
  name: string;
  lname: string;
  attrs: Attr[];
  selfClose: boolean;
  children: HNode[];
  closed: boolean;
  foreign: boolean;
  start: number;
  end: number;
  line: number;
}
export type HNode =
  | El
  | { kind: 'text'; v: string }
  | { kind: 'comment'; v: string }
  | { kind: 'doctype'; v: string }
  | { kind: 'cdata'; v: string }
  | { kind: 'pi'; v: string }
  | { kind: 'raw'; v: string }
  | { kind: 'stray'; v: string };

export interface Issue {
  line: number;
  msg: string;
}

const set = (s: string): Set<string> => new Set(s.split(' '));

export const VOID = set('area base br col embed hr img input link meta source track wbr param keygen basefont bgsound frame');
// Content kept byte for byte: raw text, escapable raw text and <noscript>.
const RAW = set('script style textarea title xmp iframe noembed noframes noscript');
// Elements whose whole source (tags included) is copied verbatim.
const VERBATIM = set('pre listing plaintext');
export const BLOCK = set(
  'html head body title meta link base style script noscript template div p h1 h2 h3 h4 h5 h6 header footer main nav ' +
    'section article aside address blockquote figure figcaption details summary dialog ul ol li dl dt dd menu table ' +
    'caption colgroup col thead tbody tfoot tr td th form fieldset legend hr pre listing plaintext xmp center hgroup ' +
    'search frameset frame dir'
);
// HTML elements whose children are laid out one per line, like SVG: the
// whitespace between <option>s is never rendered.
const STRUCT_HTML = set('select datalist optgroup');
// Closing a <p> is implied by the start of any of these.
const P_CLOSERS = set(
  'address article aside blockquote center details dialog dir div dl fieldset figcaption figure footer form h1 h2 h3 ' +
    'h4 h5 h6 header hgroup hr main menu nav ol p pre listing section search summary table ul'
);
const SCOPE_STOP = set('html body table td th caption template button object marquee applet svg math');
// Ending these without an end tag is legal HTML, so no warning.
const OPTIONAL_END = set('p li dt dd option optgroup tr td th thead tbody tfoot colgroup caption rb rt rtc rp html head body');
const HEAD_CONTENT = set('meta link title style script base noscript template');
// SVG elements whose text content renders: whitespace matters inside them.
const SVG_TEXT = set('text tspan textpath title desc a');

const isWs = (c: string): boolean => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';

export function parseHtml(src: string): { root: HNode[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const root: El = {
    kind: 'el',
    name: '#root',
    lname: '#root',
    attrs: [],
    selfClose: false,
    children: [],
    closed: true,
    foreign: false,
    start: 0,
    end: src.length,
    line: 1,
  };
  const stack: El[] = [root];
  const n = src.length;
  let i = 0;
  let line = 1;
  let lineAt = 0; // offset up to which `line` has been counted

  const lineOf = (pos: number): number => {
    for (; lineAt < pos; lineAt++) if (src.charCodeAt(lineAt) === 10) line++;
    return line;
  };
  const top = (): El => stack[stack.length - 1]!;
  const add = (node: HNode): void => {
    const parent = top();
    const last = parent.children[parent.children.length - 1];
    if (node.kind === 'text' && last && last.kind === 'text') last.v += node.v;
    else parent.children.push(node);
  };

  /** Pop elements above index `k` (and `k` itself), recording where they ended. */
  function popTo(k: number): void {
    while (stack.length > k) stack.pop()!.end = i;
  }

  /** Pop up to and including the nearest open element named in `names`, stopping at a scope boundary. */
  function closeIfOpen(names: Set<string>, stop: Set<string>): void {
    for (let k = stack.length - 1; k > 0; k--) {
      const el = stack[k]!;
      if (names.has(el.lname)) {
        popTo(k);
        return;
      }
      if (stop.has(el.lname) || el.foreign) return;
    }
  }

  function impliedEnds(lname: string): void {
    if (top().foreign) return;
    // Body content (or <body> itself) ends an unclosed <head>, as in a browser.
    if (top().lname === 'head' && !HEAD_CONTENT.has(lname)) popTo(stack.length - 1);
    if (P_CLOSERS.has(lname)) closeIfOpen(set('p'), SCOPE_STOP);
    switch (lname) {
      case 'li':
        closeIfOpen(set('li'), new Set([...SCOPE_STOP, 'ul', 'ol', 'menu']));
        break;
      case 'dt':
      case 'dd':
        closeIfOpen(set('dt dd'), new Set([...SCOPE_STOP, 'dl']));
        break;
      case 'option':
        if (top().lname === 'option') popTo(stack.length - 1);
        break;
      case 'optgroup':
        if (top().lname === 'option') popTo(stack.length - 1);
        if (top().lname === 'optgroup') popTo(stack.length - 1);
        break;
      case 'tr':
        closeIfOpen(set('tr'), set('table thead tbody tfoot html template'));
        break;
      case 'td':
      case 'th':
        closeIfOpen(set('td th'), set('tr table html template'));
        break;
      case 'thead':
      case 'tbody':
      case 'tfoot':
        closeIfOpen(set('thead tbody tfoot'), set('table html template'));
        break;
    }
  }

  while (i < n) {
    if (src[i] !== '<') {
      const j = src.indexOf('<', i + 1);
      const end = j === -1 ? n : j;
      add({ kind: 'text', v: src.slice(i, end) });
      i = end;
      continue;
    }
    const startLine = lineOf(i);
    const next = src[i + 1] ?? '';
    // <!-- comment -->, with the HTML rule that <!--> and <!---> are empty comments.
    if (src.startsWith('<!--', i)) {
      let end: number;
      if (src.startsWith('>', i + 4)) end = i + 5;
      else if (src.startsWith('->', i + 4)) end = i + 6;
      else {
        const close = src.indexOf('-->', i + 4);
        if (close === -1) {
          issues.push({ line: startLine, msg: 'Comment is never closed with -->; the rest of the document is part of it.' });
          end = n;
        } else end = close + 3;
      }
      add({ kind: 'comment', v: src.slice(i, end) });
      i = end;
      continue;
    }
    if (src.startsWith('<![CDATA[', i)) {
      const close = src.indexOf(']]>', i);
      const end = close === -1 ? n : close + 3;
      add({ kind: 'cdata', v: src.slice(i, end) });
      i = end;
      continue;
    }
    if (next === '!') {
      const close = src.indexOf('>', i);
      const end = close === -1 ? n : close + 1;
      const v = src.slice(i, end);
      add(/^<!doctype/i.test(v) ? { kind: 'doctype', v } : { kind: 'comment', v });
      i = end;
      continue;
    }
    if (next === '?') {
      // <?xml ...?> or a server-side template tag such as <?php ... ?>
      let close = src.indexOf('?>', i + 2);
      let end = close === -1 ? -1 : close + 2;
      if (end === -1) {
        close = src.indexOf('>', i);
        end = close === -1 ? n : close + 1;
      }
      add({ kind: 'pi', v: src.slice(i, end) });
      i = end;
      continue;
    }
    if (next === '/' && /[A-Za-z]/.test(src[i + 2] ?? '')) {
      const close = src.indexOf('>', i);
      if (close === -1) {
        add({ kind: 'text', v: src.slice(i) });
        issues.push({ line: startLine, msg: 'End tag is cut off before its >.' });
        i = n;
        continue;
      }
      const raw = src.slice(i, close + 1);
      const name = /^<\/([^\s/>]+)/.exec(raw)![1]!;
      const lname = name.toLowerCase();
      let k = stack.length - 1;
      while (k > 0 && stack[k]!.lname !== lname) k--;
      if (k === 0) {
        add({ kind: 'stray', v: raw });
        issues.push({ line: startLine, msg: `</${name}> has no matching open tag.` });
      } else {
        for (let m = stack.length - 1; m > k; m--) {
          const el = stack[m]!;
          if (!OPTIONAL_END.has(el.lname)) {
            issues.push({ line: el.line, msg: `<${el.name}> is never closed; </${name}> on line ${startLine} ends it.` });
          }
          el.end = i;
        }
        const el = stack[k]!;
        el.closed = true;
        el.end = close + 1;
        stack.length = k;
      }
      i = close + 1;
      continue;
    }
    if (!/[A-Za-z]/.test(next)) {
      add({ kind: 'text', v: '<' });
      i++;
      continue;
    }

    // ---- start tag
    let j = i + 1;
    while (j < n && !isWs(src[j]!) && src[j] !== '/' && src[j] !== '>') j++;
    const name = src.slice(i + 1, j);
    const attrs: Attr[] = [];
    let selfClose = false;
    let ended = false;
    while (j < n) {
      while (j < n && isWs(src[j]!)) j++;
      const c = src[j];
      if (c === '>') {
        j++;
        ended = true;
        break;
      }
      if (c === '/') {
        if (src[j + 1] === '>') {
          selfClose = true;
          j += 2;
          ended = true;
          break;
        }
        j++;
        continue;
      }
      let k = j + 1;
      while (k < n && !isWs(src[k]!) && src[k] !== '/' && src[k] !== '>' && src[k] !== '=') k++;
      const attrName = src.slice(j, k);
      j = k;
      while (j < n && isWs(src[j]!)) j++;
      if (src[j] !== '=') {
        attrs.push({ name: attrName, value: null, quote: '' });
        continue;
      }
      j++;
      while (j < n && isWs(src[j]!)) j++;
      const q = src[j];
      if (q === '"' || q === "'") {
        const close = src.indexOf(q, j + 1);
        if (close === -1) {
          j = n;
          break;
        }
        attrs.push({ name: attrName, value: src.slice(j + 1, close), quote: q });
        j = close + 1;
      } else {
        let m = j;
        while (m < n && !isWs(src[m]!) && src[m] !== '>') m++;
        attrs.push({ name: attrName, value: src.slice(j, m), quote: '' });
        j = m;
      }
    }
    if (!ended) {
      issues.push({ line: startLine, msg: `<${name}> is cut off before its closing >; it was kept as text.` });
      add({ kind: 'text', v: src.slice(i) });
      i = n;
      continue;
    }
    const lname = name.toLowerCase();
    impliedEnds(lname);
    const parent = top();
    const foreign = lname === 'svg' || lname === 'math' || (parent.foreign && parent.lname !== 'foreignobject');
    const el: El = {
      kind: 'el',
      name,
      lname,
      attrs,
      selfClose,
      children: [],
      closed: false,
      foreign,
      start: i,
      end: j,
      line: startLine,
    };
    add(el);
    i = j;
    if (foreign ? selfClose : VOID.has(lname)) {
      el.closed = true;
      continue;
    }
    if (selfClose && !foreign) {
      issues.push({
        line: startLine,
        msg: `<${name}/> is not self-closing in HTML: browsers ignore the slash and treat it as an opening tag.`,
      });
    }
    if (RAW.has(lname) || (lname === 'plaintext' && !foreign)) {
      const re = new RegExp(`</${lname}[\\s/>]`, 'ig');
      re.lastIndex = i;
      const m = lname === 'plaintext' ? null : re.exec(src);
      const contentEnd = m ? m.index : n;
      if (contentEnd > i) el.children.push({ kind: 'raw', v: src.slice(i, contentEnd) });
      if (!m) {
        if (lname !== 'plaintext') issues.push({ line: startLine, msg: `<${name}> is never closed, so everything after it is its content.` });
        el.end = n;
        i = n;
        continue;
      }
      const close = src.indexOf('>', m.index);
      el.closed = true;
      el.end = close + 1;
      i = close + 1;
      continue;
    }
    stack.push(el);
  }

  for (let k = stack.length - 1; k > 0; k--) {
    const el = stack[k]!;
    el.end = n;
    if (!OPTIONAL_END.has(el.lname)) issues.push({ line: el.line, msg: `<${el.name}> opened here is never closed.` });
  }
  return { root: root.children, issues };
}

// ============================================================ classification

const blockMemo = new WeakMap<El, boolean>();

function containsBlock(el: El): boolean {
  if (el.foreign) return false;
  const hit = blockMemo.get(el);
  if (hit !== undefined) return hit;
  let r = false;
  for (const c of el.children) {
    if (c.kind === 'el' && (isBlockEl(c) || containsBlock(c))) {
      r = true;
      break;
    }
    if (c.kind === 'doctype') r = true;
  }
  blockMemo.set(el, r);
  return r;
}

function isBlockEl(el: El): boolean {
  if (el.foreign) return false;
  return BLOCK.has(el.lname) || VERBATIM.has(el.lname);
}

/** Inline nodes flow with text; everything else starts its own line. */
function isInline(node: HNode): boolean {
  switch (node.kind) {
    case 'text':
    case 'comment':
    case 'stray':
    case 'cdata':
      return true;
    case 'el':
      return !isBlockEl(node) && !containsBlock(node);
    default:
      return false;
  }
}

const isWsText = (node: HNode): boolean => node.kind === 'text' && !/[^ \t\n\r\f]/.test(node.v);

type Segment = { run: HNode[] } | { block: HNode };

function segment(children: HNode[]): Segment[] {
  const out: Segment[] = [];
  let run: HNode[] = [];
  const flush = (): void => {
    if (run.some((x) => !isWsText(x))) out.push({ run });
    run = [];
  };
  for (const c of children) {
    if (isInline(c)) run.push(c);
    else {
      flush();
      out.push({ block: c });
    }
  }
  flush();
  return out;
}

export function isConditionalComment(v: string): boolean {
  return /^<!--\s*\[if\b/i.test(v) || /^<!--\s*<!\[endif\]/i.test(v) || /<!\[endif\]\s*-->$/i.test(v);
}

// ================================================================ beautify

export interface PrettyOptions {
  indent: string;
  width: number; // 0 = no limit
  attrs: 'auto' | 'each' | 'never';
}

type Tk = { k: 't'; s: string } | { k: 'sp' } | { k: 'nl'; d: number } | { k: 'vnl' } | { k: 'brk' };

function attrText(a: Attr): string {
  if (a.value === null) return a.name;
  return `${a.name}=${a.quote}${a.value}${a.quote}`;
}

export function beautifyHtml(src: string, o: PrettyOptions): { html: string; issues: Issue[] } {
  const { root, issues } = parseHtml(src);
  const out: string[] = [];
  const ind = (level: number): string => o.indent.repeat(Math.max(0, level));
  const indWidth = (level: number): number => (o.indent === '\t' ? 4 : o.indent.length) * level;

  function openTag(el: El, level: number, d: number, toks: Tk[]): void {
    const parts = el.attrs.map(attrText);
    const tail = el.selfClose ? ' />' : '>';
    const single = `<${el.name}${parts.map((p) => ' ' + p).join('')}${tail}`;
    const wrap =
      parts.length > 1 &&
      (o.attrs === 'each' || (o.attrs === 'auto' && o.width > 0 && indWidth(level + d) + single.length > o.width));
    if (!wrap) {
      toks.push({ k: 't', s: single });
      return;
    }
    toks.push({ k: 't', s: `<${el.name}` });
    parts.forEach((p, idx) => {
      toks.push({ k: 'nl', d: d + 1 });
      toks.push({ k: 't', s: p + (idx === parts.length - 1 ? tail : '') });
    });
  }

  const closeTag = (el: El): string => (el.closed && !VOID.has(el.lname) && !(el.foreign && el.selfClose) ? `</${el.name}>` : '');

  function verbatim(text: string, toks: Tk[]): void {
    const lines = text.split(/\r\n|\r|\n/);
    lines.forEach((l, idx) => {
      if (idx > 0) toks.push({ k: 'vnl' });
      if (l) toks.push({ k: 't', s: l });
    });
  }

  /** Tokens for a node inside an inline run, `d` levels below the run's base. */
  function inline(node: HNode, level: number, d: number, toks: Tk[]): void {
    switch (node.kind) {
      case 'text': {
        const pieces = node.v.split(/([ \t\n\r\f]+)/);
        for (const p of pieces) {
          if (!p) continue;
          if (isWs(p[0]!)) {
            if (toks[toks.length - 1]?.k !== 'sp') toks.push({ k: 'sp' });
          } else toks.push({ k: 't', s: p });
        }
        return;
      }
      case 'comment':
      case 'cdata':
      case 'stray':
      case 'pi':
      case 'doctype':
        verbatim(node.v, toks);
        return;
      case 'raw':
        verbatim(node.v, toks);
        return;
      case 'el':
        break;
    }
    const el = node;
    if (VERBATIM.has(el.lname)) {
      verbatim(src.slice(el.start, el.end), toks);
      return;
    }
    openTag(el, level, d, toks);
    if (el.lname === 'br' && !el.foreign) {
      toks.push({ k: 'brk' });
      return;
    }
    const structured =
      ((el.foreign && !SVG_TEXT.has(el.lname)) || STRUCT_HTML.has(el.lname)) && el.children.some((c) => c.kind === 'el');
    if (structured) {
      let any = false;
      for (const c of el.children) {
        if (isWsText(c)) continue;
        toks.push({ k: 'nl', d: d + 1 });
        inline(c, level, d + 1, toks);
        any = true;
      }
      const close = closeTag(el);
      if (any && close) toks.push({ k: 'nl', d });
      if (close) toks.push({ k: 't', s: close });
      return;
    }
    for (const c of el.children) inline(c, level, d, toks);
    const close = closeTag(el);
    if (close) toks.push({ k: 't', s: close });
  }

  /** Lay tokens out into lines starting at `level`, wrapping only at spaces. */
  function fill(toks: Tk[], level: number): string[] {
    const lines: string[] = [];
    let delta = 0;
    let cur = ind(level);
    let has = false;
    let pending = false;
    const flush = (): void => {
      if (!has) return;
      let e = cur.length;
      while (e > 0 && (cur.charCodeAt(e - 1) === 32 || cur.charCodeAt(e - 1) === 9)) e--;
      lines.push(e === cur.length ? cur : cur.slice(0, e));
    };
    for (let x = 0; x < toks.length; x++) {
      const tk = toks[x]!;
      switch (tk.k) {
        case 't': {
          if (pending) {
            let chunk = 0;
            for (let y = x; y < toks.length && toks[y]!.k === 't'; y++) chunk += (toks[y] as { s: string }).s.length;
            if (o.width > 0 && cur.length + 1 + chunk > o.width && cur.trim().length) {
              flush();
              cur = ind(level + delta);
            } else cur += ' ';
            pending = false;
          }
          cur += tk.s;
          has = true;
          break;
        }
        case 'sp':
          pending = has;
          break;
        case 'nl':
          flush();
          delta = tk.d;
          cur = ind(level + delta);
          has = false;
          pending = false;
          break;
        case 'brk':
          flush();
          cur = ind(level + delta);
          has = false;
          pending = false;
          break;
        case 'vnl':
          lines.push(cur);
          cur = '';
          has = true;
          pending = false;
          break;
      }
    }
    flush();
    return lines;
  }

  function trimSp(toks: Tk[]): Tk[] {
    let a = 0;
    let b = toks.length;
    while (a < b && toks[a]!.k === 'sp') a++;
    while (b > a && toks[b - 1]!.k === 'sp') b--;
    return toks.slice(a, b);
  }

  function runTokens(run: HNode[], level: number): Tk[] {
    const toks: Tk[] = [];
    for (const n of run) inline(n, level, 0, toks);
    return trimSp(toks);
  }

  function block(node: HNode, level: number): void {
    if (node.kind !== 'el') {
      if (node.kind === 'text') return;
      const toks: Tk[] = [];
      verbatim(node.v, toks);
      out.push(...fill(toks, level));
      return;
    }
    const el = node;
    if (VERBATIM.has(el.lname)) {
      const toks: Tk[] = [];
      verbatim(src.slice(el.start, el.end), toks);
      out.push(...fill(toks, level));
      return;
    }
    const open: Tk[] = [];
    openTag(el, level, 0, open);
    const close = closeTag(el);
    if (VOID.has(el.lname) || RAW.has(el.lname)) {
      const toks = [...open];
      for (const c of el.children) if (c.kind === 'raw') verbatim(c.v, toks);
      if (close) toks.push({ k: 't', s: close });
      out.push(...fill(toks, level));
      return;
    }
    const segs = segment(el.children);
    if (!segs.length) {
      out.push(...fill(close ? [...open, { k: 't', s: close }] : open, level));
      return;
    }
    if (segs.length === 1 && 'run' in segs[0]!) {
      const one = fill([...open, ...runTokens(segs[0].run, level + 1), ...(close ? [{ k: 't', s: close } as Tk] : [])], level);
      if (one.length === 1) {
        out.push(one[0]!);
        return;
      }
    }
    out.push(...fill(open, level));
    children(segs, level + 1);
    if (close) out.push(ind(level) + close);
  }

  function children(segs: Segment[], level: number): void {
    for (const s of segs) {
      if ('run' in s) out.push(...fill(runTokens(s.run, level), level));
      else block(s.block, level);
    }
  }

  children(segment(root), 0);
  return { html: out.join('\n') + (out.length ? '\n' : ''), issues };
}

// ================================================================== minify

export interface MinifyOptions {
  removeComments: boolean;
  unquote: boolean;
}

const UNQUOTABLE = /^[^ \t\n\r\f"'`=<>]+$/;

export function minifyHtml(src: string, o: MinifyOptions): { html: string; issues: Issue[] } {
  const { root, issues } = parseHtml(src);

  const tag = (el: El): string => {
    const parts = el.attrs.map((a) => {
      if (a.value === null) return a.name;
      if (o.unquote && a.quote && UNQUOTABLE.test(a.value) && !a.value.endsWith('/')) return `${a.name}=${a.value}`;
      return `${a.name}=${a.quote}${a.value}${a.quote}`;
    });
    let s = `<${el.name}`;
    for (const p of parts) s += ' ' + p;
    // An unquoted value right before "/>" would swallow the slash.
    if (el.selfClose) return s + (parts.length && /=[^"']*$/.test(parts[parts.length - 1]!) ? ' />' : '/>');
    return s + '>';
  };
  const close = (el: El): string => (el.closed && !VOID.has(el.lname) && !(el.foreign && el.selfClose) ? `</${el.name}>` : '');

  // Pieces of an inline run: collapsible text, or verbatim text that must not change.
  type Piece = { s: string; keep: boolean };

  function inline(node: HNode, pieces: Piece[]): void {
    switch (node.kind) {
      case 'text':
        pieces.push({ s: node.v.replace(/[ \t\n\r\f]+/g, ' '), keep: false });
        return;
      case 'comment':
        if (!o.removeComments || isConditionalComment(node.v)) pieces.push({ s: node.v, keep: true });
        return;
      case 'raw':
      case 'cdata':
      case 'stray':
      case 'pi':
        pieces.push({ s: node.v, keep: true });
        return;
      case 'doctype':
        pieces.push({ s: node.v.replace(/[ \t\n\r\f]+/g, ' '), keep: true });
        return;
      case 'el':
        break;
    }
    const el = node;
    if (VERBATIM.has(el.lname)) {
      pieces.push({ s: src.slice(el.start, el.end), keep: true });
      return;
    }
    pieces.push({ s: tag(el), keep: true });
    const structured = (el.foreign && !SVG_TEXT.has(el.lname)) || STRUCT_HTML.has(el.lname);
    if (isBlockEl(el) || containsBlock(el)) {
      if (RAW.has(el.lname)) for (const c of el.children) inline(c, pieces);
      else pieces.push({ s: blockChildren(el.children), keep: true });
    } else {
      for (const c of el.children) {
        if (structured && isWsText(c)) continue;
        inline(c, pieces);
      }
    }
    const c = close(el);
    if (c) pieces.push({ s: c, keep: true });
  }

  function joinRun(pieces: Piece[]): string {
    let s = '';
    for (const p of pieces) {
      let v = p.s;
      if (!p.keep && v.startsWith(' ') && (s.endsWith(' ') || s === '')) v = v.slice(1);
      s += v;
    }
    return s;
  }

  function blockChildren(list: HNode[]): string {
    let s = '';
    for (const seg of segment(list)) {
      if ('run' in seg) {
        const pieces: Piece[] = [];
        for (const n of seg.run) inline(n, pieces);
        // Whitespace at the edges of a run touches a block boundary, where browsers drop it.
        const first = pieces.findIndex((p) => p.s !== '');
        if (first >= 0 && !pieces[first]!.keep) pieces[first]!.s = pieces[first]!.s.replace(/^ /, '');
        for (let k = pieces.length - 1; k >= 0; k--) {
          if (pieces[k]!.s === '') continue;
          if (!pieces[k]!.keep) pieces[k]!.s = pieces[k]!.s.replace(/ $/, '');
          break;
        }
        s += joinRun(pieces);
      } else {
        const pieces: Piece[] = [];
        inline(seg.block, pieces);
        s += joinRun(pieces);
      }
    }
    return s;
  }

  return { html: blockChildren(root), issues };
}

export const SAMPLE = `<!DOCTYPE html>
<html lang="en-AU"><head><meta charset="utf-8"><title>Tide times</title>
<style>
  .tide { font: 14px/1.4 system-ui; }
</style></head>
<body><!-- page header --><header class="site-head"><h1>Tide times for <em>Port Phillip</em></h1></header>
<main><ul class="tides"><li>High <strong>06:42</strong> (1.1 m)<li>Low <strong>12:55</strong> (0.2 m)</ul>
<pre>  time  height
  06:42  1.1 m</pre>
<p>Icons: <svg width="16" height="16" viewBox="0 0 16 16"><path d="M0 8h16"/><circle cx="8" cy="8" r="3"/></svg> marks a king tide.<br>Data is indicative only.</p>
<textarea name="note" rows="2">Keep   this
   spacing</textarea></main></body></html>
`;

export const DEFAULT_PRETTY: PrettyOptions = { indent: '  ', width: 100, attrs: 'auto' };

// ===================================================================== DOM

const LIVE_LIMIT = 300_000;

const rootEl = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="html-formatter"]');

if (rootEl) init(rootEl);

function init(root: HTMLElement): void {
  const input = $<HTMLTextAreaElement>('#htmf-input', root)!;
  const output = $<HTMLTextAreaElement>('#htmf-output', root)!;
  const modeRadios = $$<HTMLInputElement>('input[name="htmf-mode"]', root);
  const prettyOpts = $('#htmf-pretty-opts', root)!;
  const minOpts = $('#htmf-min-opts', root)!;
  const indentSel = $<HTMLSelectElement>('#htmf-indent', root)!;
  const widthSel = $<HTMLSelectElement>('#htmf-width', root)!;
  const attrSel = $<HTMLSelectElement>('#htmf-attrs', root)!;
  const commentsBox = $<HTMLInputElement>('#htmf-comments', root)!;
  const unquoteBox = $<HTMLInputElement>('#htmf-unquote', root)!;
  const runBtn = $<HTMLButtonElement>('#htmf-run', root)!;
  const issuesEl = $('#htmf-issues', root)!;
  const outLabel = $('#htmf-output-label', root)!;
  const statIn = $('#htmf-stat-in', root)!;
  const statOut = $('#htmf-stat-out', root)!;
  const statChange = $('#htmf-stat-change', root)!;
  const statLines = $('#htmf-stat-lines', root)!;
  const fileInput = $<HTMLInputElement>('#htmf-file', root)!;
  let fileName = 'page';

  const mode = (): 'pretty' | 'min' => (modeRadios.find((r) => r.checked)?.value === 'min' ? 'min' : 'pretty');
  const bytes = (s: string): number => new TextEncoder().encode(s).length;

  function syncControls(): void {
    const m = mode();
    prettyOpts.hidden = m !== 'pretty';
    minOpts.hidden = m !== 'min';
    runBtn.textContent = m === 'pretty' ? 'Format HTML' : 'Minify HTML';
    outLabel.textContent = m === 'pretty' ? 'Formatted HTML' : 'Minified HTML';
    output.dataset.mode = m;
  }

  function run(): void {
    const html = input.value;
    if (!html.trim()) {
      output.value = '';
      issuesEl.textContent = '';
      for (const el of [statIn, statOut, statChange, statLines]) el.textContent = '–';
      return;
    }
    let r: { html: string; issues: Issue[] };
    try {
      r =
        mode() === 'pretty'
          ? beautifyHtml(html, {
              indent: indentSel.value === 'tab' ? '\t' : ' '.repeat(Number(indentSel.value)),
              width: Number(widthSel.value),
              attrs: attrSel.value as PrettyOptions['attrs'],
            })
          : minifyHtml(html, { removeComments: commentsBox.checked, unquote: unquoteBox.checked });
    } catch {
      issuesEl.textContent = 'This document could not be processed. Check for a tag that is cut off near the end.';
      return;
    }
    output.value = r.html;
    const notes = r.issues.slice(0, 4).map((x) => `Line ${x.line}: ${x.msg}`);
    if (r.issues.length > 4) notes.push(`Plus ${r.issues.length - 4} more.`);
    issuesEl.textContent = notes.join(' ');
    const a = bytes(html);
    const b = bytes(r.html);
    statIn.textContent = formatBytes(a);
    statOut.textContent = formatBytes(b);
    const pct = a ? ((b - a) / a) * 100 : 0;
    statChange.textContent = `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
    statLines.textContent = r.html ? r.html.split('\n').length.toLocaleString() : '0';
  }

  function maybeRun(): void {
    if (input.value.length > LIVE_LIMIT) {
      issuesEl.textContent = `This document is over ${formatBytes(LIVE_LIMIT)}, so live updates are paused. Press ${runBtn.textContent} to process it.`;
      return;
    }
    run();
  }

  function runNow(): void {
    if (input.value.length <= LIVE_LIMIT) return run();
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
  runBtn.addEventListener('click', runNow);
  for (const r of modeRadios) r.addEventListener('change', () => (syncControls(), maybeRun()));
  for (const el of [indentSel, widthSel, attrSel, commentsBox, unquoteBox]) el.addEventListener('change', maybeRun);

  $('#htmf-sample', root)!.addEventListener('click', () => {
    input.value = SAMPLE;
    fileName = 'page';
    run();
    input.focus();
  });
  $('#htmf-clear', root)!.addEventListener('click', () => {
    input.value = '';
    run();
    input.focus();
  });
  $('#htmf-open', root)!.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      showToast('That file is over 20 MB, too large to format in the browser comfortably', 'error');
      return;
    }
    input.value = await file.text();
    fileName = file.name.replace(/(\.min)?\.(html?|xhtml|svg|txt)$/i, '') || 'page';
    runNow();
  });
  $('#htmf-download', root)!.addEventListener('click', () => {
    if (!output.value) {
      showToast('Nothing to download yet; paste some HTML first', 'error');
      return;
    }
    downloadText(output.value, mode() === 'min' ? `${fileName}.min.html` : `${fileName}.html`, 'text/html');
  });

  syncControls();
  runBtn.disabled = false;
  run();
}
