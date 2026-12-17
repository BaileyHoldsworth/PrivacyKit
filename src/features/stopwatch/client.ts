import { $ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

const STORAGE_KEY = 'pk-stopwatch';
const MAX_LAPS = 1000;

const pad = (n: number): string => String(n).padStart(2, '0');

/** Split milliseconds into the big "hh:mm:ss" part and the centisecond part. */
export function splitTime(ms: number): { main: string; cs: string } {
  const total = Math.max(0, Math.floor(ms / 10)); // whole centiseconds
  const cs = total % 100;
  const s = Math.floor(total / 100) % 60;
  const m = Math.floor(total / 6000) % 60;
  const h = Math.floor(total / 360000);
  return { main: `${pad(h)}:${pad(m)}:${pad(s)}`, cs: pad(cs) };
}

export function formatTime(ms: number): string {
  const t = splitTime(ms);
  return `${t.main}.${t.cs}`;
}

/** Plain-language duration for screen reader announcements. */
function spoken(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 10));
  const h = Math.floor(total / 360000);
  const m = Math.floor(total / 6000) % 60;
  const s = (total % 6000) / 100;
  const parts: string[] = [];
  if (h) parts.push(`${h} hour${h === 1 ? '' : 's'}`);
  if (m) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  parts.push(`${s.toFixed(2)} seconds`);
  return parts.join(' ');
}

interface Saved {
  running: boolean;
  /** Wall-clock epoch (ms) when the current running segment began. */
  startedAt: number;
  /** Milliseconds banked from earlier segments. */
  acc: number;
  /** Total elapsed time at each lap press, in order. */
  laps: number[];
}

function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Saved>;
    const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
    if (!num(v.acc) || !num(v.startedAt) || typeof v.running !== 'boolean' || !Array.isArray(v.laps)) return null;
    const laps = v.laps.filter(num).slice(0, MAX_LAPS);
    for (let i = 1; i < laps.length; i++) if (laps[i]! < laps[i - 1]!) return null;
    return { running: v.running, startedAt: v.startedAt, acc: v.acc, laps };
  } catch {
    return null;
  }
}

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="stopwatch"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string): T => $<T>(`#${id}`, root)!;
  const stage = el('sw-stage');
  const mainEl = el('sw-main');
  const csEl = el('sw-cs');
  const lapLine = el('sw-lapline');
  const lapLineN = el('sw-lapline-n');
  const lapLineT = el('sw-lapline-t');
  const startBtn = el<HTMLButtonElement>('sw-start');
  const lapBtn = el<HTMLButtonElement>('sw-lap');
  const resetBtn = el<HTMLButtonElement>('sw-reset');
  const fullBtn = el<HTMLButtonElement>('sw-full');
  const status = el('sw-status');
  const errorEl = el('sw-error');
  const sCount = el('sw-s-count');
  const sFast = el('sw-s-fast');
  const sSlow = el('sw-s-slow');
  const sAvg = el('sw-s-avg');
  const copyBtn = el<HTMLButtonElement>('sw-copy');
  const csvBtn = el<HTMLButtonElement>('sw-csv');
  const tbody = el('sw-laps');
  const lapsText = el('sw-laps-text');

  const baseTitle = document.title;

  // ---------- State ----------
  let running = false;
  let acc = 0;
  let perfStart = 0; // performance.now() at the start of the running segment
  let startedAt = 0; // Date.now() at the same moment, for surviving a reload
  let laps: number[] = [];
  let raf = 0;
  let titleTimer = 0;
  let lastMain = '';
  let lastCs = '';

  const elapsed = (): number => (running ? acc + (performance.now() - perfStart) : acc);

  function save(): void {
    try {
      if (!running && acc === 0 && laps.length === 0) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify({ running, startedAt, acc, laps } satisfies Saved));
    } catch {
      /* Private mode or storage disabled: the stopwatch still works, it just won't survive a reload. */
    }
  }

  // ---------- Rendering ----------
  function paint(): void {
    const ms = elapsed();
    const t = splitTime(ms);
    if (t.main !== lastMain) {
      mainEl.textContent = t.main;
      lastMain = t.main;
    }
    if (t.cs !== lastCs) {
      csEl.textContent = `.${t.cs}`;
      lastCs = t.cs;
    }
    if (laps.length) lapLineT.textContent = formatTime(ms - laps[laps.length - 1]!);
  }

  function frame(): void {
    paint();
    raf = running ? requestAnimationFrame(frame) : 0;
  }

  function updateTitle(): void {
    document.title = running ? `${splitTime(elapsed()).main} | Stopwatch` : baseTitle;
  }

  function syncControls(): void {
    startBtn.textContent = running ? 'Stop' : acc > 0 ? 'Resume' : 'Start';
    startBtn.setAttribute('aria-label', running ? 'Stop the stopwatch' : acc > 0 ? 'Resume the stopwatch' : 'Start the stopwatch');
    startBtn.disabled = false;
    lapBtn.disabled = !running || laps.length >= MAX_LAPS;
    resetBtn.disabled = !running && acc === 0 && laps.length === 0;
    lapLine.hidden = laps.length === 0;
    lapLineN.textContent = String(laps.length + 1);
  }

  function lapTimes(): number[] {
    return laps.map((split, i) => split - (i ? laps[i - 1]! : 0));
  }

  function renderLaps(): void {
    const times = lapTimes();
    const n = times.length;
    sCount.textContent = n.toLocaleString();
    copyBtn.disabled = n === 0;
    csvBtn.disabled = n === 0;
    tbody.replaceChildren();

    if (n === 0) {
      sFast.textContent = '–';
      sSlow.textContent = '–';
      sAvg.textContent = '–';
      lapsText.textContent = '';
      const tr = document.createElement('tr');
      tr.className = 'sw-empty';
      const td = document.createElement('td');
      td.colSpan = 3;
      td.textContent = 'No laps yet. Press Lap (or L) while the stopwatch runs to split the time.';
      tr.append(td);
      tbody.append(tr);
      return;
    }

    let fast = 0;
    let slow = 0;
    for (let i = 1; i < n; i++) {
      if (times[i]! < times[fast]!) fast = i;
      if (times[i]! > times[slow]!) slow = i;
    }
    const mark = n >= 2 && times[fast] !== times[slow];
    const avg = laps[n - 1]! / n;
    sFast.textContent = formatTime(times[fast]!);
    sSlow.textContent = formatTime(times[slow]!);
    sAvg.textContent = formatTime(avg);

    // Newest lap on top, the way phone stopwatches list them.
    const frag = document.createDocumentFragment();
    for (let i = n - 1; i >= 0; i--) {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = String(i + 1);
      const tdLap = document.createElement('td');
      tdLap.textContent = formatTime(times[i]!);
      if (mark && (i === fast || i === slow)) {
        const b = document.createElement('span');
        b.className = i === fast ? 'badge badge-ok' : 'badge badge-danger';
        b.textContent = i === fast ? 'Fastest' : 'Slowest';
        tdLap.append(b);
      }
      const tdSplit = document.createElement('td');
      tdSplit.textContent = formatTime(laps[i]!);
      tr.append(th, tdLap, tdSplit);
      frag.append(tr);
    }
    tbody.append(frag);

    lapsText.textContent = ['Lap\tLap time\tSplit', ...times.map((t, i) => `${i + 1}\t${formatTime(t)}\t${formatTime(laps[i]!)}`)].join('\n');
  }

  // ---------- Actions ----------
  function start(): void {
    if (running) return;
    perfStart = performance.now();
    startedAt = Date.now();
    running = true;
    errorEl.textContent = '';
    save();
    syncControls();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
    window.clearInterval(titleTimer);
    titleTimer = window.setInterval(updateTitle, 500);
    updateTitle();
    status.textContent = acc > 0 ? 'Resumed' : 'Started';
  }

  function stop(): void {
    if (!running) return;
    acc = elapsed();
    running = false;
    save();
    cancelAnimationFrame(raf);
    raf = 0;
    window.clearInterval(titleTimer);
    paint();
    updateTitle();
    syncControls();
    status.textContent = `Stopped at ${spoken(acc)}`;
  }

  function toggle(): void {
    if (running) stop();
    else start();
  }

  function lap(): void {
    if (!running) return;
    if (laps.length >= MAX_LAPS) {
      errorEl.textContent = `The lap table is full at ${MAX_LAPS.toLocaleString()} laps. Download the CSV, then reset to keep going.`;
      return;
    }
    const split = elapsed();
    laps.push(split);
    save();
    renderLaps();
    syncControls();
    paint();
    const times = lapTimes();
    status.textContent = `Lap ${laps.length}: ${spoken(times[times.length - 1]!)}`;
  }

  function reset(): void {
    const wasEmpty = !running && acc === 0 && laps.length === 0;
    running = false;
    acc = 0;
    laps = [];
    cancelAnimationFrame(raf);
    raf = 0;
    window.clearInterval(titleTimer);
    errorEl.textContent = '';
    save();
    paint();
    updateTitle();
    renderLaps();
    syncControls();
    if (!wasEmpty) status.textContent = 'Reset to zero';
  }

  startBtn.addEventListener('click', toggle);
  lapBtn.addEventListener('click', lap);
  resetBtn.addEventListener('click', reset);

  csvBtn.addEventListener('click', () => {
    const times = lapTimes();
    if (!times.length) return;
    const rows = ['Lap,Lap time,Split,Lap seconds,Split seconds'];
    times.forEach((t, i) => {
      rows.push(`${i + 1},${formatTime(t)},${formatTime(laps[i]!)},${(t / 1000).toFixed(3)},${(laps[i]! / 1000).toFixed(3)}`);
    });
    const d = new Date();
    const stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
    downloadText(rows.join('\r\n') + '\r\n', `stopwatch-laps-${stamp}.csv`, 'text/csv');
  });

  // ---------- Full screen ----------
  const canFullscreen = document.fullscreenEnabled === true && typeof stage.requestFullscreen === 'function';
  let maxed = false; // CSS fallback state

  function syncFullBtn(): void {
    const on = document.fullscreenElement === stage || maxed;
    fullBtn.textContent = on ? 'Exit full screen' : 'Full screen';
    fullBtn.setAttribute('aria-pressed', String(on));
  }

  function setMaxed(on: boolean): void {
    maxed = on;
    stage.classList.toggle('sw-max', on);
    document.documentElement.style.overflow = on ? 'hidden' : '';
    syncFullBtn();
  }

  function toggleFull(): void {
    if (maxed) {
      setMaxed(false);
      return;
    }
    if (canFullscreen) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      else void stage.requestFullscreen().catch(() => setMaxed(true));
    } else {
      setMaxed(true);
    }
  }

  fullBtn.addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', syncFullBtn);
  fullBtn.disabled = false;
  syncFullBtn();

  // ---------- Keyboard shortcuts ----------
  const typingTarget = (t: HTMLElement): boolean =>
    !!t.closest('input, textarea, select, [contenteditable="true"], dialog[open]');

  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement;
    if (typingTarget(t)) return;
    if (e.key === ' ') {
      // Links, FAQ toggles and buttons elsewhere on the page keep their own Space.
      const ownButton = !!t.closest('button') && root.contains(t);
      if (!ownButton && t.closest('a, button, summary, [role="button"]')) return;
      e.preventDefault();
      if (!e.repeat) toggle();
      return;
    }
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'l') lap();
    else if (k === 'r') reset();
    else if (k === 'f') toggleFull();
    else if (e.key === 'Escape' && maxed) setMaxed(false);
  });
  // Stop a focused stopwatch button from also "clicking" itself on Space release.
  document.addEventListener('keyup', (e) => {
    const t = e.target as HTMLElement;
    if (e.key === ' ' && t.closest('button') && root.contains(t)) e.preventDefault();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && running) paint();
  });

  // ---------- Restore after a reload ----------
  const saved = loadSaved();
  if (saved) {
    acc = saved.acc;
    laps = saved.laps;
    if (saved.running) {
      const since = Math.max(0, Date.now() - saved.startedAt);
      running = true;
      startedAt = saved.startedAt;
      perfStart = performance.now() - since;
      raf = requestAnimationFrame(frame);
      titleTimer = window.setInterval(updateTitle, 500);
      updateTitle();
    }
    status.textContent = saved.running ? 'Still running from before the page reloaded' : '';
  }
  paint();
  renderLaps();
  syncControls();
}
