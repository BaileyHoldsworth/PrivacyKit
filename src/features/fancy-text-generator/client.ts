import { $ } from '../../lib/dom';

/*
 * Fancy text: plain Latin letters swapped for styled Unicode characters.
 * Pure helpers are exported so Ui.astro renders every row at build time; the
 * DOM wiring at the bottom only updates text in place.
 */

export const MAX_INPUT = 5_000;

type Mapper = (ch: string) => string;

const cp = (n: number): string => String.fromCodePoint(n);

/**
 * A styled alphabet from Mathematical Alphanumeric Symbols (U+1D400 block):
 * capitals start at `upper`, small letters at `lower`, digits (if the style
 * has them) at `digits`. `holes` are letters Unicode had already encoded in
 * Letterlike Symbols, whose slots in the math block are reserved and empty.
 */
function mathAlphabet(upper: number, lower: number, digits?: number, holes: Record<string, number> = {}): Mapper {
  return (ch) => {
    const hole = holes[ch];
    if (hole !== undefined) return cp(hole);
    const c = ch.charCodeAt(0);
    if (ch.length !== 1) return ch;
    if (c >= 65 && c <= 90) return cp(upper + c - 65);
    if (c >= 97 && c <= 122) return cp(lower + c - 97);
    if (digits !== undefined && c >= 48 && c <= 57) return cp(digits + c - 48);
    return ch;
  };
}

function fromTable(table: Record<string, string>): Mapper {
  return (ch) => table[ch] ?? ch;
}

const circled: Mapper = (ch) => {
  const c = ch.charCodeAt(0);
  if (ch.length !== 1) return ch;
  if (c >= 65 && c <= 90) return cp(0x24b6 + c - 65);
  if (c >= 97 && c <= 122) return cp(0x24d0 + c - 97);
  if (c === 48) return cp(0x24ea);
  if (c >= 49 && c <= 57) return cp(0x2460 + c - 49);
  return ch;
};

const negativeCircled: Mapper = (ch) => {
  const c = ch.toUpperCase().charCodeAt(0);
  if (ch.length !== 1) return ch;
  if (c >= 65 && c <= 90) return cp(0x1f150 + c - 65);
  if (c === 48) return cp(0x24ff);
  if (c >= 49 && c <= 57) return cp(0x2776 + c - 49);
  return ch;
};

function capitalsOnly(start: number): Mapper {
  return (ch) => {
    const c = ch.toUpperCase().charCodeAt(0);
    if (ch.length === 1 && c >= 65 && c <= 90) return cp(start + c - 65);
    return ch;
  };
}

const fullwidth: Mapper = (ch) => {
  const c = ch.charCodeAt(0);
  if (ch === ' ') return '　';
  if (ch.length === 1 && c >= 0x21 && c <= 0x7e) return cp(c + 0xfee0);
  return ch;
};

const SMALL_CAPS: Record<string, string> = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ',
  n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
};

const UPSIDE_DOWN: Record<string, string> = {
  a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ',
  n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
  A: '∀', B: 'ᗺ', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'Ⅎ', G: '⅁', H: 'H', I: 'I', J: 'ſ', K: 'ꓘ', L: '˥', M: 'W',
  N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ᴚ', S: 'S', T: '⊥', U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
  '1': 'Ɩ', '2': 'ᄅ', '3': 'Ɛ', '4': 'ㄣ', '5': 'ϛ', '6': '9', '7': 'ㄥ', '8': '8', '9': '6', '0': '0',
  '.': '˙', ',': "'", "'": ',', '"': '„', '?': '¿', '!': '¡', '(': ')', ')': '(', '[': ']', ']': '[',
  '{': '}', '}': '{', '<': '>', '>': '<', _: '‾', '&': '⅋', ';': '؛',
};

function combining(mark: string): (text: string) => string {
  return (text) => {
    let out = '';
    for (const ch of text) out += ch === '\n' || ch === '\r' ? ch : ch + mark;
    return out;
  };
}

export interface Style {
  id: string;
  name: string;
  convert: (text: string) => string;
}

const byChar = (m: Mapper) => (text: string) => {
  let out = '';
  for (const ch of text) out += m(ch);
  return out;
};

export const STYLES: Style[] = [
  { id: 'bold', name: 'Bold', convert: byChar(mathAlphabet(0x1d400, 0x1d41a, 0x1d7ce)) },
  { id: 'italic', name: 'Italic', convert: byChar(mathAlphabet(0x1d434, 0x1d44e, undefined, { h: 0x210e })) },
  { id: 'bold-italic', name: 'Bold italic', convert: byChar(mathAlphabet(0x1d468, 0x1d482)) },
  {
    id: 'script',
    name: 'Script',
    convert: byChar(
      mathAlphabet(0x1d49c, 0x1d4b6, undefined, {
        B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211b,
        e: 0x212f, g: 0x210a, o: 0x2134,
      })
    ),
  },
  { id: 'bold-script', name: 'Bold script', convert: byChar(mathAlphabet(0x1d4d0, 0x1d4ea)) },
  {
    id: 'fraktur',
    name: 'Fraktur',
    convert: byChar(mathAlphabet(0x1d504, 0x1d51e, undefined, { C: 0x212d, H: 0x210c, I: 0x2111, R: 0x211c, Z: 0x2128 })),
  },
  { id: 'bold-fraktur', name: 'Bold Fraktur', convert: byChar(mathAlphabet(0x1d56c, 0x1d586)) },
  {
    id: 'double-struck',
    name: 'Double-struck',
    convert: byChar(
      mathAlphabet(0x1d538, 0x1d552, 0x1d7d8, {
        C: 0x2102, H: 0x210d, N: 0x2115, P: 0x2119, Q: 0x211a, R: 0x211d, Z: 0x2124,
      })
    ),
  },
  { id: 'sans', name: 'Sans-serif', convert: byChar(mathAlphabet(0x1d5a0, 0x1d5ba, 0x1d7e2)) },
  { id: 'sans-bold', name: 'Sans-serif bold', convert: byChar(mathAlphabet(0x1d5d4, 0x1d5ee, 0x1d7ec)) },
  { id: 'sans-italic', name: 'Sans-serif italic', convert: byChar(mathAlphabet(0x1d608, 0x1d622)) },
  { id: 'sans-bold-italic', name: 'Sans-serif bold italic', convert: byChar(mathAlphabet(0x1d63c, 0x1d656)) },
  { id: 'mono', name: 'Monospace', convert: byChar(mathAlphabet(0x1d670, 0x1d68a, 0x1d7f6)) },
  { id: 'circled', name: 'Circled', convert: byChar(circled) },
  { id: 'negative-circled', name: 'Negative circled', convert: byChar(negativeCircled) },
  { id: 'squared', name: 'Squared', convert: byChar(capitalsOnly(0x1f130)) },
  { id: 'negative-squared', name: 'Negative squared', convert: byChar(capitalsOnly(0x1f170)) },
  { id: 'fullwidth', name: 'Fullwidth', convert: byChar(fullwidth) },
  { id: 'small-caps', name: 'Small caps', convert: byChar(fromTable(SMALL_CAPS)) },
  {
    id: 'upside-down',
    name: 'Upside down',
    convert: (text) => {
      const mapped = Array.from(text, (ch) => UPSIDE_DOWN[ch] ?? ch);
      return mapped.reverse().join('');
    },
  },
  { id: 'strike', name: 'Strikethrough', convert: combining('̶') },
  { id: 'underline', name: 'Underline', convert: combining('̲') },
];

// -------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="fancy-text-generator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const input = $<HTMLTextAreaElement>('#fty-input', root)!;
  const err = $('#fty-error', root)!;
  const count = $('#fty-count', root)!;
  const status = $('#fty-status', root)!;
  const clearBtn = $<HTMLButtonElement>('#fty-clear', root)!;
  const outs = STYLES.map((s) => ({ style: s, el: $(`#fty-out-${s.id}`, root)! }));

  let statusTimer: ReturnType<typeof setTimeout> | undefined;

  function update(): void {
    err.textContent = '';
    let text = input.value;
    if (text.length > MAX_INPUT) {
      err.textContent = `Only the first ${MAX_INPUT.toLocaleString()} characters are styled. Fancy text suits short lines such as bios and names.`;
      text = text.slice(0, MAX_INPUT);
    }
    const chars = Array.from(text).length;
    count.textContent = `${chars.toLocaleString()} ${chars === 1 ? 'character' : 'characters'}`;
    const shown = text.trim() ? text : '';
    for (const o of outs) o.el.textContent = shown ? o.style.convert(shown) : '';
    // Announce once typing pauses, not on every keystroke: reading 22 rows of
    // styled symbols aloud would drown a screen reader.
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      status.textContent = shown
        ? `${STYLES.length} styles updated. Each row has its own Copy button.`
        : 'Type something to see it in every style.';
    }, 900);
  }

  input.addEventListener('input', update);
  clearBtn.addEventListener('click', () => {
    input.value = '';
    update();
    input.focus();
  });

  update();
  clearBtn.disabled = false;
}
