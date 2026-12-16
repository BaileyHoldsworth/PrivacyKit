import { $, wireDropzone } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { showToast } from '../../lib/toast';

const root = document.querySelector<HTMLElement>('[data-tool="image-cropper"]');

if (root) {
  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------

  const MAX_BYTES = 50 * 1024 * 1024;
  /** Mainstream browsers refuse canvases wider or taller than this. */
  const MAX_SIDE = 16384;
  /** Longest side of the cached preview bitmap the stage is drawn from. */
  const PREVIEW_SIDE = 2400;
  /** Upper bound on display magnification for tiny images. */
  const MAX_ZOOM = 8;
  const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/bmp,image/avif,image/svg+xml';
  const EXT_BY_MIME: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const PRESETS: Record<string, [number, number]> = {
    '1:1': [1, 1],
    '4:3': [4, 3],
    '3:2': [3, 2],
    '16:9': [16, 9],
    '9:16': [9, 16],
    '4:5': [4, 5],
  };

  // ---------------------------------------------------------------------------
  // Elements
  // ---------------------------------------------------------------------------

  const dropzone = $('#crop-dropzone', root)!;
  const fileBar = $('#crop-file-bar', root)!;
  const fileName = $('#crop-file-name', root)!;
  const replaceBtn = $<HTMLButtonElement>('#crop-replace', root)!;
  const loadError = $('#crop-load-error', root)!;
  const aspectSel = $<HTMLSelectElement>('#crop-aspect', root)!;
  const customRow = $('#crop-custom', root)!;
  const ratioW = $<HTMLInputElement>('#crop-ratio-w', root)!;
  const ratioH = $<HTMLInputElement>('#crop-ratio-h', root)!;
  const rotLeft = $<HTMLButtonElement>('#crop-rot-left', root)!;
  const rotRight = $<HTMLButtonElement>('#crop-rot-right', root)!;
  const flipHBtn = $<HTMLButtonElement>('#crop-flip-h', root)!;
  const flipVBtn = $<HTMLButtonElement>('#crop-flip-v', root)!;
  const resetBtn = $<HTMLButtonElement>('#crop-reset', root)!;
  const stage = $('#crop-stage', root)!;
  const empty = $('#crop-empty', root)!;
  const canvas = $<HTMLCanvasElement>('#crop-canvas', root)!;
  const box = $('#crop-box', root)!;
  const inX = $<HTMLInputElement>('#crop-x', root)!;
  const inY = $<HTMLInputElement>('#crop-y', root)!;
  const inW = $<HTMLInputElement>('#crop-w', root)!;
  const inH = $<HTMLInputElement>('#crop-h', root)!;
  const inputNote = $('#crop-input-note', root)!;
  const outSize = $('#crop-out-size', root)!;
  const outRatio = $('#crop-out-ratio', root)!;
  const srcSize = $('#crop-src-size', root)!;
  const live = $('#crop-live', root)!;
  const formatSel = $<HTMLSelectElement>('#crop-format', root)!;
  const quality = $<HTMLInputElement>('#crop-quality', root)!;
  const qualityValue = $('#crop-quality-value', root)!;
  const downloadBtn = $<HTMLButtonElement>('#crop-download', root)!;
  const copyBtn = $<HTMLButtonElement>('#crop-copy', root)!;
  const status = $('#crop-status', root)!;
  const errorEl = $('#crop-error', root)!;

  const INPUT_NOTE = inputNote.textContent?.trim() ?? '';

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
  }
  /** Canvas-style affine matrix: x' = a·x + c·y + e, y' = b·x + d·y + f. */
  interface Mat {
    a: number;
    b: number;
    c: number;
    d: number;
    e: number;
    f: number;
  }

  const IDENTITY: Mat = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

  let source: ImageBitmap | HTMLImageElement | null = null;
  let preview: ImageBitmap | HTMLImageElement | null = null;
  let releaseSource: () => void = () => {};
  let srcW = 0;
  let srcH = 0;
  /** Maps source pixels to the rotated/flipped "working" image. */
  let mat: Mat = { ...IDENTITY };
  let workW = 0;
  let workH = 0;
  let rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  /** Locked aspect as [w, h], or null for free cropping. */
  let aspect: [number, number] | null = null;
  let baseName = 'image';
  let sx = 1;
  let sy = 1;
  let lastStageWidth = 0;
  let busy = false;

  const canCopyImage =
    typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';

  // ---------------------------------------------------------------------------
  // Geometry helpers
  // ---------------------------------------------------------------------------

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const ratio = () => (aspect ? aspect[0] / aspect[1] : null);

  /** Round to whole pixels and keep the rect inside the working image. */
  function normalise(r: Rect): Rect {
    const q = ratio();
    let w = clamp(Math.round(r.w), 1, workW);
    let h = clamp(Math.round(r.h), 1, workH);
    if (q) {
      h = Math.round(w / q);
      if (h > workH) {
        h = workH;
        w = Math.round(h * q);
      }
      w = clamp(w, 1, workW);
      h = clamp(h, 1, workH);
    }
    const x = clamp(Math.round(r.x), 0, workW - w);
    const y = clamp(Math.round(r.y), 0, workH - h);
    return { x, y, w, h };
  }

  /** The largest rect with the locked ratio that fits, centred near (cx, cy). */
  function fitRatio(cx: number, cy: number): Rect {
    const q = ratio();
    if (!q) return { x: 0, y: 0, w: workW, h: workH };
    let w = workW;
    let h = w / q;
    if (h > workH) {
      h = workH;
      w = h * q;
    }
    return normalise({ x: cx - w / 2, y: cy - h / 2, w, h });
  }

  /**
   * Size a rect from a fixed anchor corner (ax, ay) towards a free point
   * (px, py), honouring the locked ratio and the image edges. `ref` is the
   * width before the gesture, used to decide which axis the user is driving.
   */
  function fromAnchor(ax: number, ay: number, px: number, py: number, refW: number): Rect {
    const right = px >= ax;
    const down = py >= ay;
    const availW = right ? workW - ax : ax;
    const availH = down ? workH - ay : ay;
    let w = Math.min(Math.abs(px - ax), availW);
    let h = Math.min(Math.abs(py - ay), availH);
    const q = ratio();
    if (q) {
      // Follow whichever axis moved further from where the gesture started.
      const byW = Math.abs(w - refW) >= Math.abs(h * q - refW);
      if (byW) h = w / q;
      else w = h * q;
      if (w > availW) {
        w = availW;
        h = w / q;
      }
      if (h > availH) {
        h = availH;
        w = h * q;
      }
    }
    w = Math.max(1, w);
    h = Math.max(1, h);
    return { x: right ? ax : ax - w, y: down ? ay : ay - h, w, h };
  }

  /** Resize `start` by dragging the handle `dir` by (dx, dy) image pixels. */
  function resizeRect(start: Rect, dir: string, dx: number, dy: number): Rect {
    const L = start.x;
    const T = start.y;
    const R = start.x + start.w;
    const B = start.y + start.h;
    const q = ratio();

    if (dir.length === 2) {
      const ax = dir.includes('w') ? R : L;
      const ay = dir.includes('n') ? B : T;
      const px = (dir.includes('w') ? L : R) + dx;
      const py = (dir.includes('n') ? T : B) + dy;
      return normalise(fromAnchor(ax, ay, px, py, start.w));
    }

    if (dir === 'e' || dir === 'w') {
      let left = L;
      let right = R;
      if (dir === 'e') right = clamp(R + dx, L + 1, workW);
      else left = clamp(L + dx, 0, R - 1);
      let w = right - left;
      let h = start.h;
      let y = T;
      if (q) {
        h = w / q;
        if (h > workH) {
          h = workH;
          w = h * q;
        }
        y = clamp(T + start.h / 2 - h / 2, 0, workH - h);
      }
      const x = dir === 'e' ? left : right - w;
      return normalise({ x, y, w, h });
    }

    let top = T;
    let bottom = B;
    if (dir === 's') bottom = clamp(B + dy, T + 1, workH);
    else top = clamp(T + dy, 0, B - 1);
    let h = bottom - top;
    let w = start.w;
    let x = L;
    if (q) {
      w = h * q;
      if (w > workW) {
        w = workW;
        h = w / q;
      }
      x = clamp(L + start.w / 2 - w / 2, 0, workW - w);
    }
    const y = dir === 's' ? top : bottom - h;
    return normalise({ x, y, w, h });
  }

  // Matrix composition for 90° turns and mirrors (all exact integers).
  function rotCW(m: Mat, h: number): Mat {
    return { a: -m.b, b: m.a, c: -m.d, d: m.c, e: h - m.f, f: m.e };
  }
  function rotCCW(m: Mat, w: number): Mat {
    return { a: m.b, b: -m.a, c: m.d, d: -m.c, e: m.f, f: w - m.e };
  }
  function mirrorX(m: Mat, w: number): Mat {
    return { ...m, a: -m.a, c: -m.c, e: w - m.e };
  }
  function mirrorY(m: Mat, h: number): Mat {
    return { ...m, b: -m.b, d: -m.d, f: h - m.f };
  }

  /** Map a working-space rect back to the source bitmap's pixel grid. */
  function toSource(r: Rect): Rect {
    const inv = (X: number, Y: number) => ({
      x: mat.a * (X - mat.e) + mat.b * (Y - mat.f),
      y: mat.c * (X - mat.e) + mat.d * (Y - mat.f),
    });
    const p = inv(r.x, r.y);
    const q = inv(r.x + r.w, r.y + r.h);
    const x = Math.min(p.x, q.x);
    const y = Math.min(p.y, q.y);
    return { x, y, w: Math.abs(q.x - p.x), h: Math.abs(q.y - p.y) };
  }

  function transformLabel(): string {
    const mirrored = mat.a * mat.d - mat.b * mat.c < 0;
    const a = mirrored ? -mat.a : mat.a;
    const b = mirrored ? -mat.b : mat.b;
    const deg = ((Math.round((Math.atan2(b, a) * 180) / Math.PI) % 360) + 360) % 360;
    const parts: string[] = [];
    if (deg === 90) parts.push('turned 90° right');
    else if (deg === 180) parts.push('turned 180°');
    else if (deg === 270) parts.push('turned 90° left');
    if (mirrored) parts.push('mirrored');
    return parts.join(', ');
  }

  function gcd(a: number, b: number): number {
    while (b) [a, b] = [b, a % b];
    return a;
  }

  function ratioLabel(w: number, h: number): string {
    const g = gcd(w, h);
    if (w / g <= 64 && h / g <= 64) return `${w / g}:${h / g}`;
    return `${(w / h).toFixed(3)}:1`;
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  function drawPreview(): void {
    if (!source || !preview) return;
    const pad = parseFloat(getComputedStyle(stage).paddingLeft) || 0;
    const availW = Math.max(40, stage.clientWidth - pad * 2);
    const availH = Math.max(160, Math.min(window.innerHeight * 0.7, 760));
    const s = Math.min(availW / workW, availH / workH, MAX_ZOOM);
    const cssW = Math.max(1, Math.round(workW * s));
    const cssH = Math.max(1, Math.round(workH * s));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.width = Math.max(1, Math.round(cssW * dpr));
    canvas.height = Math.max(1, Math.round(cssH * dpr));
    sx = cssW / workW;
    sy = cssH / workH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const k = canvas.width / workW;
    const kY = canvas.height / workH;
    // Blocky magnification for small images so single pixels can be targeted.
    ctx.imageSmoothingEnabled = k < 2;
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(mat.a * k, mat.b * kY, mat.c * k, mat.d * kY, mat.e * k, mat.f * kY);
    ctx.drawImage(preview, 0, 0, srcW, srcH);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    lastStageWidth = stage.clientWidth;
    placeBox();
  }

  function placeBox(): void {
    box.style.left = `${canvas.offsetLeft + rect.x * sx}px`;
    box.style.top = `${canvas.offsetTop + rect.y * sy}px`;
    box.style.width = `${Math.max(1, rect.w * sx)}px`;
    box.style.height = `${Math.max(1, rect.h * sy)}px`;
  }

  function syncInputs(except?: HTMLInputElement): void {
    const pairs: [HTMLInputElement, number][] = [
      [inX, rect.x],
      [inY, rect.y],
      [inW, rect.w],
      [inH, rect.h],
    ];
    for (const [el, v] of pairs) if (el !== except) el.value = String(v);
    inX.max = String(workW - 1);
    inY.max = String(workH - 1);
    inW.max = String(workW);
    inH.max = String(workH);
  }

  function updateStats(): void {
    outSize.textContent = `${rect.w} × ${rect.h} px`;
    outRatio.textContent = ratioLabel(rect.w, rect.h);
    srcSize.textContent = `${workW} × ${workH}`;
    box.setAttribute(
      'aria-label',
      `Crop box, ${rect.w} by ${rect.h} pixels, left ${rect.x}, top ${rect.y}`
    );
  }

  function announce(): void {
    live.textContent = `Crop ${rect.w} × ${rect.h} px starting at X ${rect.x}, Y ${rect.y}.`;
  }

  /** Commit a new rect: move the box, the inputs and the readouts together. */
  function setRect(r: Rect, opts: { except?: HTMLInputElement; speak?: boolean } = {}): void {
    rect = normalise(r);
    placeBox();
    syncInputs(opts.except);
    updateStats();
    if (opts.speak) announce();
  }

  function updateFileBar(): void {
    const t = transformLabel();
    fileName.textContent = `${baseName} · ${srcW} × ${srcH}${t ? ` · ${t}` : ''}`;
  }

  // ---------------------------------------------------------------------------
  // Aspect ratio
  // ---------------------------------------------------------------------------

  function readAspect(): [number, number] | null {
    const v = aspectSel.value;
    if (v === 'free') return null;
    if (v === 'custom') {
      const w = parseFloat(ratioW.value);
      const h = parseFloat(ratioH.value);
      if (!(w > 0) || !(h > 0) || !Number.isFinite(w) || !Number.isFinite(h)) return null;
      return [w, h];
    }
    return PRESETS[v] ?? null;
  }

  function applyAspect(): void {
    customRow.hidden = aspectSel.value !== 'custom';
    aspect = readAspect();
    if (aspectSel.value === 'custom' && !aspect) {
      inputNote.textContent = 'Enter a custom ratio above zero on both sides, for example 5 and 2.';
      return;
    }
    inputNote.textContent = INPUT_NOTE;
    if (!source) return;
    setRect(fitRatio(rect.x + rect.w / 2, rect.y + rect.h / 2), { speak: true });
  }

  /** After a 90° turn the crop turns with the image, so its ratio flips too. */
  function swapAspect(): void {
    if (!aspect || aspect[0] === aspect[1]) return;
    const swapped: [number, number] = [aspect[1], aspect[0]];
    const preset = Object.entries(PRESETS).find(
      ([, [w, h]]) => w === swapped[0] && h === swapped[1]
    );
    if (preset) {
      aspectSel.value = preset[0];
    } else {
      aspectSel.value = 'custom';
      ratioW.value = String(swapped[0]);
      ratioH.value = String(swapped[1]);
    }
    customRow.hidden = aspectSel.value !== 'custom';
    aspect = swapped;
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  interface Decoded {
    image: ImageBitmap | HTMLImageElement;
    width: number;
    height: number;
    release: () => void;
  }

  async function decode(file: File): Promise<Decoded> {
    try {
      // 'from-image' applies the EXIF orientation flag, so a portrait phone
      // photo is cropped the way it looks rather than lying on its side.
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { image: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
    } catch {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        await img.decode();
        return {
          image: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          release: () => URL.revokeObjectURL(url),
        };
      } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
      }
    }
  }

  async function makePreview(img: ImageBitmap | HTMLImageElement, w: number, h: number) {
    const long = Math.max(w, h);
    if (long <= PREVIEW_SIDE) return img;
    const k = PREVIEW_SIDE / long;
    try {
      return await createImageBitmap(img, {
        resizeWidth: Math.max(1, Math.round(w * k)),
        resizeHeight: Math.max(1, Math.round(h * k)),
        resizeQuality: 'high',
      });
    } catch {
      return img;
    }
  }

  function setEnabled(on: boolean): void {
    for (const el of [rotLeft, rotRight, flipHBtn, flipVBtn, resetBtn, downloadBtn, inX, inY, inW, inH]) {
      el.disabled = !on;
    }
    copyBtn.disabled = !on || !canCopyImage;
    quality.disabled = !on || formatSel.value === 'image/png';
  }

  async function loadFile(file: File): Promise<void> {
    loadError.textContent = '';
    errorEl.textContent = '';
    if (file.type && !file.type.startsWith('image/')) {
      loadError.textContent = `That file is ${file.type}, not an image. Choose a JPEG, PNG, WebP, GIF, BMP or AVIF file.`;
      return;
    }
    if (file.size === 0) {
      loadError.textContent = 'That file is empty (0 bytes), so there is nothing to crop.';
      return;
    }
    if (file.size > MAX_BYTES) {
      loadError.textContent = `${formatBytes(file.size)} is over the ${formatBytes(MAX_BYTES)} limit for one image.`;
      return;
    }

    status.textContent = `Opening ${file.name || 'image'}…`;
    let decoded: Decoded;
    try {
      decoded = await decode(file);
    } catch {
      status.textContent = source ? 'Kept the previous image.' : 'Open an image to start cropping.';
      loadError.textContent =
        'This file could not be read as an image. It may be damaged, or in a format this browser cannot open (HEIC, for example, only opens in Safari).';
      return;
    }
    if (!decoded.width || !decoded.height) {
      decoded.release();
      status.textContent = source ? 'Kept the previous image.' : 'Open an image to start cropping.';
      loadError.textContent = 'This image has no pixel size (common with SVG files that lack width and height), so it cannot be cropped.';
      return;
    }
    if (decoded.width > MAX_SIDE || decoded.height > MAX_SIDE) {
      decoded.release();
      status.textContent = source ? 'Kept the previous image.' : 'Open an image to start cropping.';
      loadError.textContent = `${decoded.width} × ${decoded.height} is beyond the ${MAX_SIDE} px per side that browsers allow on a canvas. Shrink it with the image resizer first.`;
      return;
    }

    if (preview && preview !== source && 'close' in preview) preview.close();
    releaseSource();
    source = decoded.image;
    releaseSource = decoded.release;
    srcW = decoded.width;
    srcH = decoded.height;
    preview = await makePreview(source, srcW, srcH);
    mat = { ...IDENTITY };
    workW = srcW;
    workH = srcH;
    baseName = (file.name || 'pasted-image').replace(/\.[^.]+$/, '') || 'image';

    dropzone.hidden = true;
    fileBar.hidden = false;
    empty.hidden = true;
    canvas.hidden = false;
    box.hidden = false;
    stage.classList.add('is-loaded');
    updateFileBar();
    setEnabled(true);

    aspect = readAspect();
    rect = { x: 0, y: 0, w: workW, h: workH };
    drawPreview();
    setRect(aspect ? fitRatio(workW / 2, workH / 2) : rect);
    status.textContent = `Opened ${srcW} × ${srcH} image.${canCopyImage ? '' : ' This browser cannot put images on the clipboard, so use Download.'}`;
    announce();
  }

  // ---------------------------------------------------------------------------
  // Rotate, flip, reset
  // ---------------------------------------------------------------------------

  function turn(clockwise: boolean): void {
    if (!source) return;
    const W = workW;
    const H = workH;
    const r = rect;
    mat = clockwise ? rotCW(mat, H) : rotCCW(mat, W);
    rect = clockwise
      ? { x: H - r.y - r.h, y: r.x, w: r.h, h: r.w }
      : { x: r.y, y: W - r.x - r.w, w: r.h, h: r.w };
    workW = H;
    workH = W;
    swapAspect();
    drawPreview();
    setRect(rect, { speak: true });
    updateFileBar();
  }

  function mirror(horizontal: boolean): void {
    if (!source) return;
    const r = rect;
    if (horizontal) {
      mat = mirrorX(mat, workW);
      rect = { ...r, x: workW - r.x - r.w };
    } else {
      mat = mirrorY(mat, workH);
      rect = { ...r, y: workH - r.y - r.h };
    }
    drawPreview();
    setRect(rect, { speak: true });
    updateFileBar();
  }

  // ---------------------------------------------------------------------------
  // Pointer: move, resize, draw
  // ---------------------------------------------------------------------------

  interface Drag {
    mode: 'move' | 'resize' | 'draw';
    dir: string;
    id: number;
    x0: number;
    y0: number;
    start: Rect;
    ax: number;
    ay: number;
    moved: boolean;
  }
  let drag: Drag | null = null;

  /** Client coordinates to working-image pixels (clamped to the image). */
  function toImage(clientX: number, clientY: number): { x: number; y: number } {
    const b = canvas.getBoundingClientRect();
    return {
      x: clamp((clientX - b.left) / sx, 0, workW),
      y: clamp((clientY - b.top) / sy, 0, workH),
    };
  }

  stage.addEventListener('pointerdown', (e) => {
    if (!source || e.button !== 0) return;
    const target = e.target as HTMLElement;
    const handle = target.closest<HTMLElement>('.crop-handle');
    let mode: Drag['mode'];
    if (handle) mode = 'resize';
    else if (target.closest('#crop-box')) mode = 'move';
    else mode = 'draw';
    const p = toImage(e.clientX, e.clientY);
    drag = {
      mode,
      dir: handle?.dataset.dir ?? '',
      id: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      start: { ...rect },
      ax: p.x,
      ay: p.y,
      moved: false,
    };
    stage.setPointerCapture(e.pointerId);
    (handle ?? box).focus({ preventScroll: true });
    e.preventDefault();
  });

  stage.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dxCss = e.clientX - drag.x0;
    const dyCss = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dxCss, dyCss) < 3) return;
    drag.moved = true;
    const dx = dxCss / sx;
    const dy = dyCss / sy;
    if (drag.mode === 'move') {
      setRect({ ...drag.start, x: drag.start.x + dx, y: drag.start.y + dy });
    } else if (drag.mode === 'resize') {
      setRect(resizeRect(drag.start, drag.dir, dx, dy));
    } else {
      const p = toImage(e.clientX, e.clientY);
      setRect(fromAnchor(drag.ax, drag.ay, p.x, p.y, 0));
    }
  });

  const endDrag = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved;
    drag = null;
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
    if (moved) announce();
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  // ---------------------------------------------------------------------------
  // Keyboard
  // ---------------------------------------------------------------------------

  const ARROWS: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };

  box.addEventListener('keydown', (e) => {
    const vec = ARROWS[e.key];
    if (!vec || !source || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    const dx = vec[0] * step;
    const dy = vec[1] * step;
    const handle = (e.target as HTMLElement).closest<HTMLElement>('.crop-handle');
    if (handle) {
      const dir = handle.dataset.dir ?? '';
      // An edge handle only responds along its own axis.
      const hx = dir.includes('e') || dir.includes('w') ? dx : 0;
      const hy = dir.includes('n') || dir.includes('s') ? dy : 0;
      if (!hx && !hy) return;
      setRect(resizeRect(rect, dir, hx, hy), { speak: true });
    } else {
      setRect({ ...rect, x: rect.x + dx, y: rect.y + dy }, { speak: true });
    }
  });

  // ---------------------------------------------------------------------------
  // Numeric inputs
  // ---------------------------------------------------------------------------

  /**
   * The crop as it was when the field gained focus. Each keystroke is applied
   * to this, so typing 380 and then backspacing to 38 is not lossy.
   */
  let editBase: Rect | null = null;

  /** Apply a typed value. The field being typed in wins; the others give way. */
  function fromInput(el: HTMLInputElement): Rect | null {
    const v = Number(el.value);
    if (el.value.trim() === '' || !Number.isFinite(v)) return null;
    const n = Math.round(v);
    const r = { ...(editBase ?? rect) };
    const q = ratio();
    if (el === inX) {
      r.x = clamp(n, 0, workW - 1);
      if (r.x + r.w > workW) {
        r.w = workW - r.x;
        if (q) r.h = r.w / q;
      }
    } else if (el === inY) {
      r.y = clamp(n, 0, workH - 1);
      if (r.y + r.h > workH) {
        r.h = workH - r.y;
        if (q) r.w = r.h * q;
      }
    } else {
      if (el === inW) {
        r.w = Math.max(1, n);
        if (q) r.h = r.w / q;
      } else {
        r.h = Math.max(1, n);
        if (q) r.w = r.h * q;
      }
      // Keep the typed size by sliding the box back inside the image.
      if (r.x + r.w > workW) r.x = workW - r.w;
      if (r.y + r.h > workH) r.y = workH - r.h;
    }
    return r;
  }

  for (const el of [inX, inY, inW, inH]) {
    el.addEventListener('focus', () => {
      editBase = { ...rect };
    });
    el.addEventListener('blur', () => {
      editBase = null;
    });
    el.addEventListener('input', () => {
      if (!source) return;
      const r = fromInput(el);
      if (!r) return;
      setRect(r, { except: el });
    });
    el.addEventListener('change', () => {
      if (!source) return;
      const typed = Number(el.value);
      const r = fromInput(el);
      if (r) setRect(r, { speak: true });
      else syncInputs();
      editBase = document.activeElement === el ? { ...rect } : null;
      const now = Number(el.value);
      if (r && Number.isFinite(typed) && Math.round(typed) !== now) {
        inputNote.textContent = `${el.labels?.[0]?.textContent ?? 'That value'} was adjusted to ${now} to keep the crop inside the ${workW} × ${workH} image${
          aspect ? ' and on the locked ratio' : ''
        }.`;
      } else {
        inputNote.textContent = INPUT_NOTE;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Output
  // ---------------------------------------------------------------------------

  function renderCrop(mime: string): HTMLCanvasElement | null {
    if (!source) return null;
    const out = document.createElement('canvas');
    out.width = rect.w;
    out.height = rect.h;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, out.width, out.height);
    }
    // Quarter turns, mirrors and whole-pixel offsets map source pixels onto
    // output pixels one to one, so smoothing is off: no resampling happens.
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(mat.a, mat.b, mat.c, mat.d, mat.e - rect.x, mat.f - rect.y);
    const s = toSource(rect);
    ctx.drawImage(source, s.x, s.y, s.w, s.h, s.x, s.y, s.w, s.h);
    return out;
  }

  function encode(mime: string): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const out = renderCrop(mime);
      if (!out) {
        reject(new Error('The browser could not create a canvas for this crop.'));
        return;
      }
      const q = mime === 'image/png' ? undefined : parseFloat(quality.value);
      out.toBlob(
        (blob) => {
          out.width = 0;
          out.height = 0;
          if (blob && blob.size > 0) resolve(blob);
          else reject(new Error('The browser could not encode a crop this large. Try a smaller area.'));
        },
        mime,
        q
      );
    });
  }

  downloadBtn.addEventListener('click', async () => {
    if (!source || busy) return;
    busy = true;
    downloadBtn.disabled = true;
    errorEl.textContent = '';
    const mime = formatSel.value;
    status.textContent = 'Encoding…';
    try {
      const blob = await encode(mime);
      const actual = EXT_BY_MIME[blob.type] ? blob.type : 'image/png';
      const name = `${baseName}-cropped-${rect.w}x${rect.h}.${EXT_BY_MIME[actual]}`;
      downloadBlob(blob, name);
      const fallback =
        actual !== mime
          ? ` This browser cannot encode ${mime === 'image/webp' ? 'WebP' : 'that format'}, so it was saved as PNG.`
          : '';
      status.textContent = `Saved ${name} (${formatBytes(blob.size)}).${fallback}`;
    } catch (err) {
      status.textContent = '';
      errorEl.textContent = err instanceof Error ? err.message : 'Encoding failed.';
    } finally {
      busy = false;
      downloadBtn.disabled = !source;
    }
  });

  copyBtn.addEventListener('click', async () => {
    if (!source || !canCopyImage) return;
    errorEl.textContent = '';
    try {
      // The promise form keeps Safari's user-gesture requirement satisfied
      // while the PNG is still being encoded.
      const item = new ClipboardItem({ 'image/png': encode('image/png') });
      await navigator.clipboard.write([item]);
      status.textContent = `Copied the ${rect.w} × ${rect.h} crop as a PNG. Clipboards only carry PNG images, whatever format is chosen above.`;
      showToast('Cropped image copied');
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      errorEl.textContent = `The browser refused to copy the image${msg ? ` (${msg})` : ''}. Use Download instead.`;
    }
  });

  // ---------------------------------------------------------------------------
  // Wiring
  // ---------------------------------------------------------------------------

  wireDropzone(dropzone, (files) => void loadFile(files[0]!), ACCEPT);

  replaceBtn.addEventListener('click', () => {
    const input = dropzone.querySelector<HTMLInputElement>('input[type="file"]');
    input?.click();
  });

  document.addEventListener('paste', (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void loadFile(file);
        }
        return;
      }
    }
  });

  aspectSel.addEventListener('change', applyAspect);
  ratioW.addEventListener('change', applyAspect);
  ratioH.addEventListener('change', applyAspect);
  rotLeft.addEventListener('click', () => turn(false));
  rotRight.addEventListener('click', () => turn(true));
  flipHBtn.addEventListener('click', () => mirror(true));
  flipVBtn.addEventListener('click', () => mirror(false));
  resetBtn.addEventListener('click', () => {
    if (!source) return;
    setRect(aspect ? fitRatio(workW / 2, workH / 2) : { x: 0, y: 0, w: workW, h: workH }, { speak: true });
  });

  formatSel.addEventListener('change', () => {
    quality.disabled = !source || formatSel.value === 'image/png';
  });
  quality.addEventListener('input', () => {
    qualityValue.textContent = parseFloat(quality.value).toFixed(2);
  });

  new ResizeObserver(() => {
    const w = stage.clientWidth;
    if (!source || w === lastStageWidth) return;
    lastStageWidth = w;
    drawPreview();
  }).observe(stage);

  customRow.hidden = aspectSel.value !== 'custom';
  setEnabled(false);
}
