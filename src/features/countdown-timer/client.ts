import { $, $$ } from '../../lib/dom';

/** 99:59:59, the longest timer the fields and links accept. */
export const MAX_SEC = 99 * 3600 + 59 * 60 + 59;
const TIMER_KEY = 'pk-timer';
const SETTINGS_KEY = 'pk-timer-settings';
/** A forgotten tab shouldn't beep forever: the alarm gives up after this long. */
const RING_LIMIT_MS = 10 * 60 * 1000;

const pad = (n: number): string => String(n).padStart(2, '0');

/** "05:00" under an hour, "1:30:00" from an hour up (decided by the run's total length). */
export function formatClock(sec: number, long: boolean): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return long ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m + h * 60)}:${pad(s)}`;
}

/** "1 hour 30 minutes", "45 seconds". */
export function describe(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} hour${h === 1 ? '' : 's'}`);
  if (m) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  if (s || !parts.length) parts.push(`${s} second${s === 1 ? '' : 's'}`);
  return parts.join(' ');
}

/** Read ?h=, ?m= and ?s= from a query string. null when none are present. */
export function parseParams(search: string): { sec: number } | { error: string } | null {
  const q = new URLSearchParams(search);
  const units: [string, number][] = [
    ['h', 3600],
    ['m', 60],
    ['s', 1],
  ];
  const present = units.filter(([k]) => q.has(k));
  if (!present.length) return null;
  let total = 0;
  for (const [k, mult] of present) {
    const raw = (q.get(k) ?? '').trim();
    const n = Number(raw);
    if (raw === '' || !Number.isFinite(n) || n < 0) {
      const shown = raw.length > 24 ? `${raw.slice(0, 24)}…` : raw;
      return { error: `The link asks for ${k}=${shown}, which isn't a usable number, so no timer was started.` };
    }
    total += n * mult;
  }
  total = Math.round(total);
  if (total < 1) return { error: 'The link asks for a timer of zero length, so nothing was started.' };
  if (total > MAX_SEC) return { error: 'The link asks for more than 99 hours 59 minutes 59 seconds, the longest timer this page runs.' };
  return { sec: total };
}

/** The query string that recreates a timer of this length. */
export function paramsFor(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const parts: string[] = [];
  if (h) parts.push(`h=${h}`);
  if (m) parts.push(`m=${m}`);
  if (s) parts.push(`s=${s}`);
  return `?${parts.join('&')}`;
}

// ------------------------------------------------------------------ sound

type SoundId = 'beeps' | 'chime' | 'pulse';

function tone(ctx: AudioContext, out: AudioNode, at: number, dur: number, freq: number, type: OscillatorType, peak: number): void {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.008);
  g.gain.setValueAtTime(peak, at + dur - 0.02);
  g.gain.linearRampToValueAtTime(0, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.05);
}

function bell(ctx: AudioContext, out: AudioNode, at: number, freq: number): void {
  // A struck-bell shape: fast attack, long exponential decay, a few partials.
  const partials: [number, number][] = [
    [1, 0.5],
    [2, 0.16],
    [3.01, 0.07],
  ];
  for (const [ratio, peak] of partials) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = freq * ratio;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + 1.7);
  }
}

/** Schedule one cycle of a sound at `at`; returns the cycle length in seconds. */
function playPattern(ctx: AudioContext, out: AudioNode, at: number, sound: SoundId): number {
  if (sound === 'chime') {
    bell(ctx, out, at, 1318.51); // E6
    bell(ctx, out, at + 0.5, 1046.5); // C6
    return 2.4;
  }
  if (sound === 'pulse') {
    tone(ctx, out, at, 0.4, 523.25, 'sine', 0.6);
    tone(ctx, out, at + 0.6, 0.4, 523.25, 'sine', 0.6);
    return 1.8;
  }
  for (let i = 0; i < 4; i++) tone(ctx, out, at + i * 0.13, 0.08, 1000, 'square', 0.16);
  return 1.12;
}

// ------------------------------------------------------------------ DOM

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="countdown-timer"]');

if (root) init(root);

type Phase = 'idle' | 'running' | 'paused' | 'ringing' | 'done';

interface SavedTimer {
  phase: 'running' | 'paused';
  endEpoch: number;
  remainingMs: number;
  totalMs: number;
  setSec: number;
  query: string;
}

interface Settings {
  sound: SoundId;
  volume: number;
  repeat: boolean;
  notify: boolean;
  lastSec: number;
}

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string): T => $<T>(`#${id}`, root)!;
  const stage = el('tmr-stage');
  const readout = el('tmr-readout');
  const barFill = el('tmr-bar-fill');
  const stateLine = el('tmr-state');
  const startBtn = el<HTMLButtonElement>('tmr-start');
  const plusBtn = el<HTMLButtonElement>('tmr-plus');
  const resetBtn = el<HTMLButtonElement>('tmr-reset');
  const fullBtn = el<HTMLButtonElement>('tmr-full');
  const status = el('tmr-status');
  const notice = el('tmr-notice');
  const hIn = el<HTMLInputElement>('tmr-h');
  const mIn = el<HTMLInputElement>('tmr-m');
  const sIn = el<HTMLInputElement>('tmr-s');
  const errorEl = el('tmr-error');
  const soundSel = el<HTMLSelectElement>('tmr-sound');
  const volIn = el<HTMLInputElement>('tmr-volume');
  const volOut = el('tmr-volume-out');
  const testBtn = el<HTMLButtonElement>('tmr-test');
  const repeatBox = el<HTMLInputElement>('tmr-repeat');
  const notifyBox = el<HTMLInputElement>('tmr-notify');
  const notifyMsg = el('tmr-notify-msg');
  const linkOut = el<HTMLInputElement>('tmr-link');
  const presetBtns = $$<HTMLButtonElement>('[data-tmr-preset]', root);

  const baseTitle = document.title;
  const clockFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const dayClockFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const whenText = (epoch: number): string =>
    new Date(epoch).toDateString() === new Date().toDateString() ? clockFmt.format(epoch) : dayClockFmt.format(epoch);

  // ---------- Settings ----------
  const settings: Settings = { sound: 'beeps', volume: 70, repeat: true, notify: false, lastSec: 300 };
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') as Partial<Settings> | null;
    if (raw && typeof raw === 'object') {
      if (raw.sound === 'beeps' || raw.sound === 'chime' || raw.sound === 'pulse') settings.sound = raw.sound;
      if (typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 100) settings.volume = raw.volume;
      if (typeof raw.repeat === 'boolean') settings.repeat = raw.repeat;
      if (typeof raw.notify === 'boolean') settings.notify = raw.notify;
      if (Number.isInteger(raw.lastSec) && raw.lastSec! >= 1 && raw.lastSec! <= MAX_SEC) settings.lastSec = raw.lastSec!;
    }
  } catch {
    /* defaults */
  }
  const saveSettings = (): void => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* storage unavailable */
    }
  };

  // ---------- Timer state ----------
  let phase: Phase = 'idle';
  let setSec = settings.lastSec;
  let totalMs = setSec * 1000;
  let remainingMs = totalMs;
  let endPerf = 0;
  let endEpoch = 0;
  let finishedAt = 0;
  let endTimer = 0;
  let ringCapTimer = 0;
  let raf = 0;
  let ticker = 0;
  let lastText = '';

  const remaining = (): number => {
    if (phase === 'running') return Math.max(0, endPerf - performance.now());
    if (phase === 'paused' || phase === 'idle') return remainingMs;
    return 0;
  };

  function saveTimer(): void {
    try {
      if (phase === 'running' || phase === 'paused') {
        const s: SavedTimer = {
          phase,
          endEpoch: phase === 'running' ? Date.now() + remaining() : 0,
          remainingMs: remaining(),
          totalMs,
          setSec,
          query: location.search,
        };
        localStorage.setItem(TIMER_KEY, JSON.stringify(s));
      } else {
        localStorage.removeItem(TIMER_KEY);
      }
    } catch {
      /* storage unavailable: the timer still runs, it just won't survive a reload */
    }
  }

  // ---------- Audio ----------
  let audio: AudioContext | null = null;
  let ring: { master: GainNode; nextAt: number; timer: number; cycles: number; max: number } | null = null;

  const audioReady = (): boolean => !!audio && audio.state === 'running';
  const volumeGain = (): number => (settings.volume / 100) ** 2;

  /** Create or wake the AudioContext. Only ever called from a user gesture. */
  function unlockAudio(): void {
    try {
      const AC =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!audio) {
        audio = new AC();
        audio.addEventListener('statechange', syncNotice);
      }
      if (audio.state === 'suspended') void audio.resume().catch(() => undefined);
    } catch {
      audio = null;
    }
    syncNotice();
  }

  function startAlarm(): void {
    stopAlarm();
    if (!audio || !audioReady()) return;
    const master = audio.createGain();
    master.gain.value = volumeGain();
    master.connect(audio.destination);
    ring = { master, nextAt: audio.currentTime + 0.05, timer: 0, cycles: 0, max: settings.repeat ? Infinity : 3 };
    pump();
    ring.timer = window.setInterval(pump, 400);
  }

  function pump(): void {
    if (!ring || !audio) return;
    while (ring.cycles < ring.max && ring.nextAt < audio.currentTime + 3) {
      ring.nextAt += playPattern(audio, ring.master, ring.nextAt, settings.sound);
      ring.cycles++;
    }
    // A non-repeating alarm ends itself once its last cycle has played.
    if (ring.cycles >= ring.max && audio.currentTime >= ring.nextAt) dismiss(false);
  }

  function stopAlarm(): void {
    if (!ring || !audio) {
      ring = null;
      return;
    }
    window.clearInterval(ring.timer);
    const g = ring.master;
    const now = audio.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0, now + 0.03);
    window.setTimeout(() => g.disconnect(), 120);
    ring = null;
  }

  function testSound(): void {
    unlockAudio();
    const play = (): void => {
      if (!audio || !audioReady()) {
        notifyMsg.textContent = '';
        showNotice('This browser did not allow sound to play. Check that the tab is not muted.');
        return;
      }
      const g = audio.createGain();
      g.gain.value = volumeGain();
      g.connect(audio.destination);
      const len = playPattern(audio, g, audio.currentTime + 0.05, settings.sound);
      window.setTimeout(() => g.disconnect(), (len + 2) * 1000);
    };
    if (audio && audio.state === 'suspended') void audio.resume().then(play, play);
    else play();
  }

  // ---------- Notices ----------
  let noticeText = '';
  function showNotice(text: string): void {
    noticeText = text;
    syncNotice();
  }

  function syncNotice(): void {
    let text = noticeText;
    if (!text && (phase === 'running' || phase === 'paused') && !audioReady()) {
      text = 'Click or tap anywhere on this page once so the alarm is allowed to make a sound.';
    }
    notice.textContent = text;
    notice.hidden = !text;
  }

  // ---------- Rendering ----------
  function paint(): void {
    const ms = remaining();
    const sec = Math.ceil(ms / 1000);
    const long = totalMs >= 3600 * 1000;
    const text = formatClock(sec, long);
    if (text !== lastText) {
      readout.textContent = text;
      readout.classList.toggle('tmr-long', long);
      lastText = text;
    }
    const frac = phase === 'ringing' || phase === 'done' ? 0 : totalMs > 0 ? ms / totalMs : 1;
    barFill.style.transform = `scaleX(${Math.min(1, Math.max(0, frac)).toFixed(4)})`;
  }

  function updateTitle(): void {
    const text = formatClock(Math.ceil(remaining() / 1000), totalMs >= 3600 * 1000);
    if (phase === 'running') document.title = `${text} | Timer`;
    else if (phase === 'paused') document.title = `Paused ${text} | Timer`;
    else if (phase === 'ringing') document.title = "Time's up | Timer";
    else document.title = baseTitle;
  }

  function render(): void {
    paint();
    updateTitle();
    const labels: Record<Phase, string> = {
      idle: 'Start',
      running: 'Pause',
      paused: 'Resume',
      ringing: 'Stop alarm',
      done: 'Restart',
    };
    startBtn.textContent = labels[phase];
    startBtn.disabled = phase === 'idle' && !!errorEl.textContent;
    plusBtn.disabled = false;
    resetBtn.disabled = phase === 'idle' && remainingMs === setSec * 1000;
    stage.classList.toggle('tmr-ringing', phase === 'ringing');
    if (phase === 'idle') stateLine.textContent = `Ready: ${describe(setSec)}`;
    else if (phase === 'running') stateLine.textContent = `Ends at ${whenText(endEpoch)}`;
    else if (phase === 'paused') stateLine.textContent = `Paused with ${describe(Math.ceil(remainingMs / 1000))} left`;
    else if (phase === 'ringing') stateLine.textContent = "Time's up";
    else stateLine.textContent = `Finished at ${whenText(finishedAt)}`;
    linkOut.value = `${location.origin}${location.pathname}${paramsFor(setSec)}`;
    syncNotice();
  }

  function frame(): void {
    paint();
    raf = phase === 'running' ? requestAnimationFrame(frame) : 0;
  }

  function tick(): void {
    if (phase === 'running' && remaining() <= 0) finish();
    else updateTitle();
  }

  function startLoops(): void {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
    window.clearInterval(ticker);
    ticker = window.setInterval(tick, 250);
  }

  function stopLoops(): void {
    cancelAnimationFrame(raf);
    raf = 0;
    window.clearInterval(ticker);
    ticker = 0;
  }

  /**
   * One plain timeout aimed at the end moment, armed from a click (or page
   * load), so background-tab timer throttling can't delay it by much.
   */
  function armEnd(): void {
    window.clearTimeout(endTimer);
    endTimer = window.setTimeout(() => {
      if (phase === 'running' && remaining() <= 0) finish();
      else if (phase === 'running') armEnd();
    }, Math.max(0, remaining()) + 5);
  }

  // ---------- Transitions ----------
  function run(): void {
    endPerf = performance.now() + remainingMs;
    endEpoch = Date.now() + remainingMs;
    phase = 'running';
    armEnd();
    startLoops();
    saveTimer();
    render();
  }

  function start(): void {
    unlockAudio();
    if (phase === 'ringing') stopAlarm();
    if (phase === 'idle' || phase === 'done' || phase === 'ringing') {
      totalMs = setSec * 1000;
      remainingMs = totalMs;
      settings.lastSec = setSec;
      saveSettings();
      status.textContent = `Started a ${describe(setSec)} timer`;
    } else {
      status.textContent = 'Resumed';
    }
    noticeText = '';
    run();
  }

  function pause(): void {
    if (phase !== 'running') return;
    remainingMs = remaining();
    phase = 'paused';
    window.clearTimeout(endTimer);
    stopLoops();
    saveTimer();
    render();
    status.textContent = `Paused with ${describe(Math.ceil(remainingMs / 1000))} left`;
  }

  function finish(): void {
    if (phase !== 'running') return;
    phase = 'ringing';
    remainingMs = 0;
    finishedAt = Date.now();
    window.clearTimeout(endTimer);
    stopLoops();
    saveTimer();
    render();
    status.textContent = `Time's up. The ${describe(Math.round(totalMs / 1000))} timer has finished.`;
    startAlarm();
    if (!ring) {
      if (!audioReady()) showNotice('The alarm could not make a sound because this page has not been clicked since it loaded. Click anywhere before the next timer to allow sound.');
      // Silent, non-repeating: leave the visual alarm up for a few seconds only.
      if (!settings.repeat) window.setTimeout(() => phase === 'ringing' && dismiss(false), 6000);
    }
    window.clearTimeout(ringCapTimer);
    ringCapTimer = window.setTimeout(() => {
      if (phase === 'ringing') {
        dismiss(false);
        showNotice('The alarm stopped by itself after ringing for 10 minutes.');
      }
    }, RING_LIMIT_MS);
    notifyDone();
  }

  function dismiss(announce = true): void {
    stopAlarm();
    window.clearTimeout(ringCapTimer);
    if (phase !== 'ringing') return;
    phase = 'done';
    render();
    if (announce) status.textContent = 'Alarm stopped';
  }

  function reset(): void {
    stopAlarm();
    window.clearTimeout(endTimer);
    window.clearTimeout(ringCapTimer);
    stopLoops();
    const v = readInputs();
    if ('sec' in v) setSec = v.sec;
    phase = 'idle';
    totalMs = setSec * 1000;
    remainingMs = totalMs;
    noticeText = '';
    saveTimer();
    render();
    status.textContent = `Reset to ${describe(setSec)}`;
  }

  function addMinute(): void {
    unlockAudio();
    if (phase === 'ringing' || phase === 'done') {
      stopAlarm();
      window.clearTimeout(ringCapTimer);
      totalMs = 60_000;
      remainingMs = 60_000;
      noticeText = '';
      status.textContent = 'One more minute';
      run();
      return;
    }
    if (remaining() + 60_000 > MAX_SEC * 1000) {
      errorEl.textContent = 'The timer is already at its 99 hour 59 minute limit.';
      return;
    }
    if (phase === 'running') {
      endPerf += 60_000;
      endEpoch += 60_000;
      totalMs += 60_000;
      armEnd();
      saveTimer();
    } else if (phase === 'paused') {
      remainingMs += 60_000;
      totalMs += 60_000;
      saveTimer();
    } else {
      setSec += 60;
      writeInputs(setSec);
      totalMs = remainingMs = setSec * 1000;
    }
    render();
    status.textContent = 'Added one minute';
  }

  function primary(): void {
    if (phase === 'running') pause();
    else if (phase === 'ringing') dismiss();
    else start();
  }

  // ---------- Custom time fields ----------
  function readInputs(): { sec: number } | { error: string } {
    const vals: number[] = [];
    for (const [input, name] of [
      [hIn, 'Hours'],
      [mIn, 'Minutes'],
      [sIn, 'Seconds'],
    ] as const) {
      const raw = input.value.trim();
      const n = raw === '' ? 0 : Number(raw);
      if (!Number.isInteger(n) || n < 0) return { error: `${name} must be a whole number of zero or more.` };
      vals.push(n);
    }
    const sec = vals[0]! * 3600 + vals[1]! * 60 + vals[2]!;
    if (sec < 1) return { error: 'Set a time of at least one second.' };
    if (sec > MAX_SEC) return { error: 'The longest timer is 99 hours 59 minutes 59 seconds.' };
    return { sec };
  }

  function writeInputs(sec: number): void {
    hIn.value = String(Math.floor(sec / 3600));
    mIn.value = String(Math.floor((sec % 3600) / 60));
    sIn.value = String(sec % 60);
  }

  function onFieldsChange(): void {
    const v = readInputs();
    errorEl.textContent = 'error' in v ? v.error : '';
    if ('sec' in v && (phase === 'idle' || phase === 'done')) {
      setSec = v.sec;
      phase = 'idle';
      totalMs = remainingMs = setSec * 1000;
    }
    render();
  }
  for (const input of [hIn, mIn, sIn]) input.addEventListener('input', onFieldsChange);

  // ---------- Wiring ----------
  startBtn.addEventListener('click', primary);
  plusBtn.addEventListener('click', addMinute);
  resetBtn.addEventListener('click', reset);
  testBtn.addEventListener('click', testSound);
  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      const min = Number(btn.dataset.tmrPreset);
      stopAlarm();
      window.clearTimeout(ringCapTimer);
      setSec = min * 60;
      writeInputs(setSec);
      errorEl.textContent = '';
      phase = 'idle';
      start();
    });
  }

  soundSel.value = settings.sound;
  volIn.value = String(settings.volume);
  volOut.textContent = `${settings.volume}%`;
  repeatBox.checked = settings.repeat;
  soundSel.addEventListener('change', () => {
    settings.sound = soundSel.value as SoundId;
    saveSettings();
  });
  volIn.addEventListener('input', () => {
    settings.volume = Number(volIn.value);
    volOut.textContent = `${settings.volume}%`;
    if (ring && audio) ring.master.gain.setValueAtTime(volumeGain(), audio.currentTime);
    saveSettings();
  });
  repeatBox.addEventListener('change', () => {
    settings.repeat = repeatBox.checked;
    if (ring) ring.max = settings.repeat ? Infinity : Math.max(ring.cycles, 3);
    saveSettings();
  });

  // Notifications: permission is only ever requested from this checkbox.
  const canNotify = 'Notification' in window;
  if (!canNotify) {
    notifyMsg.textContent = 'This browser does not offer web notifications, so the alarm sound and tab title are the only alerts.';
  } else {
    notifyBox.disabled = false;
    notifyBox.checked = settings.notify && Notification.permission === 'granted';
    notifyBox.addEventListener('change', () => {
      notifyMsg.textContent = '';
      if (!notifyBox.checked) {
        settings.notify = false;
        saveSettings();
        return;
      }
      if (Notification.permission === 'granted') {
        settings.notify = true;
        saveSettings();
        return;
      }
      if (Notification.permission === 'denied') {
        notifyBox.checked = false;
        notifyMsg.textContent = 'Notifications are blocked for this site. Allow them in your browser’s site settings, then tick the box again.';
        return;
      }
      void Notification.requestPermission().then((p) => {
        const ok = p === 'granted';
        notifyBox.checked = ok;
        settings.notify = ok;
        saveSettings();
        if (!ok) notifyMsg.textContent = 'Permission was not given, so no notification will be shown.';
      });
    });
  }

  function notifyDone(): void {
    if (!canNotify || !notifyBox.checked || !document.hidden || Notification.permission !== 'granted') return;
    try {
      const n = new Notification("Time's up", {
        body: `Your ${describe(Math.round(totalMs / 1000))} timer has finished.`,
        tag: 'pk-timer',
      });
      n.onclick = () => {
        window.focus();
        n.close();
      };
    } catch {
      /* Some mobile browsers only allow notifications from a service worker. */
    }
  }

  // Any click or key press on the page arms the alarm sound for timers started from a link.
  const armOnGesture = (): void => {
    if (!audioReady() && (phase === 'running' || phase === 'paused')) unlockAudio();
  };
  for (const type of ['pointerdown', 'pointerup', 'keydown', 'touchend']) document.addEventListener(type, armOnGesture);

  // ---------- Full screen ----------
  const canFullscreen = document.fullscreenEnabled === true && typeof stage.requestFullscreen === 'function';
  let maxed = false;
  function syncFullBtn(): void {
    const on = document.fullscreenElement === stage || maxed;
    fullBtn.textContent = on ? 'Exit full screen' : 'Full screen';
    fullBtn.setAttribute('aria-pressed', String(on));
  }
  function setMaxed(on: boolean): void {
    maxed = on;
    stage.classList.toggle('tmr-max', on);
    document.documentElement.style.overflow = on ? 'hidden' : '';
    syncFullBtn();
  }
  function toggleFull(): void {
    if (maxed) return setMaxed(false);
    if (canFullscreen) {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      else void stage.requestFullscreen().catch(() => setMaxed(true));
    } else {
      setMaxed(true);
    }
  }
  fullBtn.addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', syncFullBtn);
  syncFullBtn();

  // ---------- Keyboard ----------
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable="true"], dialog[open]')) return;
    if (e.key === ' ') {
      const ownButton = !!t.closest('button') && root.contains(t);
      if (!ownButton && t.closest('a, button, summary, [role="button"]')) return;
      e.preventDefault();
      if (!e.repeat) primary();
      return;
    }
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === '+' || k === '=') addMinute();
    else if (k === 'r') reset();
    else if (k === 'f') toggleFull();
    else if (e.key === 'Escape') {
      if (phase === 'ringing') dismiss();
      else if (maxed) setMaxed(false);
    }
  });
  document.addEventListener('keyup', (e) => {
    const t = e.target as HTMLElement;
    if (e.key === ' ' && t.closest('button') && root.contains(t)) e.preventDefault();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    if (phase === 'running') {
      if (remaining() <= 0) finish();
      else paint();
    }
  });

  // ---------- Initial state: saved timer, then link, then last length ----------
  const fromLink = parseParams(location.search);
  let saved: SavedTimer | null = null;
  try {
    const raw = JSON.parse(localStorage.getItem(TIMER_KEY) ?? 'null') as SavedTimer | null;
    const okNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
    if (
      raw &&
      (raw.phase === 'running' || raw.phase === 'paused') &&
      okNum(raw.endEpoch) &&
      okNum(raw.remainingMs) &&
      okNum(raw.totalMs) &&
      Number.isInteger(raw.setSec) &&
      raw.setSec >= 1 &&
      raw.setSec <= MAX_SEC &&
      raw.totalMs <= (MAX_SEC + 60) * 1000 &&
      typeof raw.query === 'string'
    ) {
      saved = raw;
    }
  } catch {
    saved = null;
  }

  if (saved && (fromLink === null || saved.query === location.search)) {
    setSec = saved.setSec;
    totalMs = saved.totalMs;
    if (saved.phase === 'paused') {
      phase = 'paused';
      remainingMs = Math.min(saved.remainingMs, totalMs);
      status.textContent = 'Paused timer restored';
    } else {
      const left = saved.endEpoch - Date.now();
      if (left > 0) {
        remainingMs = Math.min(left, totalMs);
        status.textContent = 'Still running from before the page reloaded';
        run();
      } else {
        phase = 'done';
        finishedAt = saved.endEpoch;
        if (-left < 12 * 3600 * 1000) showNotice(`This ${describe(Math.round(totalMs / 1000))} timer finished at ${whenText(saved.endEpoch)} while the page was closed.`);
        else phase = 'idle';
        try {
          localStorage.removeItem(TIMER_KEY);
        } catch {
          /* ignore */
        }
      }
    }
  } else if (fromLink && 'sec' in fromLink) {
    setSec = fromLink.sec;
    totalMs = remainingMs = setSec * 1000;
    status.textContent = `Started a ${describe(setSec)} timer from the link`;
    run();
  } else if (fromLink && 'error' in fromLink) {
    showNotice(fromLink.error);
    totalMs = remainingMs = setSec * 1000;
  } else {
    totalMs = remainingMs = setSec * 1000;
  }

  writeInputs(setSec);
  for (const b of [startBtn, plusBtn, resetBtn, fullBtn, testBtn, ...presetBtns]) b.disabled = false;
  render();
}
