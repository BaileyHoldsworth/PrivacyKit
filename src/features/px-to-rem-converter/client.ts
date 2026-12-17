import { $, onInput } from '../../lib/dom';
import { downloadText } from '../../lib/download';

/*
 * Pure conversion code first (exported so Ui.astro renders the default
 * results at build time with the same code), DOM wiring below.
 */

/** Round to `places` decimals and drop trailing zeros: 1.1250 becomes "1.125". */
export function fmt(n: number, places = 4): string {
  if (!Number.isFinite(n)) return '';
  const s = n.toFixed(places);
  const t = s.includes('.') ? s.replace(/\.?0+$/, '') : s;
  return t === '-0' || t === '' ? '0' : t;
}

export interface BulkOptions {
  root: number;
  direction: 'px-rem' | 'rem-px';
  keepHairlines: boolean;
  skipMedia: boolean;
  places: number;
}

export interface BulkResult {
  out: string;
  converted: number;
  skipped: number;
}

/** A number with a unit and nothing else, e.g. "-7px" or ".5rem". */
const NUM_UNIT = /^(-?(?:\d+\.?\d*|\.\d+))(px|rem)$/i;
const NAME_RUN = /[\w.%#-]+/g;

// Token alternatives, in priority order. Comments, strings and url() are
// copied as they are; the last alternative is a run of name-like characters.
const COMMENT = /\/\*[\s\S]*?(?:\*\/|$)/.source;
const DQ_STRING = /"(?:[^"\\\n]|\\[\s\S])*"?/.source;
const SQ_STRING = /'(?:[^'\\\n]|\\[\s\S])*'?/.source;
const URL_FN = /\burl\([^)]*\)?/.source;
const AT_PRELUDE = /@(?:media|container|custom-media)\b[^{;]*/.source;
const NAME = /[\w.%#-]+/.source;

function tokenRegex(skipMedia: boolean): RegExp {
  const alts = [COMMENT, DQ_STRING, SQ_STRING, URL_FN];
  if (skipMedia) alts.push(AT_PRELUDE);
  alts.push(NAME);
  return new RegExp(alts.join('|'), 'gi');
}

/**
 * Convert px to rem (or rem to px) across a CSS text. It is a generator that
 * pauses every 2,000 tokens so the page can stay responsive on huge input.
 * A number-with-unit token is converted only when the whole run of name
 * characters is that number, so `.mt-16px` and `#a1b2c3` never change.
 * @media and @container preludes are left alone when `skipMedia` is set,
 * because rem there means the browser default rather than your root size.
 */
export function* convertSteps(css: string, o: BulkOptions): Generator<void, BulkResult, void> {
  const re = tokenRegex(o.skipMedia);
  const want = o.direction === 'px-rem' ? 'px' : 'rem';
  const parts: string[] = [];
  let last = 0;
  let converted = 0;
  let skipped = 0;
  let count = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) {
    const t = m[0];
    if (!t) {
      re.lastIndex++;
      continue;
    }
    const c = t[0]!;
    if (c === '@') {
      for (const w of t.match(NAME_RUN) ?? []) {
        const n = NUM_UNIT.exec(w);
        if (n && n[2]!.toLowerCase() === want) skipped++;
      }
    } else if (c !== '/' && c !== '"' && c !== "'" && !/^url\(/i.test(t)) {
      const n = NUM_UNIT.exec(t);
      if (n && n[2]!.toLowerCase() === want) {
        const v = parseFloat(n[1]!);
        let rep: string | null = null;
        if (v === 0) rep = '0';
        else if (want === 'rem') rep = `${fmt(v * o.root, o.places)}px`;
        else if (o.keepHairlines && Math.abs(v) <= 1) skipped++;
        else rep = `${fmt(v / o.root, o.places)}rem`;
        if (rep !== null) {
          converted++;
          parts.push(css.slice(last, m.index), rep);
          last = m.index + t.length;
        }
      }
    }
    if (++count % 2000 === 0) yield;
  }
  parts.push(css.slice(last));
  return { out: parts.join(''), converted, skipped };
}

/** Run the whole conversion in one go (build time and small inputs). */
export function convertCss(css: string, o: BulkOptions): BulkResult {
  const it = convertSteps(css, o);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}

export const SAMPLE_CSS = `.card {
  padding: 24px 32px;
  margin-bottom: 40px;
  font-size: 18px;
  line-height: 28px;
  border: 1px solid #d6d0c4;
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
}

/* Breakpoints stay in px by default */
@media (min-width: 768px) {
  .card {
    padding: 40px 48px;
    font-size: 20px;
  }
}`;

export const DEFAULT_BULK: BulkOptions = {
  root: 16,
  direction: 'px-rem',
  keepHairlines: true,
  skipMedia: true,
  places: 4,
};

// ------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="px-to-rem-converter"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const rootInput = $<HTMLInputElement>('#rem-root', root)!;
  const parentInput = $<HTMLInputElement>('#rem-parent', root)!;
  const pxInput = $<HTMLInputElement>('#rem-px', root)!;
  const remInput = $<HTMLInputElement>('#rem-rem', root)!;
  const emInput = $<HTMLInputElement>('#rem-em', root)!;
  const sizeError = $('#rem-size-error', root)!;
  const summary = $('#rem-summary', root)!;
  const cssIn = $<HTMLTextAreaElement>('#rem-css-in', root)!;
  const cssOut = $<HTMLTextAreaElement>('#rem-css-out', root)!;
  const direction = $<HTMLSelectElement>('#rem-direction', root)!;
  const placesSel = $<HTMLSelectElement>('#rem-places', root)!;
  const hairline = $<HTMLInputElement>('#rem-hairline', root)!;
  const media = $<HTMLInputElement>('#rem-media', root)!;
  const bulkError = $('#rem-bulk-error', root)!;
  const statConverted = $('#rem-stat-converted', root)!;
  const statSkipped = $('#rem-stat-skipped', root)!;
  const downloadBtn = $<HTMLButtonElement>('#rem-download', root)!;
  const clearBtn = $<HTMLButtonElement>('#rem-clear', root)!;

  const MAX_CSS = 2_000_000;
  /** Which of the three value fields the user last typed in. */
  let source: 'px' | 'rem' | 'em' = 'px';

  const sizeOf = (el: HTMLInputElement): number | null => {
    const v = parseFloat(el.value);
    return Number.isFinite(v) && v > 0 && v <= 1000 ? v : null;
  };

  function renderSingle(): void {
    const rootPx = sizeOf(rootInput);
    const parentPx = sizeOf(parentInput);
    rootInput.setAttribute('aria-invalid', String(rootPx === null));
    parentInput.setAttribute('aria-invalid', String(parentPx === null));
    if (rootPx === null || parentPx === null) {
      sizeError.textContent = `Enter a ${rootPx === null ? 'root' : 'parent'} font size between 0 and 1000 px. Browsers default to 16.`;
      summary.textContent = '–';
      return;
    }
    sizeError.textContent = '';
    const fields = { px: pxInput, rem: remInput, em: emInput };
    const raw = fields[source].value.trim();
    const v = parseFloat(raw);
    if (!raw || !Number.isFinite(v)) {
      for (const [k, el] of Object.entries(fields)) if (k !== source) el.value = '';
      summary.textContent = raw ? 'Type a number, such as 24 or 1.5.' : '–';
      return;
    }
    const px = source === 'px' ? v : source === 'rem' ? v * rootPx : v * parentPx;
    if (source !== 'px') pxInput.value = fmt(px);
    if (source !== 'rem') remInput.value = fmt(px / rootPx);
    if (source !== 'em') emInput.value = fmt(px / parentPx);
    summary.textContent = `${fmt(px)}px = ${fmt(px / rootPx)}rem = ${fmt(px / parentPx)}em`;
  }

  let job = 0;

  async function renderBulk(): Promise<void> {
    const my = ++job;
    const rootPx = sizeOf(rootInput);
    const text = cssIn.value;
    if (rootPx === null) {
      bulkError.textContent = 'Set a valid root font size above to convert CSS.';
      return;
    }
    if (text.length > MAX_CSS) {
      bulkError.textContent = `That is ${text.length.toLocaleString('en-AU')} characters; the limit is ${MAX_CSS.toLocaleString('en-AU')}. Split the file and convert it in parts.`;
      return;
    }
    bulkError.textContent = '';
    if (!text.trim()) {
      cssOut.value = '';
      statConverted.textContent = '0';
      statSkipped.textContent = '0';
      return;
    }
    const it = convertSteps(text, {
      root: rootPx,
      direction: direction.value as BulkOptions['direction'],
      keepHairlines: hairline.checked,
      skipMedia: media.checked,
      places: Number(placesSel.value),
    });
    // Slices of about 8 ms keep typing responsive on a very large stylesheet.
    let t0 = performance.now();
    let step = it.next();
    while (!step.done) {
      if (performance.now() - t0 > 8) {
        await new Promise((r) => setTimeout(r, 0));
        if (my !== job) return;
        t0 = performance.now();
      }
      step = it.next();
    }
    const r = step.value;
    cssOut.value = r.out;
    statConverted.textContent = r.converted.toLocaleString('en-AU');
    statSkipped.textContent = r.skipped.toLocaleString('en-AU');
    if (r.converted === 0 && r.skipped === 0) {
      bulkError.textContent = `No ${direction.value === 'px-rem' ? 'px' : 'rem'} values found in that CSS.`;
    }
  }

  for (const [key, el] of [
    ['px', pxInput],
    ['rem', remInput],
    ['em', emInput],
  ] as const) {
    el.addEventListener('input', () => {
      source = key;
      renderSingle();
    });
  }

  // The parent size follows the root until someone changes it by hand.
  let parentTouched = false;
  rootInput.addEventListener('input', () => {
    if (!parentTouched && sizeOf(rootInput) !== null) parentInput.value = rootInput.value;
    renderSingle();
    void renderBulk();
  });
  parentInput.addEventListener('input', () => {
    parentTouched = true;
    renderSingle();
  });

  onInput(cssIn, () => void renderBulk(), 150);
  for (const el of [direction, placesSel, hairline, media]) el.addEventListener('change', () => void renderBulk());
  const syncHairline = () => {
    hairline.disabled = direction.value !== 'px-rem';
  };
  direction.addEventListener('change', syncHairline);
  syncHairline();

  downloadBtn.addEventListener('click', () => {
    if (cssOut.value) {
      downloadText(cssOut.value, direction.value === 'px-rem' ? 'converted-rem.css' : 'converted-px.css', 'text/css');
    }
  });
  clearBtn.addEventListener('click', () => {
    cssIn.value = '';
    void renderBulk();
    cssIn.focus();
  });

  renderSingle();
  void renderBulk();
}
