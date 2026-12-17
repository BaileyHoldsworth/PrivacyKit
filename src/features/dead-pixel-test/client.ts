/**
 * Dead pixel test. Fills the screen (Fullscreen API, or a fixed overlay where
 * that is unavailable) with solid colours that the visitor cycles through.
 * An optional stuck-pixel exerciser flashes a small square, but only after an
 * explicit photosensitivity opt-in, and only inside the square the visitor
 * places.
 */

export const COLOURS: { name: string; hex: string }[] = [
  { name: 'Black', hex: '#000000' },
  { name: 'White', hex: '#ffffff' },
  { name: 'Red', hex: '#ff0000' },
  { name: 'Green', hex: '#00ff00' },
  { name: 'Blue', hex: '#0000ff' },
  { name: 'Grey', hex: '#808080' },
];

export const DEFAULT_CUSTOM = '#ffff00';

/** Colours the exerciser steps through, one per frame. */
const FLASH = ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000'];

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="dead-pixel-test"]');

if (root) {
  const q = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const startBtn = q<HTMLButtonElement>('dpx-start');
  const customInput = q<HTMLInputElement>('dpx-custom');
  const customChip = q('dpx-custom-chip');
  const errorEl = q('dpx-error');
  const statusEl = q('dpx-status');
  const screenEl = q('dpx-screen');
  const label = q('dpx-label');
  const square = q('dpx-square');
  const bar = q('dpx-bar');
  const barText = q('dpx-bar-text');
  const flashBtn = q<HTMLButtonElement>('dpx-flash');
  const exitBtn = q<HTMLButtonElement>('dpx-exit');
  const consent = q<HTMLInputElement>('dpx-consent');
  const exStart = q<HTMLButtonElement>('dpx-ex-start');
  const sizeSel = q<HTMLSelectElement>('dpx-size');
  const minutesSel = q<HTMLSelectElement>('dpx-minutes');
  const motionNote = q('dpx-motion-note');
  const swatches = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-dpx-index]'));

  type Mode = 'off' | 'test' | 'exercise';
  let mode: Mode = 'off';
  let index = 0;
  let labelTimer = 0;
  let cursorTimer = 0;
  let usingFullscreen = false;
  let flashing = false;
  let flashFrame = 0;
  let flashHandle = 0;
  let flashEnds = 0;
  let lastBarSecond = -1;
  let sqX = 0;
  let sqY = 0;
  let dragging = false;
  let returnFocus: HTMLElement | null = null;

  const colours = () => [...COLOURS, { name: 'Custom', hex: customInput.value || DEFAULT_CUSTOM }];

  type FsElement = HTMLElement & { webkitRequestFullscreen?: (opts?: FullscreenOptions) => Promise<void> | void };
  type FsDocument = Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
  };
  const doc = document as FsDocument;
  const fsElement = () => doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;

  async function enterFullscreen(): Promise<boolean> {
    const el = screenEl as FsElement;
    try {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen({ navigationUI: 'hide' });
        return true;
      }
      if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
        return !!fsElement();
      }
    } catch {
      /* Refused (iframe without permission, iPhone Safari, user setting). */
    }
    return false;
  }

  async function exitFullscreen(): Promise<void> {
    if (!fsElement()) return;
    try {
      await (doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.());
    } catch {
      /* Already gone. */
    }
  }

  /** In the colour test the hint and the Exit bar show briefly, then get out of the way. */
  function showLabel(text: string, ms = 1600): void {
    label.textContent = text;
    label.classList.remove('dpx-faded');
    if (mode === 'test') bar.hidden = false;
    window.clearTimeout(labelTimer);
    labelTimer = window.setTimeout(() => {
      label.classList.add('dpx-faded');
      if (mode === 'test' && !bar.contains(document.activeElement)) bar.hidden = true;
    }, ms);
  }

  function wakeCursor(): void {
    screenEl.classList.remove('dpx-nocursor');
    window.clearTimeout(cursorTimer);
    cursorTimer = window.setTimeout(() => {
      if (!dragging) screenEl.classList.add('dpx-nocursor');
    }, 1500);
  }

  // ---------- Solid colour test ----------

  function paint(): void {
    const list = colours();
    const c = list[index]!;
    screenEl.style.background = c.hex;
    // Keep the hint readable on light and dark fills.
    screenEl.dataset.light = c.name === 'White' || c.name === 'Green' || isLight(c.hex) ? 'true' : 'false';
    showLabel(`${index + 1} / ${list.length}: ${c.name}`);
  }

  function isLight(hex: string): boolean {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 140;
  }

  function step(delta: number): void {
    const n = colours().length;
    index = (index + delta + n) % n;
    paint();
  }

  async function open(next: Mode, startIndex = 0): Promise<void> {
    errorEl.textContent = '';
    returnFocus = document.activeElement as HTMLElement | null;
    mode = next;
    index = startIndex;
    screenEl.hidden = false;
    screenEl.dataset.mode = next;
    document.documentElement.classList.add('dpx-lock');
    square.hidden = next !== 'exercise';
    bar.hidden = next !== 'exercise';
    flashBtn.hidden = next !== 'exercise';
    screenEl.focus({ preventScroll: true });
    usingFullscreen = await enterFullscreen();
    if (mode !== next) return; // closed while the request was pending
    if (next === 'test') {
      paint();
      setBar(
        usingFullscreen
          ? 'Click, tap or press Space for the next colour. Left arrow goes back, Esc exits.'
          : 'Full screen is not available here, so the colour fills the window. Tap for the next colour.'
      );
      showLabel(label.textContent ?? '', usingFullscreen ? 3200 : 4500);
    } else {
      screenEl.style.background = '#000000';
      screenEl.dataset.light = 'false';
      placeSquare(window.innerWidth / 2, window.innerHeight / 2);
      square.style.background = '#808080';
      setBar('Drag the square onto the stuck pixel, or tap where it is. Arrow keys nudge it.');
      flashBtn.textContent = 'Start flashing';
      label.classList.add('dpx-faded');
    }
    wakeCursor();
    statusEl.textContent = next === 'test' ? 'Colour test running.' : 'Exerciser open. Nothing flashes until you press Start flashing.';
  }

  function close(): void {
    if (mode === 'off') return;
    stopFlashing();
    mode = 'off';
    screenEl.hidden = true;
    document.documentElement.classList.remove('dpx-lock');
    window.clearTimeout(labelTimer);
    window.clearTimeout(cursorTimer);
    statusEl.textContent = 'Test closed. Note where any odd pixel sat, then run it again to see whether it is still there.';
    // Leaving full screen resets focus to the body, so restore it once that settles.
    const restore = () =>
      (returnFocus && document.contains(returnFocus) ? returnFocus : startBtn).focus({ preventScroll: true });
    restore();
    void exitFullscreen().then(() => requestAnimationFrame(restore));
  }

  function setBar(text: string): void {
    barText.textContent = text;
  }

  // ---------- Exerciser ----------

  function squareSize(): number {
    return Number(sizeSel.value) || 60;
  }

  function placeSquare(cx: number, cy: number): void {
    const s = squareSize();
    sqX = Math.max(0, Math.min(window.innerWidth - s, Math.round(cx - s / 2)));
    sqY = Math.max(0, Math.min(window.innerHeight - s, Math.round(cy - s / 2)));
    square.style.width = `${s}px`;
    square.style.height = `${s}px`;
    square.style.transform = `translate(${sqX}px, ${sqY}px)`;
  }

  function flashLoop(t: number): void {
    if (!flashing) return;
    if (t >= flashEnds) {
      stopFlashing();
      setBar('Finished. Close the exerciser and run the colour test to see whether the pixel has recovered.');
      return;
    }
    square.style.background = FLASH[flashFrame % FLASH.length]!;
    flashFrame++;
    const left = Math.ceil((flashEnds - t) / 1000);
    if (left !== lastBarSecond) {
      lastBarSecond = left;
      const m = Math.floor(left / 60);
      const s = String(left % 60).padStart(2, '0');
      setBar(`Flashing. ${m}:${s} left. Press Space or Stop to pause, Esc to close.`);
    }
    flashHandle = requestAnimationFrame(flashLoop);
  }

  function startFlashing(): void {
    if (mode !== 'exercise' || flashing || !consent.checked) return;
    flashing = true;
    flashFrame = 0;
    lastBarSecond = -1;
    flashEnds = performance.now() + (Number(minutesSel.value) || 5) * 60_000;
    flashBtn.textContent = 'Stop';
    flashHandle = requestAnimationFrame(flashLoop);
  }

  function stopFlashing(): void {
    if (!flashing) return;
    flashing = false;
    cancelAnimationFrame(flashHandle);
    square.style.background = '#808080';
    flashBtn.textContent = 'Start flashing';
    setBar('Paused. Press Start flashing to continue, or Esc to close.');
  }

  // ---------- Wiring ----------

  swatches.forEach((btn) => {
    btn.addEventListener('click', () => void open('test', Number(btn.dataset.dpxIndex) || 0));
  });
  startBtn.addEventListener('click', () => void open('test', 0));

  customInput.addEventListener('input', () => {
    customChip.style.background = customInput.value;
    if (mode === 'test' && index === colours().length - 1) paint();
  });

  consent.addEventListener('change', () => {
    exStart.disabled = !consent.checked;
    if (!consent.checked && mode === 'exercise') close();
  });
  exStart.addEventListener('click', () => {
    if (consent.checked) void open('exercise');
  });

  flashBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (flashing) stopFlashing();
    else startFlashing();
  });
  exitBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    close();
  });

  screenEl.addEventListener('click', (e) => {
    if (mode === 'test') {
      if (bar.contains(e.target as Node)) return;
      step(1);
    }
  });

  screenEl.addEventListener('pointerdown', (e) => {
    if (mode !== 'exercise' || bar.contains(e.target as Node)) return;
    dragging = true;
    screenEl.setPointerCapture?.(e.pointerId);
    placeSquare(e.clientX, e.clientY);
  });
  screenEl.addEventListener('pointermove', (e) => {
    wakeCursor();
    if (dragging && mode === 'exercise') placeSquare(e.clientX, e.clientY);
  });
  const endDrag = () => {
    dragging = false;
  };
  screenEl.addEventListener('pointerup', endDrag);
  screenEl.addEventListener('pointercancel', endDrag);

  screenEl.addEventListener('keydown', (e) => {
    if (mode === 'off') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (mode === 'test') {
      if (e.target !== screenEl && (e.key === 'Enter' || e.key === ' ')) return; // let the Exit button work
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) {
        e.preventDefault();
        step(1);
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) {
        e.preventDefault();
        step(-1);
      } else if (/^[1-7]$/.test(e.key)) {
        index = Number(e.key) - 1;
        paint();
      }
      return;
    }
    // Exerciser: arrows nudge the square, Space toggles flashing.
    const s = squareSize();
    const nudge = e.shiftKey ? 10 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-nudge, 0],
      ArrowRight: [nudge, 0],
      ArrowUp: [0, -nudge],
      ArrowDown: [0, nudge],
    };
    const mv = moves[e.key];
    if (mv) {
      e.preventDefault();
      placeSquare(sqX + s / 2 + mv[0], sqY + s / 2 + mv[1]);
    } else if (e.key === ' ' && e.target === screenEl) {
      e.preventDefault();
      if (flashing) stopFlashing();
      else startFlashing();
    }
  });

  const onFsChange = () => {
    // Esc in real full screen is handled by the browser; follow it out.
    if (!fsElement() && mode !== 'off' && usingFullscreen) close();
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopFlashing();
  });
  window.addEventListener('resize', () => {
    if (mode === 'exercise') placeSquare(sqX + squareSize() / 2, sqY + squareSize() / 2);
  });
  sizeSel.addEventListener('change', () => {
    if (mode === 'exercise') placeSquare(sqX + squareSize() / 2, sqY + squareSize() / 2);
  });

  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) motionNote.hidden = false;

  customChip.style.background = customInput.value || DEFAULT_CUSTOM;
  startBtn.disabled = false;
  swatches.forEach((b) => (b.disabled = false));
  exStart.disabled = !consent.checked;
}
