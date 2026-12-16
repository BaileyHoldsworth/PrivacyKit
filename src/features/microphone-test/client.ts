import { $ } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { copyText } from '../../lib/clipboard';
import { showToast } from '../../lib/toast';

const root = document.querySelector<HTMLElement>('[data-tool="microphone-test"]');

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

    // Walk the Segment's children until Info turns up (it precedes the clusters).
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
    const segSizeBytes = segSize.unknown
      ? head.slice(segSizeAt, segDataAt)
      : vint8(segSize.value + growth);

    return new Blob(
      [
        head.slice(0, segSizeAt),
        segSizeBytes,
        head.slice(segDataAt, infoAt),
        infoHeader,
        infoBody,
        duration,
        blob.slice(infoEnd),
      ],
      { type: blob.type }
    );
  } catch {
    return blob;
  }
}

if (root) {
  const deviceSel = $<HTMLSelectElement>('#mic-device', root)!;
  const ecBox = $<HTMLInputElement>('#mic-ec', root)!;
  const nsBox = $<HTMLInputElement>('#mic-ns', root)!;
  const agcBox = $<HTMLInputElement>('#mic-agc', root)!;
  const procHint = $('#mic-proc-hint', root)!;
  const startBtn = $<HTMLButtonElement>('#mic-start', root)!;
  const stopBtn = $<HTMLButtonElement>('#mic-stop', root)!;
  const errorEl = $('#mic-error', root)!;
  const clipBadge = $('#mic-clip', root)!;
  const canvas = $<HTMLCanvasElement>('#mic-wave', root)!;
  const idleEl = $('#mic-idle', root)!;
  const bar = root.querySelector<HTMLElement>('.mic-bar')!;
  const barPeak = $('#mic-bar-peak', root)!;
  const barRms = $('#mic-bar-rms', root)!;
  const barHold = $('#mic-bar-hold', root)!;
  const statusEl = $('#mic-status', root)!;
  const statPeak = $('#mic-stat-peak', root)!;
  const statRms = $('#mic-stat-rms', root)!;
  const statMax = $('#mic-stat-max', root)!;
  const statClips = $('#mic-stat-clips', root)!;
  const statRate = $('#mic-stat-rate', root)!;
  const statCh = $('#mic-stat-ch', root)!;
  const statBits = $('#mic-stat-bits', root)!;
  const statProc = $('#mic-stat-proc', root)!;
  const recBtn = $<HTMLButtonElement>('#mic-rec', root)!;
  const dlBtn = $<HTMLButtonElement>('#mic-dl', root)!;
  const copyBtn = $<HTMLButtonElement>('#mic-copy', root)!;
  const audioEl = $<HTMLAudioElement>('#mic-audio', root)!;
  const recStatus = $('#mic-rec-status', root)!;

  const media = navigator.mediaDevices as MediaDevices | undefined;
  const canCapture = !!media && typeof media.getUserMedia === 'function';
  const AudioCtx: typeof AudioContext | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  const canRecord = typeof window.MediaRecorder === 'function';

  // Meter range and behaviour.
  const FLOOR_DB = -60;
  const CLIP_LEVEL = 0.999; // a sample at full scale reads 0.0 dBFS
  const HOLD_MS = 1500;
  const HISTORY = 240; // columns in the scrolling view, about 4 s at 60 fps
  const RECORD_MS = 5000;

  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let analyser: AnalyserNode | null = null;
  let buf: Float32Array<ArrayBuffer> | null = null;
  let rafId = 0;
  let session = 0;
  let starting = false;

  const histPeak = new Float32Array(HISTORY).fill(-Infinity);
  const histRms = new Float32Array(HISTORY).fill(-Infinity);
  const histClip = new Uint8Array(HISTORY);
  let histHead = 0;

  let shownPeakDb = -Infinity;
  let holdDb = -Infinity;
  let holdAt = 0;
  let maxPeakDb = -Infinity;
  let clipEvents = 0;
  let lastClipAt = -Infinity;
  let lastFrameAt = 0;
  let lastTextAt = 0;
  let windowPeak = 0;
  let lastRmsDb = -Infinity;

  let recorder: MediaRecorder | null = null;
  let recChunks: Blob[] = [];
  let recStartedAt = 0;
  let recTimer = 0;
  let recCountdown = 0;
  let recBlob: Blob | null = null;
  let recUrl = '';

  let colours = { ink: '#222', faint: '#999', danger: '#c33', rule: '#ddd' };

  // ---------- Helpers ----------

  function setError(msg: string): void {
    errorEl.textContent = msg;
  }
  function setStatus(msg: string): void {
    statusEl.textContent = msg;
  }
  const toDb = (v: number): number => (v > 0 ? 20 * Math.log10(v) : -Infinity);
  const fmtDb = (db: number): string =>
    Number.isFinite(db) ? `${db >= 0.05 ? '+' : ''}${db.toFixed(1)} dBFS` : '-∞ dBFS';
  const frac = (db: number): number =>
    Number.isFinite(db) ? Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB)) : 0;

  function stamp(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  function readColours(): void {
    const cs = getComputedStyle(root!);
    const get = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
    colours = {
      ink: get('--text', '#222'),
      faint: get('--border-strong', '#999'),
      danger: get('--danger', '#c33'),
      rule: get('--border', '#ddd'),
    };
  }

  function explain(err: unknown): string {
    const name = (err as { name?: string })?.name ?? '';
    const message = String((err as { message?: string })?.message ?? '');
    switch (name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
      case 'SecurityError':
        if (/system/i.test(message)) {
          return 'Your operating system is keeping this browser away from the microphone. On a Mac go to System Settings > Privacy & Security > Microphone and switch your browser on; on Windows go to Settings > Privacy & security > Microphone. Restart the browser and press Start microphone again.';
        }
        if (/dismiss/i.test(message)) {
          return 'The permission prompt closed without an answer. Press Start microphone again and choose Allow.';
        }
        return 'Microphone access is blocked for this site. Use the microphone or site-settings icon in the address bar to allow it, then press Start microphone again.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No microphone was found. Plug one in (or connect a headset) and check it is not muted with a hardware switch, then press Start microphone again.';
      case 'OverconstrainedError':
        return 'The selected microphone is no longer available. Choose another from the list.';
      case 'NotReadableError':
      case 'TrackStartError':
      case 'AbortError':
        return 'The microphone is busy or the system would not start it. Close apps that may hold it exclusively (call apps, recording software, another browser tab), then press Start microphone again.';
      default:
        return `The microphone could not start${name ? ` (${name})` : ''}. Reload the page and try again.`;
    }
  }

  // ---------- Devices & capabilities ----------

  async function refreshDevices(): Promise<void> {
    if (!media || typeof media.enumerateDevices !== 'function') return;
    let devices: MediaDeviceInfo[];
    try {
      devices = await media.enumerateDevices();
    } catch {
      return;
    }
    const mics = devices.filter((d) => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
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
  const unsupported: string[] = [];
  const controllable: HTMLInputElement[] = [];
  for (const [box, key, label] of [
    [ecBox, 'echoCancellation', 'echo cancellation'],
    [nsBox, 'noiseSuppression', 'noise suppression'],
    [agcBox, 'autoGainControl', 'automatic gain'],
  ] as const) {
    if (canCapture && !supported[key]) {
      box.disabled = true;
      box.checked = false;
      unsupported.push(label);
    } else {
      controllable.push(box);
    }
  }
  if (unsupported.length) {
    procHint.textContent = `This browser does not let pages control ${unsupported.join(' or ')}, so ${
      unsupported.length > 1 ? 'those switches are' : 'that switch is'
    } disabled. The others restart the input when changed.`;
  }

  // ---------- Drawing ----------

  function sizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function drawScope(): void {
    const g = canvas.getContext('2d');
    if (!g) return;
    const w = canvas.width;
    const h = canvas.height;
    const mid = h / 2;
    g.clearRect(0, 0, w, h);
    g.fillStyle = colours.rule;
    g.fillRect(0, Math.floor(mid), w, 1);
    const colW = w / HISTORY;
    for (let i = 0; i < HISTORY; i++) {
      const idx = (histHead + i) % HISTORY;
      const x = Math.floor(i * colW);
      const cw = Math.max(1, Math.ceil(colW) - (colW > 3 ? 1 : 0));
      const pk = frac(histPeak[idx]!) * (mid - 2);
      const rm = frac(histRms[idx]!) * (mid - 2);
      if (pk > 0) {
        g.fillStyle = histClip[idx] ? colours.danger : colours.faint;
        g.fillRect(x, mid - pk, cw, pk * 2);
      }
      if (rm > 0) {
        g.fillStyle = histClip[idx] ? colours.danger : colours.ink;
        g.fillRect(x, mid - rm, cw, rm * 2);
      }
    }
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
    const rms = Math.sqrt(sumSq / buf.length);
    const peakDb = toDb(peak);
    const rmsDb = toDb(rms);
    const clipped = peak >= CLIP_LEVEL;

    // Bar ballistics: rise instantly, fall at 24 dB per second.
    const dt = lastFrameAt ? Math.min(0.25, (now - lastFrameAt) / 1000) : 0;
    lastFrameAt = now;
    shownPeakDb = Number.isFinite(shownPeakDb) ? Math.max(peakDb, shownPeakDb - 24 * dt) : peakDb;
    if (peakDb >= holdDb || now - holdAt > HOLD_MS) {
      holdDb = peakDb;
      holdAt = now;
    }
    if (peakDb > maxPeakDb) maxPeakDb = peakDb;
    if (clipped) {
      // One event per burst: a clip within 300 ms of the last joins it.
      if (now - lastClipAt > 300) {
        clipEvents++;
        setStatus(
          'Clipping: the signal reached 0 dBFS and the tops of the waveform were cut off. Move back from the microphone or turn its input level down in your system sound settings.'
        );
      }
      lastClipAt = now;
    }

    histPeak[histHead] = peakDb;
    histRms[histHead] = rmsDb;
    histClip[histHead] = clipped ? 1 : 0;
    histHead = (histHead + 1) % HISTORY;

    const clippingNow = now - lastClipAt < HOLD_MS;
    barPeak.style.transform = `scaleX(${frac(shownPeakDb)})`;
    barRms.style.transform = `scaleX(${frac(rmsDb)})`;
    barHold.style.left = `calc(${frac(holdDb) * 100}% - 2px)`;
    barHold.style.opacity = Number.isFinite(holdDb) && holdDb > FLOOR_DB ? '1' : '0';
    bar.classList.toggle('is-clipping', clippingNow);
    clipBadge.textContent = clippingNow ? 'Clipping' : 'No clipping';
    clipBadge.className = clippingNow ? 'badge badge-danger' : 'badge';

    // Text readouts change ten times a second so they stay legible.
    windowPeak = Math.max(windowPeak, peak);
    lastRmsDb = rmsDb;
    if (now - lastTextAt >= 100) {
      lastTextAt = now;
      statPeak.textContent = fmtDb(toDb(windowPeak));
      statRms.textContent = fmtDb(lastRmsDb);
      statMax.textContent = fmtDb(maxPeakDb);
      statClips.textContent = clipEvents === 0 ? 'None' : clipEvents === 1 ? '1 time' : `${clipEvents} times`;
      windowPeak = 0;
    }

    drawScope();
    rafId = requestAnimationFrame(tick);
  }

  // ---------- Start / stop ----------

  function resetMeter(): void {
    histPeak.fill(-Infinity);
    histRms.fill(-Infinity);
    histClip.fill(0);
    histHead = 0;
    shownPeakDb = -Infinity;
    holdDb = -Infinity;
    holdAt = 0;
    maxPeakDb = -Infinity;
    clipEvents = 0;
    lastClipAt = -Infinity;
    lastFrameAt = 0;
    lastTextAt = 0;
    windowPeak = 0;
    barPeak.style.transform = 'scaleX(0)';
    barRms.style.transform = 'scaleX(0)';
    barHold.style.opacity = '0';
    bar.classList.remove('is-clipping');
    clipBadge.textContent = 'No clipping';
    clipBadge.className = 'badge';
    for (const el of [statPeak, statRms, statMax, statClips, statRate, statBits, statCh, statProc]) el.textContent = '–';
    const g = canvas.getContext('2d');
    g?.clearRect(0, 0, canvas.width, canvas.height);
  }

  function setControls(): void {
    const running = !!stream;
    const recording = recorder?.state === 'recording';
    startBtn.disabled = running || starting || !canCapture;
    stopBtn.disabled = !running && !starting;
    recBtn.disabled = !running || recording || !canRecord;
    copyBtn.disabled = !running;
    dlBtn.disabled = !recBlob || recording;
    deviceSel.disabled = recording;
    for (const box of controllable) box.disabled = recording;
    idleEl.hidden = running;
  }

  function release(): void {
    cancelAnimationFrame(rafId);
    rafId = 0;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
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
  }

  function stopMic(message: string): void {
    session++;
    starting = false;
    release();
    resetMeter();
    setControls();
    setStatus(message);
  }

  function processingSummary(s: MediaTrackSettings): string {
    const known = [s.echoCancellation, s.noiseSuppression, s.autoGainControl].some((v) => typeof v === 'boolean');
    if (!known) return 'Not reported';
    const on: string[] = [];
    if (s.echoCancellation) on.push('echo');
    if (s.noiseSuppression) on.push('noise');
    if (s.autoGainControl) on.push('gain');
    return on.length ? on.join(', ') : 'None (raw)';
  }

  async function startMic(): Promise<void> {
    setError('');
    if (!canCapture || !AudioCtx) {
      setError('This page cannot reach a microphone here. It needs a secure (https) page in a browser with Web Audio support.');
      return;
    }
    const mine = ++session;
    release();
    resetMeter();
    starting = true;
    setControls();
    setStatus('Waiting for microphone permission…');

    // Create the audio graph inside the click so the browser lets it run.
    const audioCtx = new AudioCtx();
    void audioCtx.resume().catch(() => {});
    ctx = audioCtx;

    const constraints: MediaTrackConstraints = {};
    if (deviceSel.value) constraints.deviceId = { exact: deviceSel.value };
    if (supported.echoCancellation) constraints.echoCancellation = ecBox.checked;
    if (supported.noiseSuppression) constraints.noiseSuppression = nsBox.checked;
    if (supported.autoGainControl) constraints.autoGainControl = agcBox.checked;

    let s: MediaStream;
    try {
      s = await media!.getUserMedia({ audio: constraints, video: false });
    } catch (err) {
      if (mine !== session) return;
      starting = false;
      void audioCtx.close().catch(() => {});
      ctx = null;
      setControls();
      setStatus('The microphone is off.');
      setError(explain(err));
      if ((err as { name?: string })?.name === 'OverconstrainedError') {
        deviceSel.value = '';
        void refreshDevices();
      }
      return;
    }
    if (mine !== session) {
      for (const t of s.getTracks()) t.stop();
      void audioCtx.close().catch(() => {});
      return;
    }

    starting = false;
    stream = s;
    const track = s.getAudioTracks()[0];
    if (!track) {
      stopMic('The microphone is off.');
      setError('The browser returned no audio track. Try another microphone from the list.');
      return;
    }
    track.onended = () => {
      if (stream !== s) return;
      stopMic('The microphone is off.');
      setError('The microphone stopped sending audio. It may have been unplugged, muted by the system, or claimed by another app.');
    };

    if (audioCtx.state !== 'running') {
      try {
        await audioCtx.resume();
      } catch {
        /* reported below if it stays suspended */
      }
    }
    const source = audioCtx.createMediaStreamSource(s);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0;
    // Some engines only process nodes that reach the output, so route through
    // a muted gain. Nothing is audible: the gain is zero.
    const mute = audioCtx.createGain();
    mute.gain.value = 0;
    source.connect(analyser);
    analyser.connect(mute);
    mute.connect(audioCtx.destination);
    buf = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));

    const settings = track.getSettings();
    statRate.textContent = settings.sampleRate
      ? `${settings.sampleRate.toLocaleString('en-AU')} Hz`
      : `${audioCtx.sampleRate.toLocaleString('en-AU')} Hz*`;
    statBits.textContent = settings.sampleSize ? `${settings.sampleSize}-bit` : 'Not reported';
    statCh.textContent = settings.channelCount
      ? `${settings.channelCount} (${settings.channelCount === 1 ? 'mono' : settings.channelCount === 2 ? 'stereo' : 'multi'})`
      : 'Not reported';
    statProc.textContent = processingSummary(settings);

    readColours();
    sizeCanvas();
    setControls();
    rafId = requestAnimationFrame(tick);
    const name = track.label ? ` (${track.label})` : '';
    setStatus(
      audioCtx.state === 'running'
        ? `Listening${name}. Speak at your normal volume: speech usually peaks between -20 and -6 dBFS.`
        : `Listening${name}, but the browser paused audio processing. Click anywhere on the page to wake it.`
    );
    if (!settings.sampleRate) {
      statusEl.textContent += ' The sample rate marked * is the audio engine rate, because this browser does not report the microphone rate.';
    }
    void refreshDevices();
  }

  // ---------- Test recording ----------

  function pickMime(): string {
    if (!canRecord || typeof MediaRecorder.isTypeSupported !== 'function') return '';
    for (const t of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm']) {
      if (MediaRecorder.isTypeSupported(t)) return t;
    }
    return '';
  }

  function extFor(type: string): string {
    if (/ogg/i.test(type)) return 'ogg';
    if (/mp4|aac|m4a/i.test(type)) return 'm4a';
    return 'webm';
  }

  function formatLabel(type: string): string {
    const base = /ogg/i.test(type) ? 'Ogg' : /mp4/i.test(type) ? 'MP4 audio' : 'WebM';
    const codec = /opus/i.test(type) ? 'Opus' : /mp4a|aac/i.test(type) ? 'AAC' : '';
    return codec ? `${base} (${codec})` : base;
  }

  function startRecording(): void {
    if (!stream || recorder?.state === 'recording') return;
    const mime = pickMime();
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 128_000 } : undefined);
    } catch {
      recStatus.textContent = 'This browser could not start a recorder for the microphone.';
      return;
    }
    recorder = rec;
    recChunks = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recChunks.push(e.data);
    };
    rec.onerror = () => {
      recStatus.textContent = 'The recorder hit an error and stopped.';
    };
    rec.onstop = () => void finishRecording(rec, mime);
    rec.start();
    recStartedAt = performance.now();
    recTimer = window.setTimeout(() => {
      if (rec.state !== 'inactive') rec.stop();
    }, RECORD_MS);
    const update = () => {
      const left = Math.max(0, Math.ceil((RECORD_MS - (performance.now() - recStartedAt)) / 1000));
      recStatus.textContent = `Recording… ${left} s left. Say a sentence or two at your normal distance.`;
    };
    update();
    recCountdown = window.setInterval(update, 250);
    setControls();
  }

  async function finishRecording(rec: MediaRecorder, mime: string): Promise<void> {
    window.clearTimeout(recTimer);
    window.clearInterval(recCountdown);
    const elapsed = performance.now() - recStartedAt;
    const type = rec.mimeType || mime || 'audio/webm';
    const raw = new Blob(recChunks, { type });
    recChunks = [];
    if (recorder === rec) recorder = null;
    if (raw.size === 0) {
      recStatus.textContent = 'The recording came out empty. Start the microphone again and retry.';
      setControls();
      return;
    }
    const blob = await withWebmDuration(raw, elapsed);
    recBlob = blob;
    if (recUrl) URL.revokeObjectURL(recUrl);
    recUrl = URL.createObjectURL(blob);
    audioEl.src = recUrl;
    audioEl.hidden = false;
    recStatus.textContent = `Recorded ${(elapsed / 1000).toFixed(1)} s, ${formatBytes(blob.size)} as ${formatLabel(type)}. Press play to listen back; it has not left this tab.`;
    setControls();
  }

  // Some formats arrive without a known length; nudge the player to find it.
  audioEl.addEventListener('loadedmetadata', () => {
    if (audioEl.duration === Infinity) {
      audioEl.currentTime = 1e9;
      audioEl.addEventListener(
        'timeupdate',
        () => {
          audioEl.currentTime = 0;
        },
        { once: true }
      );
    }
  });

  // ---------- Wiring ----------

  startBtn.addEventListener('click', () => void startMic());
  stopBtn.addEventListener('click', () => {
    stopMic('Microphone stopped and released. The browser’s recording indicator should now disappear.');
    startBtn.focus();
  });
  recBtn.addEventListener('click', startRecording);
  dlBtn.addEventListener('click', () => {
    if (!recBlob) return;
    downloadBlob(recBlob, `mic-test-${stamp()}.${extFor(recBlob.type)}`);
  });
  copyBtn.addEventListener('click', () => {
    const track = stream?.getAudioTracks()[0];
    const lines = [
      `Microphone: ${track?.label || 'Default microphone'}`,
      `Sample rate: ${statRate.textContent}`,
      `Bit depth: ${statBits.textContent}`,
      `Channels: ${statCh.textContent}`,
      `Processing in effect: ${statProc.textContent}`,
      `Loudest peak: ${statMax.textContent}`,
      `Clipping: ${statClips.textContent}`,
      `Browser: ${navigator.userAgent}`,
    ];
    void copyText(lines.join('\n'));
  });

  const restartIfRunning = () => {
    if (stream && recorder?.state !== 'recording') void startMic();
  };
  deviceSel.addEventListener('change', restartIfRunning);
  for (const box of [ecBox, nsBox, agcBox]) box.addEventListener('change', restartIfRunning);

  if (media && typeof media.addEventListener === 'function') {
    media.addEventListener('devicechange', () => void refreshDevices());
  }

  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      sizeCanvas();
      if (stream) drawScope();
    }).observe(canvas);
  }
  new MutationObserver(() => {
    readColours();
    if (stream) drawScope();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (stream || starting)) {
      stopMic('Microphone released because you left this tab. Press Start microphone to listen again.');
    }
  });
  window.addEventListener('pagehide', () => {
    session++;
    release();
  });

  if (!canCapture || !AudioCtx) {
    setError('This page cannot reach a microphone here. It needs a secure (https) page in a browser with Web Audio support.');
  } else {
    void refreshDevices();
    try {
      void navigator.permissions
        ?.query({ name: 'microphone' as PermissionName })
        .then((p) => {
          const note = () => {
            if (p.state === 'denied' && !stream) {
              setStatus(
                'Microphone access is currently blocked for this site. Allow it from the address bar’s site settings, then press Start microphone.'
              );
            }
          };
          note();
          p.onchange = note;
        })
        .catch(() => {});
    } catch {
      /* No Permissions API entry for the microphone in this browser. */
    }
  }
  if (!canRecord) {
    recStatus.textContent = 'This browser cannot record audio from a web page, so the test recording is unavailable. The live meter still works.';
  }
  setControls();
}
