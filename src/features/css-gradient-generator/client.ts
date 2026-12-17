import { $, $$ } from '../../lib/dom';
import { randomInt } from '../../lib/random';

/*
 * Pure gradient model first (exported so Ui.astro renders the default
 * gradient and presets at build time with the same code), DOM wiring below.
 */

export type GradType = 'linear' | 'radial' | 'conic';
export type Space = 'srgb' | 'oklab' | 'oklch';

export interface Stop {
  id: number;
  r: number;
  g: number;
  b: number;
  /** 0-1 */
  a: number;
  /** 0-100, percent along the gradient line */
  pos: number;
}

export interface Gradient {
  type: GradType;
  /** Linear: direction. Conic: start angle. Degrees. */
  angle: number;
  shape: 'ellipse' | 'circle';
  size: 'farthest-corner' | 'farthest-side' | 'closest-corner' | 'closest-side';
  /** Radial and conic centre, percent */
  x: number;
  y: number;
  repeating: boolean;
  space: Space;
  stops: Stop[];
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const hex2 = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
const num = (n: number) => String(+n.toFixed(1));

export function toHex({ r, g, b }: { r: number; g: number; b: number }): string {
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

export function hexToStop(hex: string, pos: number, id = 0, a = 1): Stop {
  const n = parseInt(hex.replace('#', ''), 16);
  return { id, r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a, pos };
}

/** CSS colour for one stop: hex when opaque, rgba() when it carries transparency. */
export function stopColour(s: Stop): string {
  if (s.a >= 1) return toHex(s);
  return `rgba(${Math.round(s.r)}, ${Math.round(s.g)}, ${Math.round(s.b)}, ${+s.a.toFixed(2)})`;
}

export function sortedStops(stops: Stop[]): Stop[] {
  return [...stops].sort((p, q) => p.pos - q.pos || p.id - q.id);
}

function stopList(stops: Stop[]): string {
  return sortedStops(stops)
    .map((s) => `${stopColour(s)} ${num(s.pos)}%`)
    .join(', ');
}

/** Everything before the first colour stop: direction, shape, centre, interpolation space. */
function prelude(g: Gradient, space: Space): string {
  const parts: string[] = [];
  const centred = g.x === 50 && g.y === 50;
  if (g.type === 'linear') {
    parts.push(`${num(g.angle)}deg`);
  } else if (g.type === 'radial') {
    if (g.shape === 'circle') parts.push('circle');
    if (g.size !== 'farthest-corner') parts.push(g.size);
    if (!centred) parts.push(`at ${num(g.x)}% ${num(g.y)}%`);
  } else {
    if (g.angle !== 0) parts.push(`from ${num(g.angle)}deg`);
    if (!centred) parts.push(`at ${num(g.x)}% ${num(g.y)}%`);
  }
  if (space !== 'srgb') parts.push(`in ${space}`);
  return parts.join(' ');
}

/** The gradient function itself, e.g. `linear-gradient(90deg, #… 0%, #… 100%)`. */
export function gradientValue(g: Gradient, space: Space = g.space): string {
  const fn = `${g.repeating ? 'repeating-' : ''}${g.type}-gradient`;
  const pre = prelude(g, space);
  return `${fn}(${pre ? `${pre}, ` : ''}${stopList(g.stops)})`;
}

/** Colour of the stop list at `p` percent, mixed channel by channel in sRGB. */
export function sampleAt(stops: Stop[], p: number): { r: number; g: number; b: number; a: number } {
  const s = sortedStops(stops);
  if (s.length === 0) return { r: 0, g: 0, b: 0, a: 1 };
  if (p <= s[0]!.pos) return { ...s[0]! };
  const last = s[s.length - 1]!;
  if (p >= last.pos) return { ...last };
  for (let i = 0; i < s.length - 1; i++) {
    const lo = s[i]!;
    const hi = s[i + 1]!;
    if (p >= lo.pos && p <= hi.pos) {
      const t = hi.pos === lo.pos ? 0 : (p - lo.pos) / (hi.pos - lo.pos);
      return {
        r: lo.r + (hi.r - lo.r) * t,
        g: lo.g + (hi.g - lo.g) * t,
        b: lo.b + (hi.b - lo.b) * t,
        a: lo.a + (hi.a - lo.a) * t,
      };
    }
  }
  return { ...last };
}

/** Average colour over the whole stop list: the solid fallback for old browsers. */
export function averageHex(stops: Stop[]): string {
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i <= 100; i++) {
    const c = sampleAt(stops, i);
    r += c.r;
    g += c.g;
    b += c.b;
  }
  return toHex({ r: r / 101, g: g / 101, b: b / 101 });
}

/** The CSS declarations shown in the output box. */
export function cssOutput(g: Gradient, fallback: boolean): string {
  const modern = gradientValue(g);
  if (!fallback) return `background: ${modern};`;
  const lines = [`background-color: ${averageHex(g.stops)};`];
  // Browsers that don't understand `in oklab` drop the whole declaration,
  // so give them an sRGB version first; later lines win where supported.
  if (g.space !== 'srgb') lines.push(`background-image: ${gradientValue(g, 'srgb')};`);
  lines.push(`background-image: ${modern};`);
  return lines.join('\n');
}

// ------------------------------------------------------------------ Presets

interface PresetDef {
  name: string;
  g: Omit<Gradient, 'stops'>;
  stops: [string, number][];
}

const base: Omit<Gradient, 'stops'> = {
  type: 'linear',
  angle: 90,
  shape: 'ellipse',
  size: 'farthest-corner',
  x: 50,
  y: 50,
  repeating: false,
  space: 'srgb',
};

const PRESET_DEFS: PresetDef[] = [
  { name: 'Harbour dusk', g: { ...base, angle: 120 }, stops: [['#1f4e8c', 0], ['#c86b98', 55], ['#f6c28b', 100]] },
  { name: 'Apricot', g: { ...base, angle: 135 }, stops: [['#f6d365', 0], ['#fda085', 100]] },
  { name: 'Clear sky', g: { ...base, angle: 180 }, stops: [['#a1c4fd', 0], ['#c2e9fb', 100]] },
  { name: 'Ink wash', g: { ...base, angle: 160 }, stops: [['#141e30', 0], ['#2c4a7a', 55], ['#a7bfe8', 100]] },
  { name: 'Moss', g: { ...base, angle: 45, space: 'oklab' }, stops: [['#134e5e', 0], ['#71b280', 100]] },
  {
    name: 'Paper glow',
    g: { ...base, type: 'radial', x: 30, y: 20 },
    stops: [['#fffdf8', 0], ['#f3ead7', 55], ['#d8c8a8', 100]],
  },
  {
    name: 'Sunrise',
    g: { ...base, type: 'radial', shape: 'circle', x: 50, y: 100 },
    stops: [['#fff4d6', 0], ['#f2b880', 35], ['#c0587e', 70], ['#3a2e5a', 100]],
  },
  {
    name: 'Colour wheel',
    g: { ...base, type: 'conic' },
    stops: [
      ['#ff0000', 0],
      ['#ffff00', 16.7],
      ['#00ff00', 33.3],
      ['#00ffff', 50],
      ['#0000ff', 66.7],
      ['#ff00ff', 83.3],
      ['#ff0000', 100],
    ],
  },
  {
    name: 'Pinstripe',
    g: { ...base, angle: 45, repeating: true },
    stops: [['#f2efe8', 0], ['#f2efe8', 6], ['#d9d0bf', 6], ['#d9d0bf', 8]],
  },
];

export function presetGradient(i: number): Gradient {
  const def = PRESET_DEFS[i] ?? PRESET_DEFS[0]!;
  return { ...def.g, stops: def.stops.map(([hex, pos], k) => hexToStop(hex, pos, k + 1)) };
}

export const PRESETS = PRESET_DEFS.map((d, i) => ({ name: d.name, css: gradientValue(presetGradient(i)) }));

// ------------------------------------------------------------- OKLCH (random)

/** OKLCH to 8-bit sRGB, reducing chroma until the colour fits the sRGB gamut. */
function oklchToRgb(L: number, C: number, H: number): { r: number; g: number; b: number } {
  const lin = (c: number): [number, number, number] => {
    const h = (H * Math.PI) / 180;
    const A = c * Math.cos(h);
    const B = c * Math.sin(h);
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  };
  const fits = (c: number) => lin(c).every((v) => v >= -1e-6 && v <= 1 + 1e-6);
  let c = C;
  if (!fits(c)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    c = lo;
  }
  const enc = (x: number) => {
    const v = clamp(x, 0, 1);
    return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255);
  };
  const [r, g, b] = lin(c);
  return { r: enc(r), g: enc(g), b: enc(b) };
}

// ------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="css-gradient-generator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const preview = $('#grd-preview', root)!;
  const track = $('#grd-track', root)!;
  const trackFill = $('#grd-track-fill', root)!;
  const typeBtns = $$<HTMLButtonElement>('[data-grd-type]', root);
  const angleRange = $<HTMLInputElement>('#grd-angle', root)!;
  const angleNum = $<HTMLInputElement>('#grd-angle-num', root)!;
  const angleLabel = $('#grd-angle-label', root)!;
  const angleField = $('#grd-angle-field', root)!;
  const radialFields = $('#grd-radial', root)!;
  const shapeSel = $<HTMLSelectElement>('#grd-shape', root)!;
  const sizeSel = $<HTMLSelectElement>('#grd-size', root)!;
  const centreFields = $('#grd-centre', root)!;
  const xRange = $<HTMLInputElement>('#grd-x', root)!;
  const yRange = $<HTMLInputElement>('#grd-y', root)!;
  const xVal = $('#grd-x-value', root)!;
  const yVal = $('#grd-y-value', root)!;
  const repeatBox = $<HTMLInputElement>('#grd-repeat', root)!;
  const spaceSel = $<HTMLSelectElement>('#grd-space', root)!;
  const spaceNote = $('#grd-space-note', root)!;
  const hexInput = $<HTMLInputElement>('#grd-stop-hex', root)!;
  const picker = $<HTMLInputElement>('#grd-stop-picker', root)!;
  const posInput = $<HTMLInputElement>('#grd-stop-pos', root)!;
  const alphaRange = $<HTMLInputElement>('#grd-stop-alpha', root)!;
  const alphaVal = $('#grd-stop-alpha-value', root)!;
  const stopError = $('#grd-stop-error', root)!;
  const stopLegend = $('#grd-stop-legend', root)!;
  const addBtn = $<HTMLButtonElement>('#grd-add', root)!;
  const removeBtn = $<HTMLButtonElement>('#grd-remove', root)!;
  const reverseBtn = $<HTMLButtonElement>('#grd-reverse', root)!;
  const spreadBtn = $<HTMLButtonElement>('#grd-spread', root)!;
  const randomBtn = $<HTMLButtonElement>('#grd-random', root)!;
  const fallbackBox = $<HTMLInputElement>('#grd-fallback', root)!;
  const output = $<HTMLTextAreaElement>('#grd-css', root)!;
  const status = $('#grd-status', root)!;
  const presetBtns = $$<HTMLButtonElement>('[data-grd-preset]', root);

  const MAX_STOPS = 12;
  let nextId = 100;
  let state: Gradient = presetGradient(0);
  let selected = state.stops[0]!.id;
  let drag: { id: number; pointer: number } | null = null;

  const supportsSpace = (space: Space) =>
    space === 'srgb' || CSS.supports('background-image', `linear-gradient(in ${space}, red, blue)`);

  // ------------------------------------------------------------ colour parse
  const probe = document.createElement('span');
  probe.hidden = true;
  root.appendChild(probe);

  function parseColour(raw: string): { r: number; g: number; b: number; a: number } | null {
    let s = raw.trim();
    if (!s || s.length > 120) return null;
    if (/^([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) s = `#${s}`;
    if (/^(inherit|initial|unset|revert|revert-layer|currentcolor)$/i.test(s) || !CSS.supports('color', s)) return null;
    probe.style.color = '';
    probe.style.color = s;
    const m = getComputedStyle(probe).color.match(
      /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i
    );
    if (m) {
      const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      return { r: Math.round(+m[1]!), g: Math.round(+m[2]!), b: Math.round(+m[3]!), a: clamp(a, 0, 1) };
    }
    // oklch(), lab() and color() compute to their own space; let a canvas convert.
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return { r: d[0]!, g: d[1]!, b: d[2]!, a: d[3]! / 255 };
  }

  // ---------------------------------------------------------------- helpers
  const current = () => state.stops.find((s) => s.id === selected) ?? state.stops[0]!;
  const ordinal = (s: Stop) => sortedStops(state.stops).indexOf(s) + 1;

  function describeStop(s: Stop): string {
    const alpha = s.a < 1 ? `, ${Math.round(s.a * 100)}% opacity` : '';
    return `Colour stop ${ordinal(s)} of ${state.stops.length}: ${toHex(s)}${alpha} at ${num(s.pos)}%`;
  }

  // ----------------------------------------------------------------- render
  function renderHandles(): void {
    const existing = new Map($$<HTMLButtonElement>('.grd-stop', track).map((b) => [Number(b.dataset.id), b]));
    for (const s of state.stops) {
      let btn = existing.get(s.id);
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'grd-stop';
        btn.dataset.id = String(s.id);
        btn.setAttribute('aria-describedby', 'grd-track-keys');
        track.appendChild(btn);
      }
      existing.delete(s.id);
      btn.style.left = `${s.pos}%`;
      btn.style.setProperty('--grd-c', stopColour(s));
      btn.setAttribute('aria-pressed', String(s.id === selected));
      btn.setAttribute('aria-label', describeStop(s));
    }
    for (const stale of existing.values()) stale.remove();
  }

  /** Sync the editor fields to the selected stop (skipping the one being typed in). */
  function renderEditor(skip?: HTMLElement): void {
    const s = current();
    stopLegend.textContent = `Selected stop (${ordinal(s)} of ${state.stops.length})`;
    if (skip !== hexInput) {
      hexInput.value = s.a < 1 ? stopColour(s) : toHex(s);
      hexInput.removeAttribute('aria-invalid');
      stopError.textContent = '';
    }
    if (skip !== picker) picker.value = toHex(s);
    if (skip !== posInput) posInput.value = num(s.pos);
    if (skip !== alphaRange) alphaRange.value = String(Math.round(s.a * 100));
    alphaVal.textContent = `${Math.round(s.a * 100)}%`;
    removeBtn.disabled = state.stops.length <= 2;
    addBtn.disabled = state.stops.length >= MAX_STOPS;
  }

  function renderControls(): void {
    for (const b of typeBtns) {
      const on = b.dataset.grdType === state.type;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    }
    angleField.hidden = state.type === 'radial';
    angleLabel.textContent = state.type === 'conic' ? 'Start angle (degrees)' : 'Angle (degrees)';
    radialFields.hidden = state.type !== 'radial';
    centreFields.hidden = state.type === 'linear';
    angleRange.value = String(state.angle);
    if (document.activeElement !== angleNum) angleNum.value = num(state.angle);
    shapeSel.value = state.shape;
    sizeSel.value = state.size;
    xRange.value = String(state.x);
    yRange.value = String(state.y);
    xVal.textContent = `${state.x}%`;
    yVal.textContent = `${state.y}%`;
    repeatBox.checked = state.repeating;
    spaceSel.value = state.space;
  }

  function render(opts: { skip?: HTMLElement; controls?: boolean } = {}): void {
    const space = supportsSpace(state.space) ? state.space : 'srgb';
    preview.style.backgroundImage = gradientValue(state, space);
    const trackGrad: Gradient = { ...state, type: 'linear', angle: 90, repeating: false, space };
    trackFill.style.backgroundImage = gradientValue(trackGrad);
    spaceNote.textContent =
      space === state.space
        ? ''
        : `This browser can't draw ${state.space.toUpperCase()} gradients yet, so the preview shows the sRGB blend. The CSS keeps your choice.`;
    renderHandles();
    renderEditor(opts.skip);
    if (opts.controls) renderControls();
    output.value = cssOutput(state, fallbackBox.checked);
    const kind = state.repeating ? `repeating ${state.type}` : state.type;
    const where =
      state.type === 'linear'
        ? ` at ${num(state.angle)}°`
        : state.type === 'conic'
          ? ` from ${num(state.angle)}°`
          : ` ${state.shape}`;
    status.textContent = `${kind[0]!.toUpperCase()}${kind.slice(1)} gradient${where}, ${state.stops.length} colour stops.`;
  }

  // ------------------------------------------------------------ stop edits
  function insertStop(pos: number): Stop {
    const c = sampleAt(state.stops, pos);
    const s: Stop = { id: nextId++, r: Math.round(c.r), g: Math.round(c.g), b: Math.round(c.b), a: +c.a.toFixed(2), pos };
    state.stops.push(s);
    return s;
  }

  function addInLargestGap(): void {
    if (state.stops.length >= MAX_STOPS) return;
    const s = sortedStops(state.stops);
    let best = { gap: -1, at: 50 };
    if (s[0]!.pos > 0) best = { gap: s[0]!.pos, at: s[0]!.pos / 2 };
    for (let i = 0; i < s.length - 1; i++) {
      const gap = s[i + 1]!.pos - s[i]!.pos;
      if (gap > best.gap) best = { gap, at: s[i]!.pos + gap / 2 };
    }
    const tail = 100 - s[s.length - 1]!.pos;
    if (tail > best.gap) best = { gap: tail, at: s[s.length - 1]!.pos + tail / 2 };
    const added = insertStop(Math.round(best.at * 10) / 10);
    selected = added.id;
    render();
    focusHandle(added.id);
  }

  function removeStop(id: number): void {
    if (state.stops.length <= 2) return;
    const order = sortedStops(state.stops);
    const idx = order.findIndex((s) => s.id === id);
    state.stops = state.stops.filter((s) => s.id !== id);
    const next = sortedStops(state.stops)[Math.min(idx, state.stops.length - 1)]!;
    selected = next.id;
    render();
    focusHandle(next.id);
  }

  function focusHandle(id: number): void {
    track.querySelector<HTMLButtonElement>(`.grd-stop[data-id="${id}"]`)?.focus();
  }

  function posFromPointer(e: PointerEvent): number {
    const rect = track.getBoundingClientRect();
    return Math.round(clamp(((e.clientX - rect.left) / rect.width) * 100, 0, 100));
  }

  // Pointer: press a handle to drag it, press the bar to add a stop there.
  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const handle = (e.target as HTMLElement).closest<HTMLElement>('.grd-stop');
    let stop: Stop | undefined;
    if (handle) stop = state.stops.find((s) => s.id === Number(handle.dataset.id));
    else if (state.stops.length < MAX_STOPS) stop = insertStop(posFromPointer(e));
    if (!stop) return;
    e.preventDefault();
    selected = stop.id;
    drag = { id: stop.id, pointer: e.pointerId };
    track.setPointerCapture(e.pointerId);
    render();
    focusHandle(stop.id);
  });
  track.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const s = state.stops.find((x) => x.id === drag!.id);
    if (!s) return;
    const p = posFromPointer(e);
    if (p !== s.pos) {
      s.pos = p;
      render();
    }
  });
  const endDrag = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.pointer) drag = null;
  };
  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);

  // Keyboard on a focused handle.
  track.addEventListener('keydown', (e) => {
    const handle = (e.target as HTMLElement).closest<HTMLElement>('.grd-stop');
    if (!handle) return;
    const s = state.stops.find((x) => x.id === Number(handle.dataset.id));
    if (!s) return;
    const step = e.shiftKey ? 10 : 1;
    let pos = s.pos;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') pos -= step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') pos += step;
    else if (e.key === 'Home') pos = 0;
    else if (e.key === 'End') pos = 100;
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (state.stops.length > 2) removeStop(s.id);
      else status.textContent = 'A gradient needs at least two colour stops.';
      return;
    } else return;
    e.preventDefault();
    s.pos = clamp(Math.round(pos * 10) / 10, 0, 100);
    selected = s.id;
    render();
  });
  track.addEventListener('click', (e) => {
    const handle = (e.target as HTMLElement).closest<HTMLElement>('.grd-stop');
    if (!handle || e.detail !== 0) return; // keyboard "click" (Enter/Space) selects
    selected = Number(handle.dataset.id);
    render();
  });

  // ---------------------------------------------------------- stop editor
  hexInput.addEventListener('input', () => {
    const c = parseColour(hexInput.value);
    if (!c) {
      hexInput.setAttribute('aria-invalid', 'true');
      stopError.textContent = hexInput.value.trim()
        ? 'Not a colour the browser recognises. Try #ff8800, rgb(255 136 0) or a name such as coral.'
        : 'Enter a colour for this stop.';
      return;
    }
    hexInput.removeAttribute('aria-invalid');
    stopError.textContent = '';
    Object.assign(current(), { r: c.r, g: c.g, b: c.b, a: +c.a.toFixed(2) });
    render({ skip: hexInput });
  });
  hexInput.addEventListener('blur', () => {
    if (!hexInput.getAttribute('aria-invalid')) renderEditor();
  });
  picker.addEventListener('input', () => {
    const c = hexToStop(picker.value, 0);
    Object.assign(current(), { r: c.r, g: c.g, b: c.b });
    render({ skip: picker });
  });
  posInput.addEventListener('input', () => {
    const v = parseFloat(posInput.value);
    if (!Number.isFinite(v)) return;
    current().pos = clamp(Math.round(v * 10) / 10, 0, 100);
    render({ skip: posInput });
  });
  posInput.addEventListener('blur', () => renderEditor());
  alphaRange.addEventListener('input', () => {
    current().a = Number(alphaRange.value) / 100;
    render({ skip: alphaRange });
  });

  addBtn.addEventListener('click', addInLargestGap);
  removeBtn.addEventListener('click', () => removeStop(selected));
  reverseBtn.addEventListener('click', () => {
    for (const s of state.stops) s.pos = Math.round((100 - s.pos) * 10) / 10;
    render();
  });
  spreadBtn.addEventListener('click', () => {
    const s = sortedStops(state.stops);
    s.forEach((stop, i) => {
      stop.pos = Math.round((i / (s.length - 1)) * 1000) / 10;
    });
    render();
  });

  // ------------------------------------------------------- shape controls
  for (const b of typeBtns) {
    b.addEventListener('click', () => {
      state.type = b.dataset.grdType as GradType;
      render({ controls: true });
    });
  }
  const setAngle = (v: number) => {
    if (!Number.isFinite(v)) return;
    state.angle = ((Math.round(v * 10) / 10) % 360 + 360) % 360;
  };
  angleRange.addEventListener('input', () => {
    setAngle(Number(angleRange.value));
    angleNum.value = num(state.angle);
    render();
  });
  angleNum.addEventListener('input', () => {
    setAngle(parseFloat(angleNum.value));
    angleRange.value = String(Math.round(state.angle));
    render();
  });
  angleNum.addEventListener('blur', () => {
    angleNum.value = num(state.angle);
  });
  shapeSel.addEventListener('change', () => {
    state.shape = shapeSel.value as Gradient['shape'];
    render();
  });
  sizeSel.addEventListener('change', () => {
    state.size = sizeSel.value as Gradient['size'];
    render();
  });
  xRange.addEventListener('input', () => {
    state.x = Number(xRange.value);
    xVal.textContent = `${state.x}%`;
    render();
  });
  yRange.addEventListener('input', () => {
    state.y = Number(yRange.value);
    yVal.textContent = `${state.y}%`;
    render();
  });
  repeatBox.addEventListener('change', () => {
    state.repeating = repeatBox.checked;
    render();
  });
  spaceSel.addEventListener('change', () => {
    state.space = spaceSel.value as Space;
    render();
  });
  fallbackBox.addEventListener('change', () => render());

  // ----------------------------------------------------- presets, random
  function load(g: Gradient): void {
    state = g;
    state.stops.forEach((s) => {
      s.id = nextId++;
    });
    selected = sortedStops(state.stops)[0]!.id;
    render({ controls: true });
  }

  for (const b of presetBtns) {
    b.addEventListener('click', () => load(presetGradient(Number(b.dataset.grdPreset))));
  }

  randomBtn.addEventListener('click', () => {
    const n = 2 + randomInt(2);
    const h0 = randomInt(360);
    const step = (25 + randomInt(70)) * (randomInt(2) ? 1 : -1);
    const stops: Stop[] = [];
    for (let i = 0; i < n; i++) {
      const L = 0.5 + randomInt(36) / 100;
      const C = 0.08 + randomInt(10) / 100;
      const c = oklchToRgb(L, C, (((h0 + step * i) % 360) + 360) % 360);
      stops.push({ id: 0, ...c, a: 1, pos: Math.round((i / (n - 1)) * 100) });
    }
    load({ ...state, angle: randomInt(24) * 15, repeating: false, stops });
  });

  render({ controls: true });
}
