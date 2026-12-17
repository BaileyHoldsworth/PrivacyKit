import { $, $$ } from '../../lib/dom';
import { downloadBlob, downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';

const root = document.querySelector<HTMLElement>('[data-tool="signature-maker"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  /** Strokes live in a fixed 1000 × 500 unit frame, whatever the pad's CSS size. */
  const PAD_W = 1000;
  const PAD_H = 500;
  /** Blank margin kept around a trimmed signature, in units. */
  const MARGIN = 12;
  /** Typed signatures are set at this size (units) before trimming. */
  const TYPE_SIZE = 120;
  /** Pen width slider step, in units. */
  const WIDTH_UNIT = 2;
  /** Exponential smoothing of line width between samples (0 = none). */
  const WIDTH_SMOOTH = 0.7;

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const tabDraw = $<HTMLButtonElement>('#sig-tab-draw', root)!;
  const tabType = $<HTMLButtonElement>('#sig-tab-type', root)!;
  const panelDraw = $('#sig-panel-draw', root)!;
  const panelType = $('#sig-panel-type', root)!;
  const pad = $<HTMLCanvasElement>('#sig-pad', root)!;
  const padLine = $('.sig-line', root)!;
  const undoBtn = $<HTMLButtonElement>('#sig-undo', root)!;
  const clearBtn = $<HTMLButtonElement>('#sig-clear', root)!;
  const nameIn = $<HTMLInputElement>('#sig-name', root)!;
  const styleRadios = $$<HTMLInputElement>('input[name="sig-style"]', root);
  const samples = $$('.sig-sample', root);
  const inkRadios = $$<HTMLInputElement>('input[name="sig-ink"]', root);
  const inkCustom = $<HTMLInputElement>('#sig-ink-custom', root)!;
  const inkPick = $<HTMLInputElement>('#sig-ink-pick', root)!;
  const widthField = $('#sig-width-field', root)!;
  const widthIn = $<HTMLInputElement>('#sig-width', root)!;
  const widthValue = $('#sig-width-value', root)!;
  const varyRow = $('#sig-vary-row', root)!;
  const varyIn = $<HTMLInputElement>('#sig-vary', root)!;
  const trimIn = $<HTMLInputElement>('#sig-trim', root)!;
  const scaleSel = $<HTMLSelectElement>('#sig-scale', root)!;
  const copyBtn = $<HTMLButtonElement>('#sig-copy', root)!;
  const svgBtn = $<HTMLButtonElement>('#sig-svg', root)!;
  const pngBtn = $<HTMLButtonElement>('#sig-png', root)!;
  const statSize = $('#sig-stat-size', root)!;
  const statCountLabel = $('#sig-stat-count-label', root)!;
  const statCount = $('#sig-stat-count', root)!;
  const statInput = $('#sig-stat-input', root)!;
  const status = $('#sig-status', root)!;
  const errorEl = $('#sig-error', root)!;

  const canCopyImage = typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  interface Pt {
    x: number;
    y: number;
    /** Line width at this sample, in units. */
    w: number;
  }
  interface Stroke {
    pts: Pt[];
    /** Raw pressure (0-1) per sample when the input reports it, for re-widthing. */
    pressure: number[] | null;
    /** Speed (CSS px per ms) per sample, for re-widthing mouse and touch strokes. */
    speed: number[];
  }
  interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
  }

  let mode: 'draw' | 'type' = 'draw';
  const strokes: Stroke[] = [];
  let active: { stroke: Stroke; pointerId: number; lastT: number; lastX: number; lastY: number } | null = null;
  let frame = 0;
  let inputKind = '';

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const r2 = (n: number) => String(Math.round(n * 100) / 100);

  function ink(): string {
    const picked = inkRadios.find((r) => r.checked)?.value ?? '#111111';
    return picked === 'custom' ? inkPick.value : picked;
  }

  function baseWidth(): number {
    return clamp(Number(widthIn.value) || 3, 1, 10) * WIDTH_UNIT;
  }

  function scale(): number {
    const v = Number(scaleSel.value);
    return v === 1 || v === 4 ? v : 2;
  }

  /** Width factor for one sample: pen pressure when present, else slower = thicker. */
  function factor(pressure: number | null, speed: number): number {
    if (!varyIn.checked) return 1;
    if (pressure !== null) return 0.3 + 1.4 * clamp(pressure, 0, 1);
    return clamp(1.6 / (1 + speed), 0.45, 1.45);
  }

  /** Recompute every sample's width (after a pen width or "vary" change). */
  function rewidth(st: Stroke): void {
    const base = baseWidth();
    let w = base;
    st.pts.forEach((p, i) => {
      const target = base * factor(st.pressure ? st.pressure[i]! : null, st.speed[i] ?? 0);
      w = i === 0 ? base * factor(st.pressure ? st.pressure[0]! : null, 0.4) : WIDTH_SMOOTH * w + (1 - WIDTH_SMOOTH) * target;
      p.w = w;
    });
  }

  // ---------------------------------------------------------------------------
  // Stroke geometry (shared by the pad, the PNG and the SVG)
  // ---------------------------------------------------------------------------

  type Seg =
    | { kind: 'dot'; x: number; y: number; w: number }
    | { kind: 'line'; x0: number; y0: number; x1: number; y1: number; w: number }
    | { kind: 'quad'; x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; w: number };

  /**
   * Turn samples into drawable segments. Each sampled point becomes the
   * control point of a quadratic curve between the midpoints either side of
   * it, which rounds off the corners that pointer sampling leaves.
   */
  function segments(st: Stroke): Seg[] {
    const p = st.pts;
    if (!p.length) return [];
    if (p.length === 1) return [{ kind: 'dot', x: p[0]!.x, y: p[0]!.y, w: p[0]!.w }];
    if (p.length === 2) {
      return [{ kind: 'line', x0: p[0]!.x, y0: p[0]!.y, x1: p[1]!.x, y1: p[1]!.y, w: (p[0]!.w + p[1]!.w) / 2 }];
    }
    const out: Seg[] = [];
    const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    let m = mid(p[0]!, p[1]!);
    out.push({ kind: 'line', x0: p[0]!.x, y0: p[0]!.y, x1: m.x, y1: m.y, w: p[0]!.w });
    for (let i = 1; i < p.length - 1; i++) {
      const next = mid(p[i]!, p[i + 1]!);
      out.push({ kind: 'quad', x0: m.x, y0: m.y, cx: p[i]!.x, cy: p[i]!.y, x1: next.x, y1: next.y, w: p[i]!.w });
      m = next;
    }
    const last = p[p.length - 1]!;
    out.push({ kind: 'line', x0: m.x, y0: m.y, x1: last.x, y1: last.y, w: last.w });
    return out;
  }

  function paint(ctx: CanvasRenderingContext2D, k: number, ox: number, oy: number, colour: string): void {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    const X = (x: number) => (x - ox) * k;
    const Y = (y: number) => (y - oy) * k;
    for (const st of strokes) {
      for (const s of segments(st)) {
        if (s.kind === 'dot') {
          ctx.beginPath();
          ctx.arc(X(s.x), Y(s.y), (s.w / 2) * k, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }
        ctx.lineWidth = s.w * k;
        ctx.beginPath();
        ctx.moveTo(X(s.x0), Y(s.y0));
        if (s.kind === 'line') ctx.lineTo(X(s.x1), Y(s.y1));
        else ctx.quadraticCurveTo(X(s.cx), Y(s.cy), X(s.x1), Y(s.y1));
        ctx.stroke();
      }
    }
  }

  function inkBox(): Box | null {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (const st of strokes) {
      for (const p of st.pts) {
        const r = p.w / 2;
        x0 = Math.min(x0, p.x - r);
        y0 = Math.min(y0, p.y - r);
        x1 = Math.max(x1, p.x + r);
        y1 = Math.max(y1, p.y + r);
      }
    }
    if (!Number.isFinite(x0)) return null;
    return { x: x0 - MARGIN, y: y0 - MARGIN, w: x1 - x0 + MARGIN * 2, h: y1 - y0 + MARGIN * 2 };
  }

  function drawnFrame(): Box | null {
    if (!strokes.length) return null;
    return trimIn.checked ? inkBox() : { x: 0, y: 0, w: PAD_W, h: PAD_H };
  }

  // ---------------------------------------------------------------------------
  // Pad
  // ---------------------------------------------------------------------------

  function redrawPad(): void {
    frame = 0;
    const ctx = pad.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pad.width, pad.height);
    paint(ctx, pad.width / PAD_W, 0, 0, ink());
    padLine.style.visibility = strokes.length ? 'hidden' : '';
  }

  function scheduleRedraw(): void {
    if (!frame) frame = requestAnimationFrame(redrawPad);
  }

  function sizePad(): void {
    const rect = pad.getBoundingClientRect();
    if (!rect.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(rect.width * dpr);
    const h = Math.round((w * PAD_H) / PAD_W);
    if (w === pad.width && h === pad.height) return;
    pad.width = w;
    pad.height = h;
    redrawPad();
  }

  function toUnits(e: PointerEvent): { x: number; y: number } {
    const rect = pad.getBoundingClientRect();
    return {
      x: clamp(((e.clientX - rect.left) / rect.width) * PAD_W, 0, PAD_W),
      y: clamp(((e.clientY - rect.top) / rect.height) * PAD_H, 0, PAD_H),
    };
  }

  /** Pen pressure only: mice report a flat 0.5 and most touchscreens 0 or 1. */
  function readPressure(e: PointerEvent): number | null {
    return e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : null;
  }

  pad.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (active) return; // a second finger is ignored
    e.preventDefault();
    try {
      pad.setPointerCapture(e.pointerId);
    } catch {
      // Capture is a nicety (strokes that leave the pad keep drawing); without it the stroke still records.
    }
    const pt = toUnits(e);
    const pressure = readPressure(e);
    const stroke: Stroke = { pts: [{ ...pt, w: baseWidth() * factor(pressure, 0.4) }], pressure: pressure === null ? null : [pressure], speed: [0.4] };
    strokes.push(stroke);
    active = { stroke, pointerId: e.pointerId, lastT: e.timeStamp, lastX: e.clientX, lastY: e.clientY };
    inputKind = pressure !== null ? 'pen' : e.pointerType || 'mouse';
    scheduleRedraw();
  });

  pad.addEventListener('pointermove', (e) => {
    if (!active || e.pointerId !== active.pointerId) return;
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    const st = active.stroke;
    const base = baseWidth();
    for (const ev of events.length ? events : [e]) {
      const pt = toUnits(ev);
      const last = st.pts[st.pts.length - 1]!;
      // Skip sub-unit jitter; it only adds kinks.
      if (Math.hypot(pt.x - last.x, pt.y - last.y) < 1.2) continue;
      const dt = Math.max(1, ev.timeStamp - active.lastT);
      const speed = Math.hypot(ev.clientX - active.lastX, ev.clientY - active.lastY) / dt;
      active.lastT = ev.timeStamp;
      active.lastX = ev.clientX;
      active.lastY = ev.clientY;
      const pressure = st.pressure ? readPressure(ev) ?? st.pressure[st.pressure.length - 1]! : null;
      const target = base * factor(pressure, speed);
      st.pts.push({ ...pt, w: WIDTH_SMOOTH * last.w + (1 - WIDTH_SMOOTH) * target });
      st.speed.push(speed);
      if (st.pressure && pressure !== null) st.pressure.push(pressure);
    }
    scheduleRedraw();
  });

  function endStroke(e: PointerEvent): void {
    if (!active || e.pointerId !== active.pointerId) return;
    active = null;
    changed();
  }
  pad.addEventListener('pointerup', endStroke);
  pad.addEventListener('pointercancel', endStroke);

  undoBtn.addEventListener('click', () => {
    strokes.pop();
    redrawPad();
    changed();
  });

  clearBtn.addEventListener('click', () => {
    strokes.length = 0;
    inputKind = '';
    redrawPad();
    changed();
  });

  new ResizeObserver(sizePad).observe(pad);

  // ---------------------------------------------------------------------------
  // Typed signature
  // ---------------------------------------------------------------------------

  function chosenStyle(): HTMLInputElement {
    return styleRadios.find((r) => r.checked) ?? styleRadios[0]!;
  }

  function typedFont(px: number): string {
    const r = chosenStyle();
    return `${r.dataset.italic === '1' ? 'italic ' : ''}${px}px ${r.dataset.family}`;
  }

  /** Crop a canvas to its non-transparent pixels plus a margin. */
  function trimToInk(c: HTMLCanvasElement, margin: number): HTMLCanvasElement {
    const ctx = c.getContext('2d');
    if (!ctx) return c;
    const { width: w, height: h } = c;
    const data = ctx.getImageData(0, 0, w, h).data;
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[row + x * 4 + 3]! > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          y1 = y;
        }
      }
    }
    if (x1 < 0) return c;
    x0 = Math.max(0, x0 - margin);
    y0 = Math.max(0, y0 - margin);
    x1 = Math.min(w - 1, x1 + margin);
    y1 = Math.min(h - 1, y1 + margin);
    const out = document.createElement('canvas');
    out.width = x1 - x0 + 1;
    out.height = y1 - y0 + 1;
    out.getContext('2d')?.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
    return out;
  }

  function renderTyped(k: number): HTMLCanvasElement | null {
    const name = nameIn.value.trim();
    if (!name) return null;
    const size = TYPE_SIZE * k;
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.font = typedFont(size);
    const m = ctx.measureText(name);
    // Script faces swash well beyond their advance width, so size the canvas
    // from the real ink box with generous room.
    const left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft || 0));
    const right = Math.ceil(Math.max(m.width, m.actualBoundingBoxRight || 0));
    const ascent = Math.ceil(m.actualBoundingBoxAscent || size);
    const descent = Math.ceil(m.actualBoundingBoxDescent || size * 0.35);
    const room = Math.round(MARGIN * k);
    c.width = Math.min(16000, left + right + room * 2);
    c.height = ascent + descent + room * 2;
    ctx.font = typedFont(size);
    ctx.fillStyle = ink();
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(name, room + left, room + ascent);
    return trimIn.checked ? trimToInk(c, room) : c;
  }

  /** Which family in a stack this device actually has, or null for the generic fallback. */
  function installedFamily(stack: string): string | null {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return null;
    const probe = 'Signature ilWMm 0123';
    const width = (font: string) => {
      ctx.font = font;
      return ctx.measureText(probe).width;
    };
    const baseMono = width('40px monospace');
    const baseSerif = width('40px serif');
    for (const raw of stack.split(',')) {
      const fam = raw.trim().replace(/^['"]|['"]$/g, '');
      if (['cursive', 'serif', 'sans-serif', 'monospace', 'fantasy'].includes(fam)) break;
      if (width(`40px "${fam}", monospace`) !== baseMono || width(`40px "${fam}", serif`) !== baseSerif) return fam;
    }
    return null;
  }

  function labelFonts(): void {
    for (const r of styleRadios) {
      const note = $(`.sig-font-used[data-style="${r.value}"]`, root!);
      if (!note) continue;
      const fam = installedFamily(r.dataset.family ?? '');
      note.textContent = fam ?? (r.value === 'italic' ? 'browser serif italic' : 'browser cursive fallback');
    }
  }

  function updateSamples(): void {
    const text = nameIn.value.trim() || 'Your name';
    for (const s of samples) s.textContent = text;
    // Shrink the samples for long names so each style shows the whole name.
    const len = [...text].length;
    root!.style.setProperty('--sig-sample-size', `${len <= 12 ? 2 : Math.max(1.1, (2 * 12) / len).toFixed(2)}rem`);
  }

  let typeTimer: ReturnType<typeof setTimeout> | undefined;
  nameIn.addEventListener('input', () => {
    updateSamples();
    clearTimeout(typeTimer);
    typeTimer = setTimeout(changed, 150);
  });
  for (const r of styleRadios) r.addEventListener('change', changed);

  // ---------------------------------------------------------------------------
  // Mode, options, stats
  // ---------------------------------------------------------------------------

  function setMode(next: 'draw' | 'type'): void {
    mode = next;
    const draw = next === 'draw';
    tabDraw.setAttribute('aria-pressed', String(draw));
    tabType.setAttribute('aria-pressed', String(!draw));
    tabDraw.classList.toggle('btn-primary', draw);
    tabType.classList.toggle('btn-primary', !draw);
    panelDraw.hidden = !draw;
    panelType.hidden = draw;
    widthField.hidden = !draw;
    varyRow.hidden = !draw;
    if (draw) requestAnimationFrame(sizePad);
    else nameIn.focus();
    changed();
  }

  tabDraw.addEventListener('click', () => setMode('draw'));
  tabType.addEventListener('click', () => setMode('type'));

  function applyInk(): void {
    root!.style.setProperty('--sig-ink', ink());
    redrawPad();
    changed();
  }
  for (const r of inkRadios) r.addEventListener('change', applyInk);
  inkPick.addEventListener('input', () => {
    inkCustom.checked = true;
    applyInk();
  });

  function rewidthAll(): void {
    widthValue.textContent = widthIn.value;
    for (const st of strokes) rewidth(st);
    redrawPad();
    changed();
  }
  widthIn.addEventListener('input', rewidthAll);
  varyIn.addEventListener('change', rewidthAll);
  trimIn.addEventListener('change', changed);
  scaleSel.addEventListener('change', changed);

  const INPUT_LABEL: Record<string, string> = {
    pen: 'Pen pressure',
    mouse: 'Mouse speed',
    touch: 'Finger speed',
  };

  function hasSignature(): boolean {
    return mode === 'draw' ? strokes.length > 0 : nameIn.value.trim().length > 0;
  }

  /** Refresh buttons, stats and the status line after any change. */
  function changed(): void {
    errorEl.textContent = '';
    const ok = hasSignature();
    pngBtn.disabled = !ok;
    svgBtn.disabled = !ok;
    copyBtn.disabled = !ok || !canCopyImage;
    undoBtn.disabled = !strokes.length;
    clearBtn.disabled = !strokes.length;
    pad.setAttribute(
      'aria-label',
      strokes.length
        ? `Signature drawing area, ${strokes.length} stroke${strokes.length === 1 ? '' : 's'} drawn.`
        : 'Signature drawing area, empty. Sign with a mouse, pen or finger.'
    );

    const k = scale();
    if (mode === 'draw') {
      statCountLabel.textContent = 'Strokes';
      statCount.textContent = String(strokes.length);
      statInput.textContent = !varyIn.checked ? 'Fixed width' : INPUT_LABEL[inputKind] ?? '–';
      const box = drawnFrame();
      statSize.textContent = box ? `${Math.ceil(box.w * k)} × ${Math.ceil(box.h * k)}` : '–';
      status.textContent = box
        ? `Ready to save: a transparent ${Math.ceil(box.w * k)} × ${Math.ceil(box.h * k)} px PNG, or a vector SVG.`
        : 'Draw your signature in the box above, or type your name instead.';
    } else {
      const name = nameIn.value.trim();
      statCountLabel.textContent = 'Characters';
      statCount.textContent = String([...name].length);
      statInput.textContent = 'Typed font';
      if (!name) {
        statSize.textContent = '–';
        status.textContent = 'Type your name, then pick the handwriting style you like best.';
      } else {
        const c = renderTyped(k);
        statSize.textContent = c ? `${c.width} × ${c.height}` : '–';
        status.textContent = c
          ? `Ready to save: a transparent ${c.width} × ${c.height} px PNG in ${chosenStyle().closest('label')?.querySelector('.sig-font-used')?.textContent ?? 'the chosen font'}.`
          : '';
        if (c) c.width = 0;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  function exportCanvas(k: number): HTMLCanvasElement | null {
    if (mode === 'type') return renderTyped(k);
    const box = drawnFrame();
    if (!box) return null;
    const c = document.createElement('canvas');
    c.width = Math.ceil(box.w * k);
    c.height = Math.ceil(box.h * k);
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    paint(ctx, k, box.x, box.y, ink());
    return c;
  }

  function toPng(c: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/png'));
  }

  function blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error ?? new Error('read'));
      r.readAsDataURL(blob);
    });
  }

  /** Vector SVG of the drawn strokes: runs of equal width share one path. */
  function drawnSvg(): string | null {
    const box = drawnFrame();
    if (!box) return null;
    const colour = ink();
    const X = (x: number) => r2(x - box.x);
    const Y = (y: number) => r2(y - box.y);
    const parts: string[] = [];
    const dots: string[] = [];
    for (const st of strokes) {
      let d = '';
      let width = -1;
      let endX = NaN;
      let endY = NaN;
      const flush = () => {
        if (d) parts.push(`<path stroke-width="${r2(width)}" d="${d}"/>`);
        d = '';
      };
      for (const s of segments(st)) {
        if (s.kind === 'dot') {
          dots.push(`<circle cx="${X(s.x)}" cy="${Y(s.y)}" r="${r2(s.w / 2)}"/>`);
          continue;
        }
        const w = Math.round(s.w * 4) / 4;
        if (w !== width || s.x0 !== endX || s.y0 !== endY) {
          flush();
          width = w;
          d = `M${X(s.x0)} ${Y(s.y0)}`;
        }
        d += s.kind === 'line' ? `L${X(s.x1)} ${Y(s.y1)}` : `Q${X(s.cx)} ${Y(s.cy)} ${X(s.x1)} ${Y(s.y1)}`;
        endX = s.x1;
        endY = s.y1;
      }
      flush();
    }
    const w = r2(box.w);
    const h = r2(box.h);
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<g fill="none" stroke="${colour}" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g>` +
      (dots.length ? `<g fill="${colour}">${dots.join('')}</g>` : '') +
      `</svg>`
    );
  }

  /** Typed signatures cannot carry the device's font, so the SVG wraps a 4× PNG. */
  async function typedSvg(): Promise<string | null> {
    const k = 4;
    const c = renderTyped(k);
    if (!c) return null;
    const url = await blobToDataUrl(await toPng(c));
    const w = r2(c.width / k);
    const h = r2(c.height / k);
    c.width = 0;
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<image width="${w}" height="${h}" xlink:href="${url}"/></svg>`
    );
  }

  function fileBase(): string {
    if (mode === 'type') {
      const slug = nameIn.value
        .trim()
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .slice(0, 40);
      if (slug) return `signature-${slug}`;
    }
    return 'signature';
  }

  pngBtn.addEventListener('click', async () => {
    errorEl.textContent = '';
    const c = exportCanvas(scale());
    if (!c) return;
    try {
      downloadBlob(await toPng(c), `${fileBase()}.png`);
    } catch {
      errorEl.textContent = 'The browser could not encode the PNG. Try the Standard resolution.';
    } finally {
      c.width = 0;
    }
  });

  svgBtn.addEventListener('click', async () => {
    errorEl.textContent = '';
    try {
      const svg = mode === 'draw' ? drawnSvg() : await typedSvg();
      if (svg) {
        downloadText(svg, `${fileBase()}.svg`, 'image/svg+xml');
        if (mode === 'type') status.textContent = 'Saved an SVG that holds a high-resolution picture of the typed name, so it looks the same on every device.';
      }
    } catch {
      errorEl.textContent = 'The SVG could not be built in this browser. The PNG download still works.';
    }
  });

  copyBtn.addEventListener('click', () => {
    if (!canCopyImage) return;
    const c = exportCanvas(scale());
    if (!c) return;
    navigator.clipboard
      .write([new ClipboardItem({ 'image/png': toPng(c) })])
      .then(() => showToast('Signature copied as a transparent PNG'))
      .catch(() => showToast('This browser blocked copying the image. Use Download PNG instead.', 'error'))
      .finally(() => {
        c.width = 0;
      });
  });

  if (!canCopyImage) copyBtn.title = 'This browser cannot put images on the clipboard';

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------

  root.style.setProperty('--sig-ink', ink());
  labelFonts();
  updateSamples();
  sizePad();
  changed();
}
