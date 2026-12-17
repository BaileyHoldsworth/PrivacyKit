import { $, onInput } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';

// The HTML is parsed by the browser itself (a <template> element, or
// DOMParser for whole documents). Both produce inert nodes: scripts never run
// and images never load. The converter then walks that tree and prints JSX.

export interface JsxOptions {
  indent: string;
  component: string; // '' = no wrapper
  keepComments: boolean;
  width: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

const ATTR_MAP: Record<string, string> = {
  class: 'className',
  for: 'htmlFor',
  tabindex: 'tabIndex',
  readonly: 'readOnly',
  maxlength: 'maxLength',
  minlength: 'minLength',
  contenteditable: 'contentEditable',
  crossorigin: 'crossOrigin',
  autocomplete: 'autoComplete',
  autocapitalize: 'autoCapitalize',
  autocorrect: 'autoCorrect',
  autofocus: 'autoFocus',
  autoplay: 'autoPlay',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
  cellpadding: 'cellPadding',
  cellspacing: 'cellSpacing',
  enctype: 'encType',
  formaction: 'formAction',
  formenctype: 'formEncType',
  formmethod: 'formMethod',
  formnovalidate: 'formNoValidate',
  formtarget: 'formTarget',
  frameborder: 'frameBorder',
  allowfullscreen: 'allowFullScreen',
  srcset: 'srcSet',
  usemap: 'useMap',
  datetime: 'dateTime',
  accesskey: 'accessKey',
  'accept-charset': 'acceptCharset',
  'http-equiv': 'httpEquiv',
  charset: 'charSet',
  novalidate: 'noValidate',
  spellcheck: 'spellCheck',
  inputmode: 'inputMode',
  enterkeyhint: 'enterKeyHint',
  referrerpolicy: 'referrerPolicy',
  playsinline: 'playsInline',
  srcdoc: 'srcDoc',
  srclang: 'srcLang',
  hreflang: 'hrefLang',
  marginheight: 'marginHeight',
  marginwidth: 'marginWidth',
  itemprop: 'itemProp',
  itemscope: 'itemScope',
  itemtype: 'itemType',
  itemid: 'itemID',
  itemref: 'itemRef',
  nomodule: 'noModule',
  classid: 'classID',
  controlslist: 'controlsList',
  disablepictureinpicture: 'disablePictureInPicture',
  disableremoteplayback: 'disableRemotePlayback',
  fetchpriority: 'fetchPriority',
  popovertarget: 'popoverTarget',
  popovertargetaction: 'popoverTargetAction',
  allowtransparency: 'allowTransparency',
  mediagroup: 'mediaGroup',
  radiogroup: 'radioGroup',
  imagesizes: 'imageSizes',
  imagesrcset: 'imageSrcSet',
};

const SVG_SPECIAL: Record<string, string> = {
  class: 'className',
  'xlink:href': 'xlinkHref',
  'xlink:title': 'xlinkTitle',
  'xlink:role': 'xlinkRole',
  'xlink:show': 'xlinkShow',
  'xlink:actuate': 'xlinkActuate',
  'xlink:arcrole': 'xlinkArcrole',
  'xlink:type': 'xlinkType',
  'xml:space': 'xmlSpace',
  'xml:lang': 'xmlLang',
  'xml:base': 'xmlBase',
  'xmlns:xlink': 'xmlnsXlink',
  tabindex: 'tabIndex',
};

const BOOLEAN = new Set(
  'allowfullscreen async autofocus autoplay checked controls default defer disabled formnovalidate hidden inert ismap itemscope loop multiple muted nomodule novalidate open playsinline readonly required reversed selected disablepictureinpicture disableremoteplayback'.split(
    ' '
  )
);

const REACT_EVENTS = (
  'Copy Cut Paste CompositionEnd CompositionStart CompositionUpdate KeyDown KeyPress KeyUp Focus Blur Change ' +
  'BeforeInput Input Reset Submit Invalid Click ContextMenu Drag DragEnd DragEnter DragExit DragLeave DragOver ' +
  'DragStart Drop MouseDown MouseEnter MouseLeave MouseMove MouseOut MouseOver MouseUp PointerDown PointerMove ' +
  'PointerUp PointerCancel GotPointerCapture LostPointerCapture PointerEnter PointerLeave PointerOver PointerOut ' +
  'Select TouchCancel TouchEnd TouchMove TouchStart Scroll ScrollEnd Wheel Abort CanPlay CanPlayThrough ' +
  'DurationChange Emptied Encrypted Ended Error LoadedData LoadedMetadata LoadStart Pause Play Playing Progress ' +
  'RateChange Resize Seeked Seeking Stalled Suspend TimeUpdate VolumeChange Waiting Load AnimationStart ' +
  'AnimationEnd AnimationIteration TransitionEnd TransitionStart TransitionRun TransitionCancel Toggle ' +
  'BeforeToggle Close Cancel'
).split(' ');
const EVENT_MAP: Record<string, string> = { ondblclick: 'onDoubleClick', onfocusin: 'onFocus', onfocusout: 'onBlur' };
for (const e of REACT_EVENTS) EVENT_MAP[`on${e.toLowerCase()}`] = `on${e}`;

// React leaves these unitless; every other numeric style value gets "px".
const UNITLESS = new Set(
  (
    'animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup ' +
    'boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea ' +
    'gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight ' +
    'lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity ' +
    'stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth WebkitLineClamp ' +
    'WebkitBoxFlex WebkitFlex WebkitFlexGrow WebkitFlexShrink MozBoxFlex msFlex'
  ).split(' ')
);

const BLOCK = new Set(
  ('html head body title meta link base style script noscript template div p h1 h2 h3 h4 h5 h6 header footer main ' +
    'nav section article aside address blockquote figure figcaption details summary dialog ul ol li dl dt dd menu ' +
    'table caption colgroup col thead tbody tfoot tr td th form fieldset legend hr pre center hgroup search').split(' ')
);
const STRUCTURED = new Set(['select', 'datalist', 'optgroup']);
const SVG_TEXT = new Set(['text', 'tspan', 'textPath', 'title', 'desc', 'a']);

// -------------------------------------------------------------- strings

/** A JavaScript string literal: single quotes, or double quotes when that avoids escaping. */
export function jsString(s: string): string {
  const dq = s.includes("'") && !s.includes('"');
  const body = s
    .replace(/\\/g, '\\\\')
    .replace(dq ? /"/g : /'/g, dq ? '\\"' : "\\'")
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return dq ? `"${body}"` : `'${body}'`;
}

/** A template literal, for text whose line breaks must survive (pre, style). */
function jsTemplate(s: string): string {
  return '`' + s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';
}

const ENTITY_LIKE = /&(?=#\d+;|#x[0-9a-f]+;|[a-z][a-z0-9]*;)/gi;

/** Text as a JSX child: JSX decodes entities, so the special characters are re-escaped. */
function jsxText(s: string): string {
  return s
    .replace(ENTITY_LIKE, '&amp;')
    .replace(/[{}<> ]/g, (c) =>
      c === '{' ? "{'{'}" : c === '}' ? "{'}'}" : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&nbsp;'
    );
}

function attrValue(v: string): string {
  if (v.includes('"')) return `{${jsString(v)}}`;
  return `"${v.replace(ENTITY_LIKE, '&amp;')}"`;
}

const camel = (s: string): string => s.replace(/[-:]([a-z0-9])/gi, (_, c: string) => c.toUpperCase());

// --------------------------------------------------------------- style

export function styleToObject(css: string, warn: (m: string) => void): string | null {
  const decls: string[] = [];
  let buf = '';
  let depth = 0;
  let quote = '';
  for (const ch of css) {
    if (quote) {
      buf += ch;
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ';' && depth === 0) {
      decls.push(buf);
      buf = '';
      continue;
    }
    buf += ch;
  }
  decls.push(buf);
  const parts: string[] = [];
  for (const raw of decls) {
    const d = raw.replace(/\/\*[\s\S]*?\*\//g, '').trim();
    if (!d) continue;
    const colon = d.indexOf(':');
    if (colon <= 0) {
      warn(`Skipped style text "${d.slice(0, 40)}" because it is not a property: value pair.`);
      continue;
    }
    const prop = d.slice(0, colon).trim();
    let value = d.slice(colon + 1).trim();
    if (/!\s*important$/i.test(value)) {
      value = value.replace(/\s*!\s*important$/i, '');
      warn(`React's style prop cannot express !important, so it was dropped from ${prop}.`);
    }
    let key: string;
    if (prop.startsWith('--')) key = jsString(prop);
    else {
      const lower = prop.toLowerCase();
      const vendor = /^-(webkit|moz|ms|o)-/.exec(lower);
      if (vendor) {
        const rest = camel(lower.slice(vendor[0].length));
        const v = vendor[1]!;
        key = (v === 'ms' ? 'ms' : v[0]!.toUpperCase() + v.slice(1)) + rest[0]!.toUpperCase() + rest.slice(1);
      } else key = camel(lower);
    }
    let out: string;
    const unitless = UNITLESS.has(key);
    const px = /^(-?(?:\d+\.?\d*|\.\d+))px$/i.exec(value);
    const num = /^-?(?:\d+\.?\d*|\.\d+)$/.test(value);
    if (px && !unitless && !prop.startsWith('--')) out = String(Number(px[1]));
    else if (num && (unitless || Number(value) === 0) && !prop.startsWith('--')) out = String(Number(value));
    else out = jsString(value);
    parts.push(`${key}: ${out}`);
  }
  if (!parts.length) return null;
  return `{{ ${parts.join(', ')} }}`;
}

// -------------------------------------------------------------- convert

type Tk = { k: 't'; s: string; w?: boolean } | { k: 'sp' } | { k: 'nl'; d: number } | { k: 'vnl' };

export function convert(nodes: Node[], o: JsxOptions): { jsx: string; warnings: string[] } {
  const warnings: string[] = [];
  const warn = (m: string): void => {
    if (!warnings.includes(m)) warnings.push(m);
  };
  const ind = (n: number): string => o.indent.repeat(Math.max(0, n));
  const isSvg = (el: Element): boolean => el.namespaceURI === SVG_NS;

  const blockish = new WeakMap<Element, boolean>();
  function isBlock(n: Node): boolean {
    if (n.nodeType !== 1) return false;
    const el = n as Element;
    if (isSvg(el) || el.namespaceURI === 'http://www.w3.org/1998/Math/MathML') return false;
    const hit = blockish.get(el);
    if (hit !== undefined) return hit;
    let r = BLOCK.has(el.localName);
    if (!r && !STRUCTURED.has(el.localName)) {
      for (const c of Array.from(el.childNodes)) {
        if (isBlock(c)) {
          r = true;
          break;
        }
      }
    }
    blockish.set(el, r);
    return r;
  }

  const isWsText = (n: Node): boolean => n.nodeType === 3 && !/[^ \t\n\r\f]/.test(n.nodeValue ?? '');
  const relevant = (n: Node): boolean =>
    n.nodeType === 1 || (n.nodeType === 3 && !isWsText(n)) || (n.nodeType === 8 && o.keepComments);

  function attrs(el: Element): string[] {
    const out: string[] = [];
    const svg = isSvg(el);
    const tag = el.localName;
    for (const a of Array.from(el.attributes)) {
      const name = a.name;
      const lower = name.toLowerCase();
      const value = a.value;
      if (lower === 'style') {
        const obj = styleToObject(value, warn);
        if (obj) out.push(`style=${obj}`);
        continue;
      }
      if (lower.startsWith('on') && lower.length > 2) {
        const mapped = EVENT_MAP[lower];
        const prop = mapped ?? `on${lower[2]!.toUpperCase()}${lower.slice(3)}`;
        if (!mapped) warn(`${name} has no React equivalent; it became ${prop}, which React will ignore.`);
        if (/\bthis\b/.test(value)) warn(`The ${name} handler uses "this"; in React use event.currentTarget instead.`);
        const code = value.trim().replace(/;$/, '');
        out.push(code ? `${prop}={(event) => { ${code}; }}` : `${prop}={() => {}}`);
        continue;
      }
      if (lower.startsWith('data-') || lower.startsWith('aria-')) {
        out.push(`${lower}=${attrValue(value)}`);
        continue;
      }
      if (!svg && (tag === 'input' || tag === 'select' || tag === 'textarea') && lower === 'value') {
        out.push(`defaultValue=${attrValue(value)}`);
        continue;
      }
      if (!svg && tag === 'input' && lower === 'checked') {
        out.push('defaultChecked');
        continue;
      }
      if (!svg && tag === 'option' && lower === 'selected') continue; // moved onto the <select>
      let prop: string;
      if (svg) prop = SVG_SPECIAL[name] ?? (name.includes('-') || name.includes(':') ? camel(name) : name);
      else prop = ATTR_MAP[lower] ?? lower;
      if (!/^[A-Za-z_$][\w$-]*$/.test(prop)) {
        warn(`Dropped ${name}: it is not a valid JSX attribute name (framework syntax such as @click or :class).`);
        continue;
      }
      if (!svg && BOOLEAN.has(lower) && (value === '' || value.toLowerCase() === lower)) out.push(prop);
      else out.push(`${prop}=${attrValue(value)}`);
    }
    if (!svg && el.localName === 'select') {
      const picked = Array.from(el.querySelectorAll('option'))
        .filter((op) => op.hasAttribute('selected'))
        .map((op) => op.getAttribute('value') ?? (op.textContent ?? '').trim());
      if (picked.length) {
        out.push(
          el.hasAttribute('multiple')
            ? `defaultValue={[${picked.map(jsString).join(', ')}]}`
            : `defaultValue=${attrValue(picked[picked.length - 1]!)}`
        );
      }
    }
    if (!svg && el.localName === 'textarea' && el.textContent) {
      out.push(`defaultValue={${jsString(el.textContent)}}`);
    }
    if (!svg && el.localName === 'script' && el.textContent?.trim()) {
      out.push(`dangerouslySetInnerHTML={{ __html: ${jsTemplate(el.textContent)} }}`);
      warn('Inline <script> code was kept in dangerouslySetInnerHTML; React does not run scripts it renders on the client. Move the code into an effect or your framework’s script component.');
    }
    return out;
  }

  function openTag(el: Element, level: number, d: number, selfClose: boolean, toks: Tk[]): void {
    const parts = attrs(el);
    const tail = selfClose ? ' />' : '>';
    const single = `<${el.localName}${parts.map((p) => ' ' + p).join('')}${tail}`;
    if (parts.length < 2 || o.width <= 0 || o.indent.length * (level + d) + single.length <= o.width) {
      toks.push({ k: 't', s: single });
      return;
    }
    toks.push({ k: 't', s: `<${el.localName}` });
    for (const p of parts) {
      toks.push({ k: 'nl', d: d + 1 });
      toks.push({ k: 't', s: p });
    }
    toks.push({ k: 'nl', d });
    toks.push({ k: 't', s: tail.trim() });
  }

  /** Children that JSX keeps (script and textarea content moved into props). */
  function childList(el: Element): Node[] {
    const tag = el.localName;
    if (!isSvg(el) && (tag === 'textarea' || tag === 'script')) return [];
    const base = tag === 'template' ? (el as HTMLTemplateElement).content : el;
    return Array.from(base.childNodes);
  }

  function verbatimTemplate(text: string, toks: Tk[]): void {
    const lit = `{${jsTemplate(text)}}`;
    lit.split('\n').forEach((line, i) => {
      if (i) toks.push({ k: 'vnl' });
      if (line) toks.push({ k: 't', s: line });
    });
  }

  function inline(n: Node, level: number, d: number, toks: Tk[], pre: boolean): void {
    if (n.nodeType === 3) {
      const v = n.nodeValue ?? '';
      if (pre) {
        if (v) verbatimTemplate(v, toks);
        return;
      }
      for (const p of v.split(/([ \t\n\r\f]+)/)) {
        if (!p) continue;
        if (/^[ \t\n\r\f]/.test(p)) {
          if (toks[toks.length - 1]?.k !== 'sp') toks.push({ k: 'sp' });
        } else toks.push({ k: 't', s: jsxText(p), w: true });
      }
      return;
    }
    if (n.nodeType === 8) {
      if (o.keepComments) toks.push({ k: 't', s: `{/*${(n.nodeValue ?? '').replace(/\*\//g, '*\\/')}*/}` });
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as Element;
    const kids = childList(el).filter((c) => c.nodeType !== 8 || o.keepComments);
    const hasContent = kids.some((c) => c.nodeType !== 3 || (c.nodeValue ?? '') !== '');
    openTag(el, level, d, !hasContent, toks);
    if (!hasContent) return;
    const tag = el.localName;
    const svg = isSvg(el);
    const isPre = pre || (!svg && (tag === 'pre' || tag === 'style' || tag === 'listing'));
    const structured = !isPre && ((svg && !SVG_TEXT.has(tag)) || (!svg && STRUCTURED.has(tag)));
    if (structured) {
      for (const c of kids) {
        if (!relevant(c)) continue;
        toks.push({ k: 'nl', d: d + 1 });
        inline(c, level, d + 1, toks, false);
      }
      toks.push({ k: 'nl', d });
    } else {
      for (const c of kids) inline(c, level, d, toks, isPre);
    }
    toks.push({ k: 't', s: `</${tag}>` });
  }

  /** Lines for tokens at `level`. A space may become a line break only between two words of text. */
  function fill(toks: Tk[], level: number): string[] {
    const lines: string[] = [];
    let delta = 0;
    let cur = ind(level);
    let has = false;
    let pending = false;
    for (let x = 0; x < toks.length; x++) {
      const tk = toks[x]!;
      if (tk.k === 't') {
        if (pending) {
          const prev = toks[x - 2];
          const breakable = tk.w && prev?.k === 't' && prev.w;
          let chunk = 0;
          for (let y = x; y < toks.length && toks[y]!.k === 't'; y++) chunk += (toks[y] as { s: string }).s.length;
          if (o.width > 0 && cur.length + 1 + chunk > o.width && cur.trim()) {
            // Between two words a line break reads as a space. Next to a tag
            // JSX would drop it, so the space is written out as {' '}.
            lines.push(breakable ? cur : `${cur}{' '}`);
            cur = ind(level + delta);
          } else cur += ' ';
          pending = false;
        }
        cur += tk.s;
        has = true;
      } else if (tk.k === 'sp') {
        pending = has;
      } else if (tk.k === 'nl') {
        if (has) lines.push(cur);
        delta = tk.d;
        cur = ind(level + delta);
        has = false;
        pending = false;
      } else {
        lines.push(cur);
        cur = '';
        has = true;
        pending = false;
      }
    }
    if (has) lines.push(cur);
    return lines;
  }

  function trimSp(toks: Tk[]): Tk[] {
    let a = 0;
    let b = toks.length;
    while (a < b && toks[a]!.k === 'sp') a++;
    while (b > a && toks[b - 1]!.k === 'sp') b--;
    return toks.slice(a, b);
  }

  type Seg = { run: Node[] } | { block: Element };
  function segments(list: Node[]): Seg[] {
    const out: Seg[] = [];
    let run: Node[] = [];
    const flush = (): void => {
      if (run.some(relevant)) out.push({ run });
      run = [];
    };
    for (const c of list) {
      if (isBlock(c)) {
        flush();
        out.push({ block: c as Element });
      } else run.push(c);
    }
    flush();
    return out;
  }

  function block(el: Element, level: number, out: string[]): void {
    const tag = el.localName;
    const kids = childList(el).filter((c) => c.nodeType !== 8 || o.keepComments);
    // Inline and SVG roots, raw-text elements and empty elements are laid out
    // by the inline printer, which knows about structured SVG children.
    if (
      !isBlock(el) ||
      tag === 'pre' ||
      tag === 'style' ||
      tag === 'listing' ||
      !kids.some((c) => c.nodeType !== 3 || c.nodeValue)
    ) {
      const toks: Tk[] = [];
      inline(el, level, 0, toks, false);
      out.push(...fill(toks, level));
      return;
    }
    const segs = segments(kids);
    const open: Tk[] = [];
    openTag(el, level, 0, !segs.length, open);
    if (!segs.length) {
      out.push(...fill(open, level));
      return;
    }
    const close: Tk = { k: 't', s: `</${tag}>` };
    if (segs.length === 1 && 'run' in segs[0]!) {
      const toks: Tk[] = [];
      for (const c of segs[0].run) inline(c, level + 1, 0, toks, false);
      const one = fill([...open, ...trimSp(toks), close], level);
      if (one.length === 1) {
        out.push(one[0]!);
        return;
      }
    }
    out.push(...fill(open, level));
    children(segs, level + 1, out);
    out.push(ind(level) + close.s);
  }

  function children(segs: Seg[], level: number, out: string[]): void {
    for (const s of segs) {
      if ('run' in s) {
        const toks: Tk[] = [];
        for (const c of s.run) inline(c, level, 0, toks, false);
        out.push(...fill(trimSp(toks), level));
      } else block(s.block, level, out);
    }
  }

  const roots = nodes.filter(relevant);
  if (!roots.length) return { jsx: '', warnings };
  const fragment = roots.length > 1 || roots[0]!.nodeType !== 1;
  const base = o.component ? 2 : 0;
  const lines: string[] = [];
  if (fragment) {
    lines.push(ind(base) + '<>');
    children(segments(nodes), base + 1, lines);
    lines.push(ind(base) + '</>');
  } else {
    block(roots[0] as Element, base, lines);
  }
  let jsx = lines.join('\n');
  if (o.component) {
    jsx = `export default function ${o.component}() {\n${ind(1)}return (\n${jsx}\n${ind(1)});\n}`;
  }
  return { jsx: jsx + '\n', warnings };
}

/** Parse HTML into inert nodes: <template> for fragments, DOMParser for whole documents. */
export function parseToNodes(html: string): Node[] {
  if (/<html[\s>]/i.test(html) || /<(head|body)[\s>]/i.test(html)) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    if (/<html[\s>]/i.test(html)) return [doc.documentElement];
    const out: Node[] = [];
    if (/<head[\s>]/i.test(html)) out.push(doc.head);
    if (/<body[\s>]/i.test(html)) out.push(doc.body);
    return out;
  }
  const t = document.createElement('template');
  t.innerHTML = html;
  return Array.from(t.content.childNodes);
}

export const SAMPLE = `<!-- Signup card -->
<form class="card" style="padding: 16px; border-radius: 8px; line-height: 1.5">
  <label for="email">Email</label>
  <input id="email" type="email" required autocomplete="email" tabindex="1">
  <button onclick="subscribe()">Join <b>now</b></button>
  <svg viewBox="0 0 24 24" stroke-width="2"><use xlink:href="#tick"/></svg>
</form>
<p>No spam &amp; you can leave any time.</p>`;

// What convert() gives for SAMPLE with the default options. The page renders
// it statically (there is no DOM parser at build time); the browser test
// checks the live conversion still matches it.
export const SAMPLE_JSX = `<>
  {/* Signup card */}
  <form
    className="card"
    style={{ padding: 16, borderRadius: 8, lineHeight: 1.5 }}
  >
    <label htmlFor="email">Email</label>{' '}
    <input id="email" type="email" required autoComplete="email" tabIndex="1" />{' '}
    <button onClick={(event) => { subscribe(); }}>Join <b>now</b></button>{' '}
    <svg viewBox="0 0 24 24" strokeWidth="2">
      <use xlinkHref="#tick" />
    </svg>
  </form>
  <p>No spam & you can leave any time.</p>
</>
`;

// ===================================================================== DOM

const rootEl = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="html-to-jsx"]');

if (rootEl) init(rootEl);

function init(root: HTMLElement): void {
  const input = $<HTMLTextAreaElement>('#jsx-input', root)!;
  const output = $<HTMLTextAreaElement>('#jsx-output', root)!;
  const indentSel = $<HTMLSelectElement>('#jsx-indent', root)!;
  const wrapBox = $<HTMLInputElement>('#jsx-wrap', root)!;
  const nameIn = $<HTMLInputElement>('#jsx-name', root)!;
  const commentsBox = $<HTMLInputElement>('#jsx-comments', root)!;
  const errorEl = $('#jsx-error', root)!;
  const warnEl = $('#jsx-warn', root)!;

  function run(): void {
    const html = input.value;
    errorEl.textContent = '';
    warnEl.replaceChildren();
    if (!html.trim()) {
      output.value = '';
      return;
    }
    let component = '';
    if (wrapBox.checked) {
      component = nameIn.value.trim() || 'Component';
      if (!/^[A-Z][A-Za-z0-9_$]*$/.test(component)) {
        errorEl.textContent = 'Component names must start with a capital letter and use only letters, digits, _ or $, for example SignupCard.';
        nameIn.setAttribute('aria-invalid', 'true');
        return;
      }
    }
    nameIn.removeAttribute('aria-invalid');
    try {
      const nodes = parseToNodes(html);
      const r = convert(nodes, {
        indent: indentSel.value === 'tab' ? '\t' : ' '.repeat(Number(indentSel.value)),
        component,
        keepComments: commentsBox.checked,
        width: 80,
      });
      output.value = r.jsx;
      if (!r.jsx) errorEl.textContent = 'There is nothing to convert: the input has no elements or text.';
      for (const w of r.warnings.slice(0, 6)) {
        const li = document.createElement('li');
        li.textContent = w;
        warnEl.append(li);
      }
    } catch {
      output.value = '';
      errorEl.textContent = 'This HTML could not be converted. Check for an unusual construct near the end.';
    }
  }

  const runBtn = $<HTMLButtonElement>('#jsx-run', root)!;
  const LIVE_LIMIT = 200_000;
  onInput(
    input,
    () => {
      if (input.value.length > LIVE_LIMIT) {
        errorEl.textContent = 'This is a large document, so live conversion is paused. Press Convert to JSX.';
        return;
      }
      run();
    },
    200
  );
  runBtn.addEventListener('click', () => {
    runBtn.disabled = true;
    requestAnimationFrame(() =>
      setTimeout(() => {
        run();
        runBtn.disabled = false;
      }, 0)
    );
  });
  runBtn.disabled = false;
  for (const el of [indentSel, wrapBox, commentsBox]) el.addEventListener('change', run);
  onInput(nameIn, run, 150);
  wrapBox.addEventListener('change', () => {
    nameIn.disabled = !wrapBox.checked;
  });

  $('#jsx-sample', root)!.addEventListener('click', () => {
    input.value = SAMPLE;
    run();
    input.focus();
  });
  $('#jsx-clear', root)!.addEventListener('click', () => {
    input.value = '';
    run();
    input.focus();
  });
  $('#jsx-download', root)!.addEventListener('click', () => {
    if (!output.value) {
      showToast('Nothing to download yet; paste some HTML first', 'error');
      return;
    }
    const name = wrapBox.checked && nameIn.value.trim() ? nameIn.value.trim() : 'converted';
    downloadText(output.value, `${name}.jsx`, 'text/javascript');
  });

  nameIn.disabled = !wrapBox.checked;
  run();
}
