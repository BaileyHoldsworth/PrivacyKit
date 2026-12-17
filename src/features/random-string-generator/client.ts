import { $ } from '../../lib/dom';
import { randomBytes } from '../../lib/random';
import { downloadText } from '../../lib/download';
import { copyText } from '../../lib/clipboard';

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~';
const HEX = '0123456789abcdef';
const LOOKALIKES = new Set(['O', '0', 'I', 'l', '1', '|']);
const MAX_LEN = 1024;
const MAX_COUNT = 10000;
const SHOW_CHARS = 1_000_000;

interface Preset {
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
  hex: boolean;
  custom: string;
}
const PRESETS: Record<string, Preset> = {
  alnum: { upper: true, lower: true, digits: true, symbols: false, hex: false, custom: '' },
  ascii: { upper: true, lower: true, digits: true, symbols: true, hex: false, custom: '' },
  'lower-alnum': { upper: false, lower: true, digits: true, symbols: false, hex: false, custom: '' },
  hex: { upper: false, lower: false, digits: false, symbols: false, hex: true, custom: '' },
  'hex-upper': { upper: false, lower: false, digits: false, symbols: false, hex: false, custom: '0123456789ABCDEF' },
  digits: { upper: false, lower: false, digits: true, symbols: false, hex: false, custom: '' },
  base32: { upper: false, lower: false, digits: false, symbols: false, hex: false, custom: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567' },
  base64url: { upper: true, lower: true, digits: true, symbols: false, hex: false, custom: '-_' },
};

/**
 * Draws `n` indices below `m` without modulo bias: bytes (or byte pairs, for
 * pools over 256) at or above the largest multiple of `m` are thrown away.
 */
function drawIndices(m: number, n: number): Uint16Array {
  const out = new Uint16Array(n);
  const wide = m > 256;
  const range = wide ? 65536 : 256;
  const limit = range - (range % m);
  let filled = 0;
  while (filled < n) {
    // Ask for a little more than needed to cover rejections.
    const want = Math.ceil(((n - filled) * range) / limit) + 16;
    const bytes = randomBytes(wide ? want * 2 : want);
    if (wide) {
      for (let i = 0; i + 1 < bytes.length && filled < n; i += 2) {
        const v = (bytes[i]! << 8) | bytes[i + 1]!;
        if (v < limit) out[filled++] = v % m;
      }
    } else {
      for (let i = 0; i < bytes.length && filled < n; i++) {
        const v = bytes[i]!;
        if (v < limit) out[filled++] = v % m;
      }
    }
  }
  return out;
}

function superscript(n: number): string {
  const map = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  return String(n)
    .split('')
    .map((d) => (d === '-' ? '⁻' : map[Number(d)]))
    .join('');
}

/** Number of possible strings, pool^length, shown as an integer or a × 10ⁿ. */
function formatSpace(pool: number, length: number): string {
  const log10 = length * Math.log10(pool);
  if (log10 < 15) return Math.round(pool ** length).toLocaleString('en-AU');
  const exp = Math.floor(log10);
  const mant = 10 ** (log10 - exp);
  return `${mant.toFixed(1)} × 10${superscript(exp)}`;
}

/** Birthday bound: chance that n draws from N possibilities contain a repeat. */
function repeatChance(n: number, log2N: number): number {
  if (n < 2) return 0;
  const pairs = (n * (n - 1)) / 2;
  if (log2N > 1000) return 0;
  const N = 2 ** log2N;
  return -Math.expm1(-pairs / N);
}

function formatChance(p: number): string {
  if (p === 0) return 'None';
  if (p >= 0.9995) return 'Near certain';
  if (p >= 0.01) return `${(p * 100).toFixed(p >= 0.1 ? 0 : 1)}%`;
  const exp = Math.round(-Math.log10(p));
  return `1 in ${exp >= 15 ? `10${superscript(exp)}` : Math.round(1 / p).toLocaleString('en-AU')}`;
}

const root = document.querySelector<HTMLElement>('[data-tool="random-string-generator"]');

if (root) {
  const presetSel = $<HTMLSelectElement>('#rsg-preset', root)!;
  const boxes = {
    upper: $<HTMLInputElement>('#rsg-upper', root)!,
    lower: $<HTMLInputElement>('#rsg-lower', root)!,
    digits: $<HTMLInputElement>('#rsg-digits', root)!,
    symbols: $<HTMLInputElement>('#rsg-symbols', root)!,
    hex: $<HTMLInputElement>('#rsg-hex', root)!,
  };
  const customIn = $<HTMLInputElement>('#rsg-custom', root)!;
  const noLookalike = $<HTMLInputElement>('#rsg-no-lookalike', root)!;
  const lengthIn = $<HTMLInputElement>('#rsg-length', root)!;
  const countIn = $<HTMLInputElement>('#rsg-count', root)!;
  const sepSel = $<HTMLSelectElement>('#rsg-sep', root)!;
  const uniqueBox = $<HTMLInputElement>('#rsg-unique', root)!;
  const errorEl = $('#rsg-error', root)!;
  const generateBtn = $<HTMLButtonElement>('#rsg-generate', root)!;
  const poolEl = $('#rsg-pool', root)!;
  const entropyEl = $('#rsg-entropy', root)!;
  const spaceEl = $('#rsg-space', root)!;
  const repeatEl = $('#rsg-repeat', root)!;
  const output = $<HTMLTextAreaElement>('#rsg-output', root)!;
  const copyBtn = $<HTMLButtonElement>('#rsg-copy', root)!;
  const downloadBtn = $<HTMLButtonElement>('#rsg-download', root)!;
  const statusEl = $('#rsg-status', root)!;

  let results: string[] = [];
  let joined = '';
  let busy = 0;

  const SEPS: Record<string, string> = {
    newline: '\n',
    comma: ',',
    'comma-space': ', ',
    space: ' ',
    tab: '\t',
    semicolon: ';',
  };

  function pool(): string[] {
    let chars = '';
    if (boxes.upper.checked) chars += UPPER;
    if (boxes.lower.checked) chars += LOWER;
    if (boxes.digits.checked) chars += DIGITS;
    if (boxes.symbols.checked) chars += SYMBOLS;
    if (boxes.hex.checked) chars += HEX;
    chars += customIn.value.replace(/[\r\n\t]/g, '');
    const seen = new Set<string>();
    for (const ch of chars) {
      if (noLookalike.checked && LOOKALIKES.has(ch)) continue;
      seen.add(ch);
    }
    return [...seen];
  }

  function readInt(el: HTMLInputElement, min: number, max: number, label: string): number | string {
    const raw = el.value.trim();
    const n = Number(raw);
    if (raw === '' || !Number.isInteger(n)) return `${label} must be a whole number.`;
    if (n < min || n > max) return `${label} must be between ${min.toLocaleString('en-AU')} and ${max.toLocaleString('en-AU')}.`;
    return n;
  }

  interface Plan {
    chars: string[];
    length: number;
    count: number;
    bits: number;
  }

  function plan(): Plan | string {
    const chars = pool();
    if (chars.length === 0) return 'Choose at least one character set or type some custom characters.';
    if (chars.length > 65536) return 'The custom set has more than 65,536 different characters; trim it down.';
    const length = readInt(lengthIn, 1, MAX_LEN, 'Length');
    if (typeof length === 'string') return length;
    const count = readInt(countIn, 1, MAX_COUNT, 'How many');
    if (typeof count === 'string') return count;
    const bits = length * Math.log2(chars.length);
    if (uniqueBox.checked && bits < Math.log2(count)) {
      const total = Math.round(chars.length ** length);
      return `Only ${total.toLocaleString('en-AU')} different strings of length ${length} can be made from ${chars.length} character${chars.length === 1 ? '' : 's'}, so ${count.toLocaleString('en-AU')} unique ones are impossible. Lengthen the strings, add characters, or ask for fewer.`;
    }
    return { chars, length, count, bits };
  }

  function updateStats(): Plan | null {
    const p = plan();
    if (typeof p === 'string') {
      errorEl.textContent = p;
      generateBtn.disabled = true;
      const chars = pool();
      poolEl.textContent = chars.length ? String(chars.length) : '–';
      return null;
    }
    errorEl.textContent = '';
    generateBtn.disabled = false;
    poolEl.textContent = p.chars.length.toLocaleString('en-AU');
    entropyEl.textContent = `${p.bits.toFixed(1)} bits`;
    spaceEl.textContent = formatSpace(p.chars.length, p.length);
    repeatEl.textContent = uniqueBox.checked ? 'None (unique)' : formatChance(repeatChance(p.count, p.bits));
    return p;
  }

  function syncPresetFromBoxes(): void {
    const current: Preset = {
      upper: boxes.upper.checked,
      lower: boxes.lower.checked,
      digits: boxes.digits.checked,
      symbols: boxes.symbols.checked,
      hex: boxes.hex.checked,
      custom: customIn.value,
    };
    const match = Object.entries(PRESETS).find(([, p]) =>
      (Object.keys(p) as (keyof Preset)[]).every((k) => p[k] === current[k])
    );
    presetSel.value = match ? match[0] : 'custom';
  }

  function render(): void {
    const sep = SEPS[sepSel.value] ?? '\n';
    joined = results.join(sep);
    if (joined.length > SHOW_CHARS) {
      // Show whole strings only, up to the display budget.
      let shown = 0;
      let chars = 0;
      while (shown < results.length && chars + results[shown]!.length + sep.length <= SHOW_CHARS) {
        chars += results[shown]!.length + sep.length;
        shown++;
      }
      output.value = results.slice(0, shown).join(sep);
      statusEl.textContent = `${results.length.toLocaleString('en-AU')} strings generated (${joined.length.toLocaleString('en-AU')} characters). The box shows the first ${shown.toLocaleString('en-AU')}; Copy and Download include all of them.`;
    } else {
      output.value = joined;
      statusEl.textContent = `${results.length.toLocaleString('en-AU')} string${results.length === 1 ? '' : 's'} of ${results[0]?.length ? [...results[0]].length : 0} character${[...(results[0] ?? '')].length === 1 ? '' : 's'} generated in this browser.`;
    }
    copyBtn.disabled = downloadBtn.disabled = results.length === 0;
  }

  async function generate(): Promise<void> {
    const p = updateStats();
    if (!p) return;
    const ticket = ++busy;
    generateBtn.disabled = true;
    const out: string[] = [];
    const seen = uniqueBox.checked ? new Set<string>() : null;
    const m = p.chars.length;
    // Rejection keeps unique draws fair; cap the attempts so a near-full space can't spin forever.
    let attempts = 0;
    const maxAttempts = p.count * 40 + 200_000;
    // Each slice draws about 200,000 characters, a few milliseconds of work.
    const perSlice = Math.max(1, Math.floor(200_000 / p.length));
    while (out.length < p.count) {
      const batch = Math.min(perSlice, p.count - out.length + (seen ? 64 : 0));
      const idx = drawIndices(m, batch * p.length);
      for (let s = 0; s < batch && out.length < p.count; s++) {
        let str = '';
        const base = s * p.length;
        for (let i = 0; i < p.length; i++) str += p.chars[idx[base + i]!];
        attempts++;
        if (seen) {
          if (seen.has(str)) continue;
          seen.add(str);
        }
        out.push(str);
      }
      if (attempts > maxAttempts) {
        errorEl.textContent = `Found only ${out.length.toLocaleString('en-AU')} unique strings after ${attempts.toLocaleString('en-AU')} tries; the space is nearly full. Ask for fewer or make the strings longer.`;
        break;
      }
      if (out.length < p.count) {
        await new Promise((r) => setTimeout(r, 0));
        if (ticket !== busy) return;
      }
    }
    if (ticket !== busy) return;
    results = out;
    render();
    generateBtn.disabled = false;
  }

  // ---------- Wiring ----------

  presetSel.addEventListener('change', () => {
    const p = PRESETS[presetSel.value];
    if (!p) return;
    boxes.upper.checked = p.upper;
    boxes.lower.checked = p.lower;
    boxes.digits.checked = p.digits;
    boxes.symbols.checked = p.symbols;
    boxes.hex.checked = p.hex;
    customIn.value = p.custom;
    void generate();
  });
  for (const b of Object.values(boxes)) {
    b.addEventListener('change', () => {
      syncPresetFromBoxes();
      void generate();
    });
  }
  let t = 0;
  const debounced = () => {
    updateStats();
    window.clearTimeout(t);
    t = window.setTimeout(() => void generate(), 250);
  };
  customIn.addEventListener('input', () => {
    syncPresetFromBoxes();
    debounced();
  });
  for (const el of [lengthIn, countIn]) el.addEventListener('input', debounced);
  for (const el of [noLookalike, uniqueBox]) el.addEventListener('change', () => void generate());
  sepSel.addEventListener('change', () => results.length && render());
  generateBtn.addEventListener('click', () => void generate());
  copyBtn.addEventListener('click', () => void copyText(joined));
  downloadBtn.addEventListener('click', () => {
    if (joined) downloadText(joined + (sepSel.value === 'newline' ? '\n' : ''), 'random-strings.txt');
  });

  void generate();
}
