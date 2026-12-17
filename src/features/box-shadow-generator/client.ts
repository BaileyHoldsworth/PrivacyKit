import { $, $$ } from '../../lib/dom';

/*
 * Pure shadow model first (exported so Ui.astro renders the default scene at
 * build time with the same code), DOM wiring below.
 */

export interface Layer {
  id: number;
  x: number;
  y: number;
  blur: number;
  spread: number;
  r: number;
  g: number;
  b: number;
  /** 0-100 */
  opacity: number;
  inset: boolean;
}

export interface Scene {
  layers: Layer[];
  stage: string;
  card: string;
  width: number;
  height: number;
  radius: number;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const hex2 = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');

export const toHex = ({ r, g, b }: { r: number; g: number; b: number }) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const n = parseInt(hex.replace('#', ''), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const len = (n: number) => (n === 0 ? '0' : `${+n.toFixed(1)}px`);

export function layerColour(l: Layer): string {
  if (l.opacity >= 100) return toHex(l);
  return `rgba(${l.r}, ${l.g}, ${l.b}, ${+(l.opacity / 100).toFixed(3)})`;
}

/** One layer as CSS, e.g. `inset 0 4px 12px -2px rgba(0, 0, 0, 0.2)`. Spread is left out when 0. */
export function layerValue(l: Layer): string {
  const parts = [len(l.x), len(l.y), len(l.blur)];
  if (l.spread !== 0) parts.push(len(l.spread));
  return `${l.inset ? 'inset ' : ''}${parts.join(' ')} ${layerColour(l)}`;
}

export function shadowValue(layers: Layer[]): string {
  return layers.length ? layers.map(layerValue).join(', ') : 'none';
}

export function cssOutput(scene: Scene, includeCard: boolean): string {
  const lines: string[] = [];
  if (includeCard) {
    lines.push(`background-color: ${scene.card};`);
    lines.push(`border-radius: ${len(scene.radius)};`);
  }
  if (scene.layers.length <= 1) lines.push(`box-shadow: ${shadowValue(scene.layers)};`);
  else lines.push(`box-shadow:\n  ${scene.layers.map(layerValue).join(',\n  ')};`);
  return lines.join('\n');
}

/** Tailwind arbitrary-value class: spaces become underscores inside the brackets. */
export function tailwindClass(layers: Layer[]): string {
  if (!layers.length) return 'shadow-none';
  const v = layers
    .map((l) => layerValue(l).replace(/,\s+/g, ','))
    .join(',')
    .replace(/\s+/g, '_');
  return `shadow-[${v}]`;
}

/** Human summary of a layer for the layer list. */
export function layerSummary(l: Layer): string {
  return `${l.inset ? 'Inset, ' : ''}${len(l.x)} ${len(l.y)}, blur ${len(l.blur)}${l.spread ? `, spread ${len(l.spread)}` : ''}, ${l.opacity}%`;
}

// ------------------------------------------------------------------ Presets

type Def = [x: number, y: number, blur: number, spread: number, hex: string, opacity: number, inset?: boolean];

interface PresetDef {
  name: string;
  stage?: string;
  card?: string;
  layers: Def[];
}

const INK = '#1c1917';

export const PRESET_DEFS: PresetDef[] = [
  { name: 'Subtle', layers: [[0, 1, 2, 0, INK, 6], [0, 1, 3, 0, INK, 10]] },
  { name: 'Elevated', layers: [[0, 10, 15, -3, INK, 12], [0, 4, 6, -4, INK, 10]] },
  {
    name: 'Layered',
    layers: [
      [0, 1, 1, 0, INK, 7],
      [0, 2, 2, 0, INK, 7],
      [0, 4, 4, 0, INK, 7],
      [0, 8, 8, 0, INK, 7],
      [0, 16, 16, 0, INK, 7],
    ],
  },
  {
    name: 'Neumorphic',
    stage: '#e0e5ec',
    card: '#e0e5ec',
    layers: [[9, 9, 16, 0, '#a3b1c6', 60], [-9, -9, 16, 0, '#ffffff', 50]],
  },
  { name: 'Inner', layers: [[0, 2, 4, 0, INK, 14, true], [0, 0, 0, 1, INK, 6, true]] },
  { name: 'Hard offset', stage: '#f4efe4', card: '#fffdf8', layers: [[6, 6, 0, 0, INK, 100]] },
];

export const DEFAULT_STAGE = '#f1efea';
export const DEFAULT_CARD = '#ffffff';

export function presetLayers(i: number, startId = 1): Layer[] {
  const def = PRESET_DEFS[i] ?? PRESET_DEFS[1]!;
  return def.layers.map(([x, y, blur, spread, hex, opacity, inset], k) => ({
    id: startId + k,
    x,
    y,
    blur,
    spread,
    ...hexToRgb(hex),
    opacity,
    inset: !!inset,
  }));
}

export function defaultScene(): Scene {
  return { layers: presetLayers(1), stage: DEFAULT_STAGE, card: DEFAULT_CARD, width: 240, height: 160, radius: 12 };
}

// ------------------------------------------------------------------- DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="box-shadow-generator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const stage = $('#bsh-stage', root)!;
  const card = $('#bsh-card', root)!;
  const layerList = $('#bsh-layers', root)!;
  const editor = $('#bsh-editor', root)!;
  const legend = $('#bsh-editor-legend', root)!;
  const colourInput = $<HTMLInputElement>('#bsh-colour', root)!;
  const colourPicker = $<HTMLInputElement>('#bsh-colour-picker', root)!;
  const colourError = $('#bsh-colour-error', root)!;
  const insetBox = $<HTMLInputElement>('#bsh-inset', root)!;
  const addBtn = $<HTMLButtonElement>('#bsh-add', root)!;
  const dupBtn = $<HTMLButtonElement>('#bsh-dup', root)!;
  const removeBtn = $<HTMLButtonElement>('#bsh-remove', root)!;
  const upBtn = $<HTMLButtonElement>('#bsh-up', root)!;
  const downBtn = $<HTMLButtonElement>('#bsh-down', root)!;
  const stagePicker = $<HTMLInputElement>('#bsh-stage-colour', root)!;
  const cardPicker = $<HTMLInputElement>('#bsh-card-colour', root)!;
  const widthRange = $<HTMLInputElement>('#bsh-width', root)!;
  const heightRange = $<HTMLInputElement>('#bsh-height', root)!;
  const radiusRange = $<HTMLInputElement>('#bsh-radius', root)!;
  const includeCard = $<HTMLInputElement>('#bsh-include-card', root)!;
  const output = $<HTMLTextAreaElement>('#bsh-css', root)!;
  const twOut = $('#bsh-tw', root)!;
  const status = $('#bsh-status', root)!;
  const presetBtns = $$<HTMLButtonElement>('[data-bsh-preset]', root);

  /** The numeric sliders, each paired with a number box. */
  const KEYS = ['x', 'y', 'blur', 'spread', 'opacity'] as const;
  type Key = (typeof KEYS)[number];
  const LIMITS: Record<Key, [number, number]> = {
    x: [-300, 300],
    y: [-300, 300],
    blur: [0, 400],
    spread: [-200, 200],
    opacity: [0, 100],
  };
  const pairs = KEYS.map((key) => ({
    key,
    range: $<HTMLInputElement>(`#bsh-${key}`, root)!,
    num: $<HTMLInputElement>(`#bsh-${key}-num`, root)!,
  }));

  const MAX_LAYERS = 10;
  let scene: Scene = defaultScene();
  let nextId = 100;
  let selected = scene.layers[0]!.id;

  const current = () => scene.layers.find((l) => l.id === selected) ?? scene.layers[0]!;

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
    const cv = document.createElement('canvas');
    cv.width = cv.height = 1;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return { r: d[0]!, g: d[1]!, b: d[2]!, a: d[3]! / 255 };
  }

  // ----------------------------------------------------------------- render
  /** Write the CSS and grow the box so every line shows without scrolling. */
  function writeOutput(): void {
    output.value = cssOutput(scene, includeCard.checked);
    output.rows = Math.max(5, output.value.split('\n').length + 1);
  }

  function renderLayerList(): void {
    layerList.textContent = '';
    scene.layers.forEach((l, i) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bsh-layer';
      btn.dataset.id = String(l.id);
      btn.setAttribute('aria-pressed', String(l.id === selected));
      const sw = document.createElement('span');
      sw.className = 'bsh-layer-swatch';
      sw.style.backgroundColor = toHex(l);
      sw.setAttribute('aria-hidden', 'true');
      const name = document.createElement('strong');
      name.textContent = `Layer ${i + 1}`;
      const sum = document.createElement('span');
      sum.className = 'bsh-layer-sum';
      sum.textContent = layerSummary(l);
      btn.append(sw, name, sum);
      li.appendChild(btn);
      layerList.appendChild(li);
    });
  }

  function renderEditor(skip?: HTMLElement): void {
    const l = current();
    const idx = scene.layers.indexOf(l);
    legend.textContent = `Layer ${idx + 1} of ${scene.layers.length}`;
    for (const p of pairs) {
      const v = l[p.key];
      if (skip !== p.range) p.range.value = String(clamp(v, Number(p.range.min), Number(p.range.max)));
      if (skip !== p.num) p.num.value = String(v);
    }
    if (skip !== colourInput) {
      colourInput.value = toHex(l);
      colourInput.removeAttribute('aria-invalid');
      colourError.textContent = '';
    }
    if (skip !== colourPicker) colourPicker.value = toHex(l);
    insetBox.checked = l.inset;
    removeBtn.disabled = scene.layers.length <= 1;
    addBtn.disabled = dupBtn.disabled = scene.layers.length >= MAX_LAYERS;
    upBtn.disabled = idx === 0;
    downBtn.disabled = idx === scene.layers.length - 1;
  }

  function renderPreview(): void {
    stage.style.backgroundColor = scene.stage;
    card.style.backgroundColor = scene.card;
    card.style.width = `${scene.width}px`;
    card.style.height = `${scene.height}px`;
    card.style.borderRadius = `${scene.radius}px`;
    card.style.boxShadow = shadowValue(scene.layers);
    stagePicker.value = scene.stage;
    cardPicker.value = scene.card;
    widthRange.value = String(scene.width);
    heightRange.value = String(scene.height);
    radiusRange.value = String(scene.radius);
    $('#bsh-width-value', root)!.textContent = `${scene.width}px`;
    $('#bsh-height-value', root)!.textContent = `${scene.height}px`;
    $('#bsh-radius-value', root)!.textContent = `${scene.radius}px`;
  }

  function render(opts: { skip?: HTMLElement; list?: boolean } = {}): void {
    renderPreview();
    if (opts.list !== false) renderLayerList();
    else {
      // Update the selected row in place so typing never rebuilds the list.
      const l = current();
      const btn = layerList.querySelector<HTMLElement>(`.bsh-layer[data-id="${l.id}"]`);
      if (btn) {
        btn.querySelector<HTMLElement>('.bsh-layer-swatch')!.style.backgroundColor = toHex(l);
        btn.querySelector('.bsh-layer-sum')!.textContent = layerSummary(l);
      }
    }
    renderEditor(opts.skip);
    writeOutput();
    twOut.textContent = tailwindClass(scene.layers);
    status.textContent = `${scene.layers.length} shadow layer${scene.layers.length === 1 ? '' : 's'}${scene.layers.some((l) => l.inset) ? ', including inset' : ''}.`;
  }

  // ------------------------------------------------------------ layer edits
  for (const p of pairs) {
    const apply = (raw: string, from: HTMLElement) => {
      const v = parseFloat(raw);
      if (!Number.isFinite(v)) return;
      const [lo, hi] = LIMITS[p.key];
      current()[p.key] = clamp(Math.round(v * 10) / 10, lo, hi);
      render({ skip: from, list: false });
    };
    p.range.addEventListener('input', () => apply(p.range.value, p.range));
    p.num.addEventListener('input', () => apply(p.num.value, p.num));
    p.num.addEventListener('blur', () => renderEditor());
  }
  colourInput.addEventListener('input', () => {
    const c = parseColour(colourInput.value);
    if (!c) {
      colourInput.setAttribute('aria-invalid', 'true');
      colourError.textContent = colourInput.value.trim()
        ? 'Not a colour the browser recognises. Try #1c1917, rgb(28 25 23) or a name such as navy.'
        : 'Enter a shadow colour.';
      return;
    }
    colourInput.removeAttribute('aria-invalid');
    colourError.textContent = '';
    const l = current();
    Object.assign(l, { r: c.r, g: c.g, b: c.b });
    // A colour typed with its own transparency sets the opacity slider.
    if (c.a < 1) l.opacity = Math.round(c.a * 100);
    render({ skip: colourInput, list: false });
  });
  colourInput.addEventListener('blur', () => {
    if (!colourInput.getAttribute('aria-invalid')) renderEditor();
  });
  colourPicker.addEventListener('input', () => {
    Object.assign(current(), hexToRgb(colourPicker.value));
    render({ skip: colourPicker, list: false });
  });
  insetBox.addEventListener('change', () => {
    current().inset = insetBox.checked;
    render({ list: false });
  });

  layerList.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('.bsh-layer');
    if (!btn) return;
    selected = Number(btn.dataset.id);
    render();
    layerList.querySelector<HTMLElement>(`.bsh-layer[data-id="${selected}"]`)?.focus();
  });

  function focusSelected(): void {
    layerList.querySelector<HTMLElement>(`.bsh-layer[data-id="${selected}"]`)?.focus();
  }

  addBtn.addEventListener('click', () => {
    if (scene.layers.length >= MAX_LAYERS) return;
    const l: Layer = { id: nextId++, x: 0, y: 4, blur: 12, spread: 0, ...hexToRgb(INK), opacity: 15, inset: false };
    scene.layers.push(l);
    selected = l.id;
    render();
    focusSelected();
  });
  dupBtn.addEventListener('click', () => {
    if (scene.layers.length >= MAX_LAYERS) return;
    const src = current();
    const copy = { ...src, id: nextId++ };
    scene.layers.splice(scene.layers.indexOf(src) + 1, 0, copy);
    selected = copy.id;
    render();
    focusSelected();
  });
  removeBtn.addEventListener('click', () => {
    if (scene.layers.length <= 1) return;
    const idx = scene.layers.indexOf(current());
    scene.layers.splice(idx, 1);
    selected = scene.layers[Math.min(idx, scene.layers.length - 1)]!.id;
    render();
    focusSelected();
  });
  const move = (dir: -1 | 1, btn: HTMLButtonElement) => {
    const idx = scene.layers.indexOf(current());
    const to = idx + dir;
    if (to < 0 || to >= scene.layers.length) return;
    const [l] = scene.layers.splice(idx, 1);
    scene.layers.splice(to, 0, l!);
    render();
    // Keep focus on the button pressed, or its partner once this end is reached.
    (btn.disabled ? (btn === upBtn ? downBtn : upBtn) : btn).focus();
  };
  upBtn.addEventListener('click', () => move(-1, upBtn));
  downBtn.addEventListener('click', () => move(1, downBtn));

  // ---------------------------------------------------------- card controls
  stagePicker.addEventListener('input', () => {
    scene.stage = stagePicker.value;
    renderPreview();
    writeOutput();
  });
  cardPicker.addEventListener('input', () => {
    scene.card = cardPicker.value;
    renderPreview();
    writeOutput();
  });
  const sizeInput = (el: HTMLInputElement, key: 'width' | 'height' | 'radius') =>
    el.addEventListener('input', () => {
      scene[key] = Number(el.value);
      renderPreview();
      writeOutput();
    });
  sizeInput(widthRange, 'width');
  sizeInput(heightRange, 'height');
  sizeInput(radiusRange, 'radius');
  includeCard.addEventListener('change', () => {
    writeOutput();
  });

  for (const b of presetBtns) {
    b.addEventListener('click', () => {
      const i = Number(b.dataset.bshPreset);
      const def = PRESET_DEFS[i]!;
      scene.layers = presetLayers(i, nextId);
      nextId += scene.layers.length;
      scene.stage = def.stage ?? DEFAULT_STAGE;
      scene.card = def.card ?? DEFAULT_CARD;
      selected = scene.layers[0]!.id;
      render();
      status.textContent = `${def.name} preset loaded: ${status.textContent}`;
    });
  }

  render();
}
