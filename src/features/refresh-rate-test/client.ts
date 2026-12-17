/**
 * Refresh rate test. Times requestAnimationFrame callbacks for a few seconds;
 * the browser runs them once per display refresh, so the median gap between
 * callbacks is one frame. Reports the snapped rate, jitter, late frames and a
 * histogram, and offers a moving-block motion test.
 */

export const COMMON_RATES = [24, 30, 48, 50, 60, 72, 75, 85, 90, 100, 120, 144, 165, 170, 175, 180, 200, 240, 280, 360, 480, 500];

/** Nearest common refresh rate within 3%, or null for an unusual rate. */
export function snapRate(hz: number): number | null {
  let best = COMMON_RATES[0]!;
  for (const r of COMMON_RATES) if (Math.abs(r - hz) < Math.abs(best - hz)) best = r;
  return Math.abs(best - hz) / best <= 0.03 ? best : null;
}

export interface FrameStats {
  frames: number;
  seconds: number;
  medianMs: number;
  hz: number;
  averageFps: number;
  jitterMs: number;
  late: number;
  dropped: number;
}

/** Summarise frame intervals (ms). Frames over 1.5× the median count as late. */
export function analyse(intervals: number[], totalMs: number): FrameStats | null {
  const gaps = intervals.filter((v) => v > 0 && Number.isFinite(v));
  if (gaps.length < 10) return null;
  const sorted = [...gaps].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  const medianMs = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const variance = gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length;
  let late = 0;
  let dropped = 0;
  for (const g of gaps) {
    if (g > medianMs * 1.5) {
      late++;
      dropped += Math.max(1, Math.round(g / medianMs) - 1);
    }
  }
  return {
    frames: gaps.length,
    seconds: totalMs / 1000,
    medianMs,
    hz: 1000 / medianMs,
    averageFps: (gaps.length * 1000) / totalMs,
    jitterMs: Math.sqrt(variance),
    late,
    dropped,
  };
}

/** Pick a tidy bin width so the histogram has roughly 24-40 columns. */
export function binWidth(medianMs: number): number {
  const target = (medianMs * 3) / 32;
  const steps = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10];
  return steps.find((s) => s >= target) ?? 10;
}

const root =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('[data-tool="refresh-rate-test"]');

if (root) {
  const q = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!;
  const big = q('hz-big');
  const sub = q('hz-sub');
  const errorEl = q('hz-error');
  const runBtn = q<HTMLButtonElement>('hz-run');
  const durSel = q<HTMLSelectElement>('hz-duration');
  const statMedian = q('hz-median');
  const statAvg = q('hz-avg');
  const statJitter = q('hz-jitter');
  const statDropped = q('hz-dropped');
  const chart = q('hz-chart');
  const axis = q('hz-axis');
  const tip = q('hz-tip');
  const tableBody = q('hz-table-body');
  const motionBtn = q<HTMLButtonElement>('hz-motion');
  const speedSel = q<HTMLSelectElement>('hz-speed');
  const track = q('hz-track');
  const blockFull = q('hz-block-full');
  const blockHalf = q('hz-block-half');
  const motionNote = q('hz-motion-note');

  let measuring = false;
  let runId = 0;
  let lastBins: { from: number; to: number; count: number; late: boolean }[] = [];
  let lastFrames = 0;

  const fmt = (n: number, d = 1) => n.toLocaleString('en-AU', { minimumFractionDigits: d, maximumFractionDigits: d });

  function setRunning(on: boolean): void {
    measuring = on;
    runBtn.disabled = on;
    durSel.disabled = on;
    runBtn.textContent = on ? 'Measuring…' : 'Measure again';
  }

  function measure(): void {
    if (measuring) return;
    errorEl.textContent = '';
    if (document.hidden) {
      errorEl.textContent = 'This tab is in the background, where browsers pause animation frames. Bring it to the front and press Measure again.';
      return;
    }
    const seconds = Number(durSel.value) || 5;
    const mine = ++runId;
    setRunning(true);
    big.textContent = '…';
    sub.textContent = `Timing frames for ${seconds} seconds. Keep this tab in front and leave the mouse still.`;

    const stamps: number[] = [];
    let start = 0;
    let lastShown = -1;
    const step = (t: number) => {
      if (mine !== runId) return;
      if (document.hidden) {
        setRunning(false);
        big.textContent = '–';
        sub.textContent = 'Stopped: the tab was hidden, and hidden tabs get no animation frames.';
        return;
      }
      if (!start) start = t;
      stamps.push(t);
      const elapsed = t - start;
      const left = Math.ceil(seconds - elapsed / 1000);
      if (left !== lastShown && stamps.length > 2) {
        lastShown = left;
        const n = stamps.length - 1;
        big.textContent = `${Math.round((n * 1000) / elapsed)} Hz`;
        sub.textContent = `Measuring… ${Math.max(left, 0)} s left (${n} frames so far).`;
      }
      if (elapsed < seconds * 1000) {
        requestAnimationFrame(step);
        return;
      }
      finish(stamps);
    };
    // Skip one frame so the click's own work doesn't land in the first gap.
    requestAnimationFrame(() => requestAnimationFrame(step));
  }

  function finish(stamps: number[]): void {
    setRunning(false);
    const intervals = stamps.slice(1).map((v, i) => v - stamps[i]!);
    const total = stamps[stamps.length - 1]! - stamps[0]!;
    const s = analyse(intervals, total);
    if (!s) {
      big.textContent = '–';
      sub.textContent = '';
      errorEl.textContent =
        'Too few frames arrived to measure. The browser may be throttling animation (battery saver, a background tab or a hidden window). Press Measure again.';
      return;
    }
    const snapped = snapRate(s.hz);
    big.textContent = snapped ? `${snapped} Hz` : `${Math.round(s.hz)} Hz`;
    sub.textContent = snapped
      ? `Measured ${fmt(s.hz)} Hz from ${s.frames.toLocaleString('en-AU')} frames, which matches a ${snapped} Hz display.`
      : `Measured ${fmt(s.hz)} Hz from ${s.frames.toLocaleString('en-AU')} frames. That isn't a standard rate, which usually means variable refresh or a busy machine; measure again to confirm.`;
    if (snapped === 30 || (snapped !== null && snapped < 50)) {
      sub.textContent += ' A reading near 30 Hz often means a battery or energy saver mode is capping animation.';
    }
    statMedian.textContent = `${fmt(s.medianMs, 2)} ms`;
    statAvg.textContent = `${fmt(s.averageFps)} fps`;
    statJitter.textContent = `±${fmt(s.jitterMs, 2)} ms`;
    const pct = (s.late / s.frames) * 100;
    statDropped.textContent = `${s.dropped} (${fmt(pct, pct < 1 ? 2 : 1)}%)`;
    drawHistogram(intervals, s);
  }

  function drawHistogram(intervals: number[], s: FrameStats): void {
    const w = binWidth(s.medianMs);
    const maxEdge = Math.ceil((s.medianMs * 3) / w) * w;
    const count = Math.round(maxEdge / w);
    const bins = Array.from({ length: count + 1 }, (_, i) => ({
      from: i * w,
      to: i === count ? Infinity : (i + 1) * w,
      count: 0,
      late: i * w + w / 2 > s.medianMs * 1.5,
    }));
    for (const g of intervals) {
      const i = Math.min(count, Math.max(0, Math.floor(g / w)));
      bins[i]!.count++;
    }
    lastBins = bins;
    lastFrames = intervals.length;
    const peak = Math.max(...bins.map((b) => b.count), 1);
    const digits = w < 1 ? (w < 0.25 ? 1 : 2) : 0;

    const cols = bins.map((b, i) => {
      const col = document.createElement('div');
      col.className = 'hz-col';
      col.dataset.i = String(i);
      const bar = document.createElement('span');
      bar.className = b.late ? 'hz-bar hz-bar-late' : 'hz-bar';
      bar.style.height = b.count ? `max(2px, ${(b.count / peak) * 100}%)` : '0';
      col.append(bar);
      return col;
    });
    chart.replaceChildren(...cols);
    chart.setAttribute(
      'aria-label',
      `Histogram of ${intervals.length} frame times. Most frames took about ${fmt(s.medianMs, 2)} ms; ${s.late} took longer than ${fmt(s.medianMs * 1.5, 1)} ms.`
    );

    const label = (v: number) => `${fmt(v, digits)} ms`;
    const ticks = [0, s.medianMs, s.medianMs * 2, maxEdge];
    axis.replaceChildren(
      ...ticks.map((v, i) => {
        const span = document.createElement('span');
        span.textContent = i === ticks.length - 1 ? `${label(v)}+` : label(v);
        span.style.left = `${(v / (maxEdge + w)) * 100}%`;
        return span;
      })
    );
    tip.textContent = 'Point at or tap a column to see how many frames took that long.';

    tableBody.replaceChildren(
      ...bins
        .filter((b) => b.count)
        .map((b) => {
          const tr = document.createElement('tr');
          const range = b.to === Infinity ? `${label(b.from)} or more` : `${fmt(b.from, digits)}–${label(b.to)}`;
          for (const text of [range, b.count.toLocaleString('en-AU'), `${fmt((b.count / intervals.length) * 100)}%`]) {
            const td = document.createElement('td');
            td.textContent = text;
            tr.append(td);
          }
          return tr;
        })
    );
  }

  function showTip(target: EventTarget | null): void {
    const col = (target as HTMLElement | null)?.closest?.('.hz-col') as HTMLElement | null;
    if (!col || !lastBins.length) return;
    const b = lastBins[Number(col.dataset.i)];
    if (!b) return;
    chart.querySelectorAll('.hz-col-on').forEach((el) => el.classList.remove('hz-col-on'));
    col.classList.add('hz-col-on');
    const w = b.to - b.from;
    const digits = w < 1 ? (w < 0.25 ? 1 : 2) : 0;
    const range = b.to === Infinity ? `${fmt(b.from, digits)} ms or more` : `${fmt(b.from, digits)}–${fmt(b.to, digits)} ms`;
    const pct = lastFrames ? (b.count / lastFrames) * 100 : 0;
    tip.textContent = `${range}: ${b.count.toLocaleString('en-AU')} frame${b.count === 1 ? '' : 's'} (${fmt(pct)}%)${b.late ? ', late' : ''}`;
  }
  chart.addEventListener('pointerover', (e) => showTip(e.target));
  chart.addEventListener('pointerdown', (e) => showTip(e.target));

  // ---------- Motion test ----------

  let motionOn = false;
  let motionHandle = 0;
  let motionStart = 0;
  let frame = 0;

  function moveBlocks(t: number): void {
    if (!motionOn) return;
    if (!motionStart) motionStart = t;
    const speed = Number(speedSel.value) || 480;
    const span = track.clientWidth - blockFull.offsetWidth;
    if (span > 0) {
      const travel = ((t - motionStart) / 1000) * speed;
      // Ping-pong across the track so the block never jumps back to the start.
      const pos = (travel % (span * 2)) > span ? span * 2 - (travel % (span * 2)) : travel % (span * 2);
      blockFull.style.transform = `translateX(${pos}px)`;
      if (frame % 2 === 0) blockHalf.style.transform = `translateX(${pos}px)`;
    }
    frame++;
    motionHandle = requestAnimationFrame(moveBlocks);
  }

  function setMotion(on: boolean): void {
    motionOn = on;
    motionBtn.textContent = on ? 'Stop motion test' : 'Start motion test';
    motionBtn.setAttribute('aria-pressed', String(on));
    cancelAnimationFrame(motionHandle);
    if (on) {
      motionStart = 0;
      frame = 0;
      motionHandle = requestAnimationFrame(moveBlocks);
    }
  }

  motionBtn.addEventListener('click', () => setMotion(!motionOn));
  speedSel.addEventListener('change', () => {
    motionStart = 0;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && motionOn) setMotion(false);
  });

  runBtn.addEventListener('click', measure);
  durSel.addEventListener('change', () => {
    if (!measuring) runBtn.textContent = 'Measure again';
  });

  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) motionNote.hidden = false;
  motionBtn.disabled = false;
  runBtn.disabled = false;

  // Measure once on arrival, after the page has settled.
  const auto = () => window.setTimeout(measure, 600);
  if (document.readyState === 'complete') auto();
  else window.addEventListener('load', auto, { once: true });
}
