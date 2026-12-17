import { $ } from '../../lib/dom';
import { randomInt, shuffle } from '../../lib/random';

/*
 * Spin-the-wheel picker. The winner is drawn FIRST with randomInt (weighted
 * by "x3" suffixes), then the spin is built to stop inside the winner's
 * slice. The animation never decides anything. Pure helpers are exported.
 */

export const MIN_ENTRIES = 2;
export const MAX_ENTRIES = 200;
export const MAX_WEIGHT = 100;
const STORE_KEY = 'privacykit:wheel-spinner';

export interface Entry {
  label: string;
  weight: number;
  line: number; // index of the source line in the textarea
}

/** Parse one entry per line; "Name x3" (or ×3, *3) gives a weight of 3. */
export function parseEntries(text: string): { entries: Entry[]; error: string } {
  const entries: Entry[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!.trim();
    if (!raw) continue;
    let label = raw;
    let weight = 1;
    const m = raw.match(/^(.*?\S)\s*[x×*]\s*(\d+)$/i);
    if (m) {
      label = m[1]!;
      weight = Number(m[2]);
      if (weight < 1 || weight > MAX_WEIGHT) {
        return { entries, error: `Line ${i + 1}: weights run from x1 to x${MAX_WEIGHT}, so "${raw.slice(0, 40)}" can't be used.` };
      }
    }
    entries.push({ label, weight, line: i });
  }
  if (entries.length < MIN_ENTRIES) return { entries, error: 'Add at least two entries, one per line.' };
  if (entries.length > MAX_ENTRIES) {
    return { entries, error: `The wheel holds up to ${MAX_ENTRIES} entries and this list has ${entries.length}. Remove some, or use weights like "Name x2" for repeats.` };
  }
  return { entries, error: '' };
}

/** Pick an entry index with probability weight / total weight. */
export function pickWeighted(entries: readonly Entry[], rand: (n: number) => number = randomInt): number {
  const total = entries.reduce((a, e) => a + e.weight, 0);
  let r = rand(total);
  for (let i = 0; i < entries.length; i++) {
    r -= entries[i]!.weight;
    if (r < 0) return i;
  }
  return entries.length - 1;
}

/** Slice boundaries in degrees, clockwise from the top: [start, end) per entry. */
export function slices(entries: readonly Entry[]): [number, number][] {
  const total = entries.reduce((a, e) => a + e.weight, 0);
  let acc = 0;
  return entries.map((e) => {
    const start = (acc / total) * 360;
    acc += e.weight;
    return [start, (acc / total) * 360];
  });
}

/** Which entry sits under the top pointer when the wheel is turned `rotation` degrees clockwise. */
export function entryAt(bounds: readonly [number, number][], rotation: number): number {
  const a = (((-rotation % 360) + 360) % 360) % 360;
  for (let i = 0; i < bounds.length; i++) if (a >= bounds[i]![0] && a < bounds[i]![1]) return i;
  return bounds.length - 1;
}

/** Final rotation that brings a point `alpha` degrees into the slice under the pointer, after `turns` full turns. */
export function targetRotation(current: number, alpha: number, turns: number): number {
  const delta = ((((-alpha - current) % 360) + 360) % 360);
  return current + turns * 360 + delta;
}

// A fixed palette in the site's paper-and-ink tones. Label colour is picked per
// slice for contrast, so every label clears 4.5:1.
export const PALETTE = ['#2f4bd0', '#efe6d2', '#b85c38', '#9db8a6', '#2b2723', '#e3b04b', '#6a7fa3', '#d8c7e0', '#4f7a5a', '#f2d5c4'];
const INK = '#1f1b16';
const PAPER = '#fbf9f4';

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0]! + 0.7152 * ch[1]! + 0.0722 * ch[2]!;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
export function labelColour(fill: string): string {
  return contrast(fill, INK) >= contrast(fill, PAPER) ? INK : PAPER;
}

/** Colour for slice i of n, never matching its neighbours (including last and first). */
export function sliceColour(i: number, n: number): string {
  let idx = i % PALETTE.length;
  if (n > 1 && i === n - 1 && idx === 0) idx = 1;
  return PALETTE[idx]!;
}

// -------------------------------------------------------------------- DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="wheel-spinner"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const canvas = $<HTMLCanvasElement>('#whl-canvas', root);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const wheelBox = $('#whl-wheel', root)!;
  const entriesIn = $<HTMLTextAreaElement>('#whl-entries', root)!;
  const spinBtn = $<HTMLButtonElement>('#whl-spin', root)!;
  const hubBtn = $<HTMLButtonElement>('#whl-hub', root)!;
  const removeBox = $<HTMLInputElement>('#whl-remove', root)!;
  const shuffleBtn = $<HTMLButtonElement>('#whl-shuffle', root)!;
  const error = $('#whl-error', root)!;
  const info = $('#whl-info', root)!;
  const winnerEl = $('#whl-winner', root)!;
  const current = $('#whl-current', root)!;
  const announce = $('#whl-announce', root)!;
  const historyList = $('#whl-history', root)!;
  const historyText = $('#whl-history-text', root)!;
  const copyBtn = $<HTMLButtonElement>('#whl-copy', root)!;
  const clearBtn = $<HTMLButtonElement>('#whl-clear', root)!;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let entries: Entry[] = [];
  let bounds: [number, number][] = [];
  let rotation = 0;
  let spinning = false;
  const winners: string[] = [];

  // ------------------------------------------------------------ Storage
  function load(): void {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as { entries?: unknown; remove?: unknown };
      if (typeof data.entries === 'string' && data.entries.trim()) entriesIn.value = data.entries;
      if (typeof data.remove === 'boolean') removeBox.checked = data.remove;
    } catch {
      /* storage blocked or corrupt: keep the defaults */
    }
  }
  let saveTimer: number | undefined;
  function save(): void {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify({ entries: entriesIn.value, remove: removeBox.checked }));
      } catch {
        /* private mode or quota: remembering is optional */
      }
    }, 300);
  }

  // ------------------------------------------------------------ Drawing
  function draw(): void {
    if (!ctx) return;
    const css = wheelBox.clientWidth;
    if (!css) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const px = Math.round(css * dpr);
    if (canvas!.width !== px) {
      canvas!.width = px;
      canvas!.height = px;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, css, css);
    const r = css / 2;
    const n = entries.length;
    if (!n) return;
    const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
    entries.forEach((e, i) => {
      const [a, b] = bounds[i]!;
      ctx.beginPath();
      ctx.moveTo(r, r);
      ctx.arc(r, r, r, rad(a), rad(b));
      ctx.closePath();
      ctx.fillStyle = sliceColour(i, n);
      ctx.fill();
    });
    // Thin paper rules between slices
    if (n > 1) {
      ctx.strokeStyle = PAPER;
      ctx.lineWidth = n > 60 ? 0.5 : 1.25;
      for (const [a] of bounds) {
        ctx.beginPath();
        ctx.moveTo(r, r);
        ctx.lineTo(r + r * Math.cos(rad(a)), r + r * Math.sin(rad(a)));
        ctx.stroke();
      }
    }
    // Labels, written along the radius and ending near the rim
    const textR = r - Math.max(10, r * 0.06);
    const maxLen = r * 0.62;
    entries.forEach((e, i) => {
      const [a, b] = bounds[i]!;
      const sweep = ((b - a) * Math.PI) / 180;
      const room = sweep * (textR - maxLen * 0.35);
      const size = Math.min(r * 0.085, room * 0.62, 20);
      if (size < 8) return;
      ctx.save();
      ctx.translate(r, r);
      ctx.rotate(rad((a + b) / 2));
      ctx.font = `600 ${size.toFixed(1)}px InterVariable, system-ui, sans-serif`;
      ctx.fillStyle = labelColour(sliceColour(i, n));
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      let text = e.label;
      if (ctx.measureText(text).width > maxLen) {
        while (text.length > 1 && ctx.measureText(`${text}…`).width > maxLen) text = text.slice(0, -1);
        text = `${text.trimEnd()}…`;
      }
      ctx.fillText(text, textR, 0);
      ctx.restore();
    });
  }

  function applyRotation(deg: number): void {
    canvas!.style.transform = `rotate(${deg}deg)`;
  }

  // ------------------------------------------------------------ Entries
  function refresh(): void {
    const parsed = parseEntries(entriesIn.value);
    error.textContent = parsed.error;
    entriesIn.setAttribute('aria-invalid', String(!!parsed.error && parsed.entries.length > 0));
    entries = parsed.error ? [] : parsed.entries;
    bounds = slices(entries);
    const ready = !parsed.error && !spinning;
    spinBtn.disabled = !ready;
    hubBtn.disabled = !ready;
    if (!parsed.error) {
      const total = entries.reduce((a, e) => a + e.weight, 0);
      const weighted = entries.some((e) => e.weight > 1);
      info.textContent = weighted
        ? `${entries.length} entries, ${total} shares in all. An entry marked x3 gets 3 in ${total}.`
        : `${entries.length} entries, each with a 1 in ${entries.length} chance (${((1 / entries.length) * 100).toFixed(entries.length > 100 ? 2 : 1)}%).`;
    } else {
      info.textContent = '';
    }
    wheelBox.classList.toggle('whl-empty', !!parsed.error);
    draw();
  }

  // ------------------------------------------------------------ Spinning
  function finish(index: number): void {
    const e = entries[index]!;
    spinning = false;
    winnerEl.textContent = e.label;
    winnerEl.classList.remove('whl-winner-pending');
    current.textContent = '';
    announce.textContent = `Winner: ${e.label}.`;
    winners.unshift(e.label);
    if (winners.length > 500) winners.length = 500;
    const li = document.createElement('li');
    li.textContent = e.label;
    historyList.prepend(li);
    while (historyList.childElementCount > 100) historyList.lastElementChild!.remove();
    historyText.textContent = winners.join('\n');
    copyBtn.disabled = false;
    clearBtn.disabled = false;
    entriesIn.readOnly = false;
    shuffleBtn.disabled = false;
    if (removeBox.checked) {
      const lines = entriesIn.value.split(/\r?\n/);
      lines.splice(e.line, 1);
      entriesIn.value = lines.join('\n');
      save();
      announce.textContent += ` Removed from the wheel; ${Math.max(0, entries.length - 1)} left.`;
    }
    refresh();
  }

  function spin(): void {
    if (spinning) return;
    refresh();
    if (!entries.length) return;
    const index = pickWeighted(entries);
    const [a, b] = bounds[index]!;
    // Land somewhere inside the slice, away from its edges, so stops look natural.
    const alpha = a + (b - a) * (0.12 + (0.76 * randomInt(1001)) / 1000);
    const from = rotation;
    const to = targetRotation(from, alpha, 6);
    rotation = to % 360;
    spinning = true;
    spinBtn.disabled = true;
    hubBtn.disabled = true;
    entriesIn.readOnly = true;
    shuffleBtn.disabled = true;
    announce.textContent = '';
    if (reduceMotion.matches || typeof canvas!.animate !== 'function') {
      applyRotation(rotation);
      finish(index);
      return;
    }
    winnerEl.classList.add('whl-winner-pending');
    applyRotation(rotation);
    const anim = canvas!.animate([{ transform: `rotate(${from}deg)` }, { transform: `rotate(${to}deg)` }], {
      duration: 5200,
      easing: 'cubic-bezier(0.1, 0.7, 0.12, 1)',
    });
    const tick = () => {
      if (!spinning) return;
      const m = getComputedStyle(canvas!).transform;
      const parts = m.startsWith('matrix(') ? m.slice(7, -1).split(',').map(Number) : null;
      if (parts) {
        const deg = (Math.atan2(parts[1]!, parts[0]!) * 180) / Math.PI;
        current.textContent = entries[entryAt(bounds, deg)]?.label ?? '';
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    anim.finished.then(() => finish(index)).catch(() => finish(index));
  }

  // ------------------------------------------------------------ Wiring
  load();
  entriesIn.addEventListener('input', () => {
    refresh();
    save();
  });
  removeBox.addEventListener('change', save);
  spinBtn.addEventListener('click', spin);
  hubBtn.addEventListener('click', spin);
  shuffleBtn.addEventListener('click', () => {
    const lines = entriesIn.value.split(/\r?\n/).filter((l) => l.trim());
    entriesIn.value = shuffle(lines).join('\n');
    refresh();
    save();
  });
  clearBtn.addEventListener('click', () => {
    winners.length = 0;
    historyList.replaceChildren();
    historyText.textContent = '';
    copyBtn.disabled = true;
    clearBtn.disabled = true;
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const box = wheelBox.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) return;
    e.preventDefault();
    spin();
  });
  if ('ResizeObserver' in window) new ResizeObserver(() => draw()).observe(wheelBox);
  window.addEventListener('resize', draw);
  // Redraw once web fonts are in, so labels use the site face.
  document.fonts?.ready.then(draw).catch(() => {});
  refresh();
  shuffleBtn.disabled = false;
  wheelBox.classList.add('whl-drawn');
}
