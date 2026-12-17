import { $ } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { showToast } from '../../lib/toast';

const root = document.querySelector<HTMLElement>('[data-tool="voice-recorder"]');

/**
 * MediaRecorder in Chrome and Firefox writes WebM without a Duration element,
 * so players show no length and seek badly. Insert one into Segment > Info.
 * Anything that doesn't match the expected layout is returned untouched.
 */
async function withWebmDuration(blob: Blob, durationMs: number): Promise<Blob> {
  if (!/webm/i.test(blob.type) || !(durationMs > 0)) return blob;
  try {
    const head = new Uint8Array(await blob.slice(0, Math.min(blob.size, 65536)).arrayBuffer());
    const readId = (p: number): { id: number; len: number } | null => {
      const b = head[p];
      if (b === undefined) return null;
      const len = b & 0x80 ? 1 : b & 0x40 ? 2 : b & 0x20 ? 3 : b & 0x10 ? 4 : 0;
      if (!len || p + len > head.length) return null;
      let id = 0;
      for (let i = 0; i < len; i++) id = id * 256 + head[p + i]!;
      return { id, len };
    };
    const readSize = (p: number): { value: number; len: number; unknown: boolean } | null => {
      const b = head[p];
      if (b === undefined || b === 0) return null;
      let len = 1;
      let mask = 0x80;
      while (!(b & mask)) {
        mask >>= 1;
        len++;
      }
      if (p + len > head.length) return null;
      let value = b & (mask - 1);
      let unknown = value === mask - 1;
      for (let i = 1; i < len; i++) {
        const byte = head[p + i]!;
        value = value * 256 + byte;
        if (byte !== 0xff) unknown = false;
      }
      return { value, len, unknown };
    };
    const vint8 = (n: number): Uint8Array<ArrayBuffer> => {
      const out = new Uint8Array(8);
      out[0] = 0x01;
      for (let i = 7; i >= 1; i--) {
        out[i] = n % 256;
        n = Math.floor(n / 256);
      }
      return out;
    };

    let p = 0;
    const ebml = readId(p);
    if (ebml?.id !== 0x1a45dfa3) return blob;
    const ebmlSize = readSize(p + ebml.len);
    if (!ebmlSize || ebmlSize.unknown) return blob;
    p += ebml.len + ebmlSize.len + ebmlSize.value;

    const seg = readId(p);
    if (seg?.id !== 0x18538067) return blob;
    const segSizeAt = p + seg.len;
    const segSize = readSize(segSizeAt);
    if (!segSize) return blob;
    const segDataAt = segSizeAt + segSize.len;

    p = segDataAt;
    let infoAt = -1;
    let infoDataAt = -1;
    let infoEnd = -1;
    while (p < head.length) {
      const el = readId(p);
      if (!el) return blob;
      const sz = readSize(p + el.len);
      if (!sz || sz.unknown) return blob;
      const dataAt = p + el.len + sz.len;
      if (el.id === 0x1549a966) {
        infoAt = p;
        infoDataAt = dataAt;
        infoEnd = dataAt + sz.value;
        break;
      }
      if (el.id === 0x1f43b675) return blob;
      p = dataAt + sz.value;
    }
    if (infoAt < 0 || infoEnd > head.length) return blob;

    let timecodeScale = 1_000_000;
    for (let q = infoDataAt; q < infoEnd; ) {
      const el = readId(q);
      if (!el) return blob;
      const sz = readSize(q + el.len);
      if (!sz || sz.unknown) return blob;
      const dataAt = q + el.len + sz.len;
      if (el.id === 0x4489) return blob; // already has a Duration
      if (el.id === 0x2ad7b1 && sz.value > 0 && sz.value <= 6) {
        let v = 0;
        for (let i = 0; i < sz.value; i++) v = v * 256 + head[dataAt + i]!;
        if (v > 0) timecodeScale = v;
      }
      q = dataAt + sz.value;
    }

    const infoBody = head.slice(infoDataAt, infoEnd);
    const duration = new Uint8Array(11);
    duration.set([0x44, 0x89, 0x88]);
    new DataView(duration.buffer).setFloat64(3, (durationMs * 1_000_000) / timecodeScale);
    const infoHeader = new Uint8Array([0x15, 0x49, 0xa9, 0x66, ...vint8(infoBody.length + 11)]);
    const growth = infoHeader.length + infoBody.length + 11 - (infoEnd - infoAt);
    const segSizeBytes = segSize.unknown ? head.slice(segSizeAt, segDataAt) : vint8(segSize.value + growth);

    return new Blob(
      [head.slice(0, segSizeAt), segSizeBytes, head.slice(segDataAt, infoAt), infoHeader, infoBody, duration, blob.slice(infoEnd)],
      { type: blob.type }
    );
  } catch {
    return blob;
  }
}

/** 16-bit PCM WAV from decoded audio, built in slices so no task runs long. */
async function encodeWav(audio: AudioBuffer): Promise<Blob> {
  const channels = Math.min(2, audio.numberOfChannels);
  const frames = audio.length;
  const dataBytes = frames * channels * 2;
  const out = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(out);
  const ascii = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * channels * 2, true); // byte rate
  view.setUint16(32, channels * 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, 'data');
  view.setUint32(40, dataBytes, true);

  const data: Float32Array[] = [];
  for (let c = 0; c < channels; c++) data.push(audio.getChannelData(c));
  const STEP = 131072;
  let o = 44;
  for (let start = 0; start < frames; start += STEP) {
    const end = Math.min(frames, start + STEP);
    for (let i = start; i < end; i++) {
      for (let c = 0; c < channels; c++) {
        let s = data[c]![i]!;
        s = s > 1 ? 1 : s < -1 ? -1 : s;
        view.setInt16(o, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
        o += 2;
      }
    }
    if (end < frames) await new Promise((r) => setTimeout(r, 0));
  }
  return new Blob([out], { type: 'audio/wav' });
}

if (root) {
  const deviceSel = $<HTMLSelectElement>('#vr-device', root)!;
  const qualitySel = $<HTMLSelectElement>('#vr-quality', root)!;
  const nsBox = $<HTMLInputElement>('#vr-ns', root)!;
  const ecBox = $<HTMLInputElement>('#vr-ec', root)!;
  const agcBox = $<HTMLInputElement>('#vr-agc', root)!;
  const deck = root.querySelector<HTMLElement>('.vr-deck')!;
  const clockEl = $('#vr-clock', root)!;
  const tenthsEl = $('#vr-clock-tenths', root)!;
  const bar = root.querySelector<HTMLElement>('.vr-bar')!;
  const barPeak = $('#vr-bar-peak', root)!;
  const barRms = $('#vr-bar-rms', root)!;
  const barHold = $('#vr-bar-hold', root)!;
  const recordBtn = $<HTMLButtonElement>('#vr-record', root)!;
  const pauseBtn = $<HTMLButtonElement>('#vr-pause', root)!;
  const stopBtn = $<HTMLButtonElement>('#vr-stop', root)!;
  const monitorBtn = $<HTMLButtonElement>('#vr-monitor', root)!;
  const errorEl = $('#vr-error', root)!;
  const statusEl = $('#vr-status', root)!;
  const clearBtn = $<HTMLButtonElement>('#vr-clear', root)!;
  const emptyEl = $('#vr-empty', root)!;
  const list = $<HTMLOListElement>('#vr-takes', root)!;
  const announce = $('#vr-announce', root)!;

  const media = navigator.mediaDevices as MediaDevices | undefined;
  const canCapture = !!media && typeof media.getUserMedia === 'function';
  const canRecord = typeof window.MediaRecorder === 'function';
  const w = window as unknown as {
    webkitAudioContext?: typeof AudioContext;
    webkitOfflineAudioContext?: typeof OfflineAudioContext;
  };
  const AudioCtx: typeof AudioContext | undefined = window.AudioContext ?? w.webkitAudioContext;
  const OfflineCtx: typeof OfflineAudioContext | undefined = window.OfflineAudioContext ?? w.webkitOfflineAudioContext;

  const FLOOR_DB = -60;
  const CLIP_LEVEL = 0.999;
  const HOLD_MS = 1500;
  const WAV_MAX_MS = 30 * 60 * 1000;

  type Mode = 'off' | 'opening' | 'monitor' | 'recording' | 'paused' | 'finishing';
  let mode: Mode = 'off';
  let session = 0;
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let buf: Float32Array<ArrayBuffer> | null = null;
  let rafId = 0;
  let trackRate = 0;

  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let mimeInUse = '';
  let activeMs = 0;
  let segStart = 0;
  let keepOpenAfter = false;
  let clockTimer = 0;
  let endedByDevice = false;

  let shownPeakDb = -Infinity;
  let holdDb = -Infinity;
  let holdAt = 0;
  let lastClipAt = -Infinity;
  let lastFrameAt = 0;

  interface Take {
    id: number;
    name: string;
    blob: Blob;
    url: string;
    type: string;
    durationMs: number;
    sampleRate: number;
    downloaded: boolean;
    li: HTMLLIElement;
  }
  const takes: Take[] = [];
  let takeCounter = 0;

  // ---------- Helpers ----------

  const setError = (msg: string) => {
    errorEl.textContent = msg;
  };
  const setStatus = (msg: string) => {
    statusEl.textContent = msg;
  };
  const toDb = (v: number): number => (v > 0 ? 20 * Math.log10(v) : -Infinity);
  const frac = (db: number): number =>
    Number.isFinite(db) ? Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB)) : 0;

  function clock(ms: number, tenths = true): string {
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    const base = h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    return tenths ? `${base}.${Math.floor((ms % 1000) / 100)}` : base;
  }

  function formatLabel(type: string): string {
    const base = /ogg/i.test(type) ? 'Ogg' : /mp4|aac/i.test(type) ? 'M4A' : 'WebM';
    const codec = /opus/i.test(type) ? 'Opus' : /mp4a|aac/i.test(type) ? 'AAC' : /mp4/i.test(type) ? 'AAC' : 'Opus';
    return `${base} (${codec})`;
  }

  function extFor(type: string): string {
    if (/ogg/i.test(type)) return 'ogg';
    if (/mp4|aac|m4a/i.test(type)) return 'm4a';
    return 'webm';
  }

  function safeName(name: string): string {
    const cleaned = name
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^\.+/, '')
      .slice(0, 80);
    return cleaned || 'voice-recording';
  }

  function pickMime(): string {
    if (!canRecord || typeof MediaRecorder.isTypeSupported !== 'function') return '';
    for (const t of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm']) {
      if (MediaRecorder.isTypeSupported(t)) return t;
    }
    return '';
  }

  function explain(err: unknown): string {
    const name = (err as { name?: string })?.name ?? '';
    const message = String((err as { message?: string })?.message ?? '');
    switch (name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
      case 'SecurityError':
        if (/system/i.test(message)) {
          return 'Your operating system is blocking this browser from the microphone. On a Mac open System Settings > Privacy & Security > Microphone and switch your browser on; on Windows open Settings > Privacy & security > Microphone. Then restart the browser and try again.';
        }
        if (/dismiss/i.test(message)) {
          return 'The permission prompt closed without an answer. Press Start recording again and choose Allow.';
        }
        return 'Microphone access is blocked for this site, so nothing can be recorded. Allow it from the microphone or site-settings icon in the address bar, then press Start recording again.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No microphone was found. Connect one (a headset or USB microphone works), make sure it is not muted with a hardware switch, then try again.';
      case 'OverconstrainedError':
        return 'The chosen microphone is no longer connected. Pick another one from the list.';
      case 'NotReadableError':
      case 'TrackStartError':
      case 'AbortError':
        return 'The microphone is in use or the system would not start it. Close call apps, other recorders or another tab using it, then try again.';
      default:
        return `The microphone could not start${name ? ` (${name})` : ''}. Reload the page and try again.`;
    }
  }

  // ---------- Devices ----------

  async function refreshDevices(): Promise<void> {
    if (!media || typeof media.enumerateDevices !== 'function') return;
    let devices: MediaDeviceInfo[];
    try {
      devices = await media.enumerateDevices();
    } catch {
      return;
    }
    const mics = devices.filter(
      (d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications'
    );
    const previous = deviceSel.value;
    const opts = [new Option('Default microphone', '')];
    mics.forEach((d, i) => opts.push(new Option(d.label || `Microphone ${i + 1}`, d.deviceId)));
    deviceSel.replaceChildren(...opts);
    const active = stream?.getAudioTracks()[0]?.getSettings().deviceId;
    const want = previous || active || '';
    if (want && mics.some((d) => d.deviceId === want)) deviceSel.value = want;
  }

  const supported: MediaTrackSupportedConstraints =
    media && typeof media.getSupportedConstraints === 'function' ? media.getSupportedConstraints() : {};

  // ---------- Meter ----------

  function resetMeter(): void {
    shownPeakDb = -Infinity;
    holdDb = -Infinity;
    holdAt = 0;
    lastClipAt = -Infinity;
    lastFrameAt = 0;
    barPeak.style.transform = 'scaleX(0)';
    barRms.style.transform = 'scaleX(0)';
    barHold.style.opacity = '0';
    bar.classList.remove('is-clipping');
  }

  function tick(now: number): void {
    if (!analyser || !buf) return;
    analyser.getFloatTimeDomainData(buf);
    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i]!;
      const a = v < 0 ? -v : v;
      if (a > peak) peak = a;
      sumSq += v * v;
    }
    const peakDb = toDb(peak);
    const rmsDb = toDb(Math.sqrt(sumSq / buf.length));
    const dt = lastFrameAt ? Math.min(0.25, (now - lastFrameAt) / 1000) : 0;
    lastFrameAt = now;
    shownPeakDb = Number.isFinite(shownPeakDb) ? Math.max(peakDb, shownPeakDb - 24 * dt) : peakDb;
    if (peakDb >= holdDb || now - holdAt > HOLD_MS) {
      holdDb = peakDb;
      holdAt = now;
    }
    if (peak >= CLIP_LEVEL) lastClipAt = now;
    barPeak.style.transform = `scaleX(${frac(shownPeakDb)})`;
    barRms.style.transform = `scaleX(${frac(rmsDb)})`;
    barHold.style.left = `calc(${frac(holdDb) * 100}% - 2px)`;
    barHold.style.opacity = Number.isFinite(holdDb) && holdDb > FLOOR_DB ? '1' : '0';
    bar.classList.toggle('is-clipping', now - lastClipAt < HOLD_MS);
    rafId = requestAnimationFrame(tick);
  }

  // ---------- Clock ----------

  function elapsed(): number {
    return activeMs + (mode === 'recording' && segStart ? performance.now() - segStart : 0);
  }

  function paintClock(ms: number): void {
    const text = clock(ms);
    const dot = text.lastIndexOf('.');
    clockEl.textContent = text.slice(0, dot);
    tenthsEl.textContent = text.slice(dot);
  }

  // ---------- Controls ----------

  function setControls(): void {
    const live = mode === 'recording' || mode === 'paused';
    const busy = mode === 'opening' || mode === 'finishing';
    recordBtn.disabled = !canCapture || !canRecord || live || busy;
    pauseBtn.disabled = mode !== 'recording' && mode !== 'paused';
    pauseBtn.textContent = mode === 'paused' ? 'Resume' : 'Pause';
    stopBtn.disabled = !live;
    monitorBtn.disabled = !canCapture || live || busy;
    monitorBtn.textContent = mode === 'monitor' ? 'Turn microphone off' : 'Check level first';
    deviceSel.disabled = live || busy;
    qualitySel.disabled = live || busy;
    for (const box of [nsBox, ecBox, agcBox]) box.disabled = live || busy || (box.dataset.unsupported === '1');
    deck.classList.toggle('is-recording', mode === 'recording');
    deck.classList.toggle('is-paused', mode === 'paused');
    clearBtn.disabled = takes.length === 0;
    emptyEl.hidden = takes.length > 0;
  }

  for (const [box, key] of [
    [nsBox, 'noiseSuppression'],
    [ecBox, 'echoCancellation'],
    [agcBox, 'autoGainControl'],
  ] as const) {
    if (canCapture && !supported[key]) {
      box.checked = false;
      box.dataset.unsupported = '1';
    }
  }

  // ---------- Microphone ----------

  function release(): void {
    cancelAnimationFrame(rafId);
    rafId = 0;
    if (stream) {
      for (const t of stream.getTracks()) {
        t.onended = null;
        t.stop();
      }
    }
    stream = null;
    analyser = null;
    buf = null;
    if (ctx) {
      void ctx.close().catch(() => {});
      ctx = null;
    }
    resetMeter();
  }

  async function openMic(): Promise<boolean> {
    setError('');
    if (!canCapture || !AudioCtx) {
      setError('This page cannot reach a microphone here. Recording needs a secure (https) page in a browser with Web Audio support.');
      return false;
    }
    const mine = ++session;
    release();
    mode = 'opening';
    setControls();
    setStatus('Waiting for microphone permission…');

    // Build the audio graph inside the click so autoplay rules let it run.
    const audioCtx = new AudioCtx();
    void audioCtx.resume().catch(() => {});
    ctx = audioCtx;

    const constraints: MediaTrackConstraints = {};
    if (deviceSel.value) constraints.deviceId = { exact: deviceSel.value };
    if (supported.noiseSuppression) constraints.noiseSuppression = nsBox.checked;
    if (supported.echoCancellation) constraints.echoCancellation = ecBox.checked;
    if (supported.autoGainControl) constraints.autoGainControl = agcBox.checked;

    let s: MediaStream;
    try {
      s = await media!.getUserMedia({ audio: constraints, video: false });
    } catch (err) {
      if (mine !== session) return false;
      void audioCtx.close().catch(() => {});
      ctx = null;
      mode = 'off';
      setControls();
      setStatus('The microphone is off.');
      setError(explain(err));
      if ((err as { name?: string })?.name === 'OverconstrainedError') {
        deviceSel.value = '';
        void refreshDevices();
      }
      return false;
    }
    if (mine !== session) {
      for (const t of s.getTracks()) t.stop();
      void audioCtx.close().catch(() => {});
      return false;
    }
    const track = s.getAudioTracks()[0];
    if (!track) {
      for (const t of s.getTracks()) t.stop();
      void audioCtx.close().catch(() => {});
      ctx = null;
      mode = 'off';
      setControls();
      setError('The browser returned no audio track. Pick another microphone from the list.');
      return false;
    }
    stream = s;
    track.onended = () => {
      if (stream !== s) return;
      if (recorder && recorder.state !== 'inactive') {
        endedByDevice = true;
        keepOpenAfter = false;
        stopRecording();
      } else {
        release();
        mode = 'off';
        setControls();
      }
      setError('The microphone stopped sending audio. It may have been unplugged, muted by the system, or taken by another app.');
    };
    if (audioCtx.state !== 'running') {
      try {
        await audioCtx.resume();
      } catch {
        /* the meter stays still; recording is unaffected */
      }
    }
    const source = audioCtx.createMediaStreamSource(s);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0;
    const mute = audioCtx.createGain();
    mute.gain.value = 0;
    source.connect(analyser);
    analyser.connect(mute);
    mute.connect(audioCtx.destination);
    buf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
    trackRate = track.getSettings().sampleRate || audioCtx.sampleRate || 48000;
    rafId = requestAnimationFrame(tick);
    void refreshDevices();
    return true;
  }

  function micName(): string {
    const label = stream?.getAudioTracks()[0]?.label;
    return label ? ` (${label})` : '';
  }

  async function toggleMonitor(): Promise<void> {
    if (mode === 'monitor') {
      session++;
      release();
      mode = 'off';
      setControls();
      setStatus('Microphone turned off. The browser’s recording indicator should go away.');
      return;
    }
    if (mode !== 'off') return;
    if (await openMic()) {
      mode = 'monitor';
      setControls();
      setStatus(
        `Listening${micName()}, not recording. Speak at your normal distance: the solid bar should reach roughly -30 to -15 dBFS and stay out of the red.`
      );
    }
  }

  // ---------- Recording ----------

  function startRecorder(): void {
    if (!stream) return;
    const mime = pickMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, {
        ...(mime ? { mimeType: mime } : {}),
        audioBitsPerSecond: Number(qualitySel.value) || 128_000,
      });
    } catch {
      setError('This browser could not start a recorder for the microphone.');
      release();
      mode = 'off';
      setControls();
      return;
    }
    recorder = rec;
    mimeInUse = mime;
    chunks = [];
    activeMs = 0;
    endedByDevice = false;
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    rec.onerror = () => {
      setError('The recorder reported an error and stopped. Anything captured up to that point is kept as a take.');
      stopRecording();
    };
    rec.onstop = () => void finishTake(rec);
    rec.start(1000);
    segStart = performance.now();
    mode = 'recording';
    window.clearInterval(clockTimer);
    clockTimer = window.setInterval(() => paintClock(elapsed()), 100);
    paintClock(0);
    setControls();
    setStatus(`Recording${micName()}. Pause holds the take; Stop saves it to the list below.`);
    stopBtn.focus();
  }

  async function startRecording(): Promise<void> {
    if (!canRecord) return;
    if (mode === 'monitor' && stream) {
      keepOpenAfter = true;
      startRecorder();
      return;
    }
    if (mode !== 'off') return;
    keepOpenAfter = false;
    if (await openMic()) startRecorder();
  }

  function togglePause(): void {
    const rec = recorder;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      if (segStart) activeMs += performance.now() - segStart;
      segStart = 0;
      mode = 'paused';
      setStatus('Paused. Nothing is added to the take until you press Resume.');
    } else if (rec.state === 'paused') {
      rec.resume();
      segStart = performance.now();
      mode = 'recording';
      setStatus('Recording again.');
    }
    paintClock(elapsed());
    setControls();
  }

  function stopRecording(): void {
    const rec = recorder;
    if (!rec || rec.state === 'inactive') return;
    if (segStart) activeMs += performance.now() - segStart;
    segStart = 0;
    window.clearInterval(clockTimer);
    paintClock(activeMs);
    mode = 'finishing';
    setControls();
    setStatus('Saving the take…');
    try {
      rec.stop();
    } catch {
      void finishTake(rec);
    }
  }

  async function finishTake(rec: MediaRecorder): Promise<void> {
    if (recorder !== rec) return;
    recorder = null;
    window.clearInterval(clockTimer);
    if (segStart) activeMs += performance.now() - segStart;
    segStart = 0;
    paintClock(activeMs);
    const type = rec.mimeType || mimeInUse || 'audio/webm';
    const raw = new Blob(chunks, { type });
    chunks = [];
    const durationMs = activeMs;
    const rate = trackRate;

    if (keepOpenAfter && stream) {
      mode = 'monitor';
    } else {
      session++;
      release();
      mode = 'off';
    }
    setControls();

    if (raw.size === 0) {
      setStatus('The take came out empty, so nothing was added. Try recording again.');
      return;
    }
    const blob = await withWebmDuration(raw, durationMs);
    addTake(blob, type, durationMs, rate);
    const n = takes[takes.length - 1]!;
    setStatus(
      `${n.name} saved: ${clock(durationMs)} long, ${formatBytes(blob.size)}. ${
        mode === 'monitor' ? 'The microphone is still open for level checks.' : 'The microphone has been released.'
      }${endedByDevice ? ' The recording stopped because the microphone went away.' : ''}`
    );
  }

  // ---------- Takes ----------

  function addTake(blob: Blob, type: string, durationMs: number, sampleRate: number): void {
    takeCounter++;
    const id = takeCounter;
    const url = URL.createObjectURL(blob);
    const li = document.createElement('li');
    li.className = 'vr-take';

    const head = document.createElement('div');
    head.className = 'vr-take-head';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'pane vr-take-name';
    nameInput.value = `Take ${id}`;
    nameInput.spellcheck = false;
    nameInput.autocomplete = 'off';
    nameInput.maxLength = 80;
    nameInput.setAttribute('aria-label', `Name of take ${id}`);
    const meta = document.createElement('span');
    meta.className = 'vr-take-meta';
    meta.textContent = `${clock(durationMs)} · ${formatBytes(blob.size)} · ${formatLabel(type)}`;
    head.append(nameInput, meta);

    const audio = document.createElement('audio');
    audio.controls = true;
    audio.preload = 'metadata';
    audio.src = url;
    audio.setAttribute('aria-label', `Play take ${id}`);
    // Some formats arrive without a known length; nudge the player to find it.
    audio.addEventListener('loadedmetadata', () => {
      if (audio.duration === Infinity) {
        audio.currentTime = 1e9;
        audio.addEventListener(
          'timeupdate',
          () => {
            audio.currentTime = 0;
          },
          { once: true }
        );
      }
    });

    const actions = document.createElement('div');
    actions.className = 'action-row';
    const dlNative = document.createElement('button');
    dlNative.type = 'button';
    dlNative.className = 'btn btn-sm';
    dlNative.textContent = `Download .${extFor(type)}`;
    const dlWav = document.createElement('button');
    dlWav.type = 'button';
    dlWav.className = 'btn btn-sm';
    dlWav.textContent = 'Download WAV';
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn btn-ghost btn-sm';
    del.textContent = 'Delete';
    actions.append(dlNative, dlWav, del);

    const note = document.createElement('p');
    note.className = 'field-hint vr-take-note';
    note.setAttribute('aria-live', 'polite');

    li.append(head, audio, actions, note);

    const take: Take = { id, name: nameInput.value, blob, url, type, durationMs, sampleRate, downloaded: false, li };
    takes.push(take);
    list.prepend(li);

    if (!OfflineCtx) {
      dlWav.disabled = true;
      note.textContent = 'WAV export needs Web Audio decoding, which this browser lacks. The native file still downloads.';
    } else if (durationMs > WAV_MAX_MS) {
      dlWav.disabled = true;
      note.textContent = 'WAV export is limited to takes under 30 minutes, because decoding a longer one can exhaust the tab’s memory. Download the native file instead.';
    }

    nameInput.addEventListener('input', () => {
      take.name = nameInput.value.trim() || `Take ${id}`;
    });
    nameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') nameInput.blur();
    });

    dlNative.addEventListener('click', () => {
      const file = `${safeName(take.name)}.${extFor(type)}`;
      downloadBlob(blob, file);
      take.downloaded = true;
      showToast(`Saved ${file}`);
    });

    dlWav.addEventListener('click', () => void exportWav(take, dlWav, note));

    let armed = 0;
    del.addEventListener('click', () => {
      if (!take.downloaded && !armed) {
        del.textContent = 'Confirm delete';
        note.textContent = 'This take has not been downloaded. Press Confirm delete to remove it for good.';
        armed = window.setTimeout(() => {
          armed = 0;
          del.textContent = 'Delete';
          if (note.textContent?.startsWith('This take has not')) note.textContent = '';
        }, 4000);
        return;
      }
      window.clearTimeout(armed);
      removeTake(take);
    });

    setControls();
    announce.textContent = `${take.name} added to the list.`;
  }

  async function exportWav(take: Take, btn: HTMLButtonElement, note: HTMLElement): Promise<void> {
    if (!OfflineCtx) return;
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Converting…';
    note.textContent = '';
    try {
      const bytes = await take.blob.arrayBuffer();
      const rate = Math.min(96000, Math.max(8000, Math.round(take.sampleRate || 48000)));
      const off = new OfflineCtx(1, 1, rate);
      const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
        const p = off.decodeAudioData(bytes, resolve, reject) as Promise<AudioBuffer> | undefined;
        if (p && typeof p.then === 'function') p.then(resolve, reject);
      });
      const wav = await encodeWav(decoded);
      const file = `${safeName(take.name)}.wav`;
      downloadBlob(wav, file);
      take.downloaded = true;
      const ch = Math.min(2, decoded.numberOfChannels);
      note.textContent = `WAV saved: ${decoded.sampleRate.toLocaleString('en-AU')} Hz, 16-bit, ${ch === 1 ? 'mono' : 'stereo'}, ${formatBytes(wav.size)}.`;
      showToast(`Saved ${file}`);
    } catch {
      note.textContent = 'This browser could not decode the take for WAV export. The native download still works.';
    } finally {
      btn.textContent = label;
      btn.disabled = false;
    }
  }

  function removeTake(take: Take): void {
    const i = takes.indexOf(take);
    if (i >= 0) takes.splice(i, 1);
    URL.revokeObjectURL(take.url);
    const next = (take.li.nextElementSibling ?? take.li.previousElementSibling) as HTMLElement | null;
    take.li.remove();
    setControls();
    announce.textContent = `${take.name} deleted.`;
    const focusTarget = next?.querySelector<HTMLElement>('.vr-take-name');
    (focusTarget ?? recordBtn).focus();
  }

  let clearArmed = 0;
  clearBtn.addEventListener('click', () => {
    const unsaved = takes.some((t) => !t.downloaded);
    if (unsaved && !clearArmed) {
      clearBtn.textContent = 'Confirm delete all';
      setStatus('Some takes have not been downloaded. Press Confirm delete all to remove every take.');
      clearArmed = window.setTimeout(() => {
        clearArmed = 0;
        clearBtn.textContent = 'Delete all';
      }, 4000);
      return;
    }
    window.clearTimeout(clearArmed);
    clearArmed = 0;
    clearBtn.textContent = 'Delete all';
    for (const t of takes.splice(0)) {
      URL.revokeObjectURL(t.url);
      t.li.remove();
    }
    setControls();
    setStatus('All takes deleted. Nothing from this session remains in memory.');
    recordBtn.focus();
  });

  // ---------- Wiring ----------

  recordBtn.addEventListener('click', () => void startRecording());
  pauseBtn.addEventListener('click', togglePause);
  stopBtn.addEventListener('click', () => {
    stopRecording();
    recordBtn.focus();
  });
  monitorBtn.addEventListener('click', () => void toggleMonitor());

  const reopenIfMonitoring = () => {
    if (mode === 'monitor') {
      mode = 'off';
      void toggleMonitor();
    }
  };
  deviceSel.addEventListener('change', reopenIfMonitoring);
  for (const box of [nsBox, ecBox, agcBox]) box.addEventListener('change', reopenIfMonitoring);

  if (media && typeof media.addEventListener === 'function') {
    media.addEventListener('devicechange', () => void refreshDevices());
  }

  window.addEventListener('beforeunload', (e) => {
    if (mode === 'recording' || mode === 'paused' || takes.some((t) => !t.downloaded)) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  window.addEventListener('pagehide', () => {
    session++;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        /* the page is going away regardless */
      }
    }
    release();
  });

  if (!canCapture || !AudioCtx) {
    setError('This page cannot reach a microphone here. Recording needs a secure (https) page in a browser with Web Audio support.');
  } else if (!canRecord) {
    setError('This browser can open the microphone but has no MediaRecorder, so it cannot save a recording. The level check still works.');
  } else {
    void refreshDevices();
    try {
      void navigator.permissions
        ?.query({ name: 'microphone' as PermissionName })
        .then((p) => {
          const note = () => {
            if (p.state === 'denied' && mode === 'off') {
              setError(
                'Microphone access is blocked for this site. Allow it from the site settings in the address bar, then press Start recording.'
              );
            } else if (p.state !== 'denied' && /blocked for this site/.test(errorEl.textContent ?? '')) {
              setError('');
            }
          };
          note();
          p.onchange = note;
        })
        .catch(() => {});
    } catch {
      /* No Permissions API entry for the microphone here. */
    }
  }
  setControls();
}
