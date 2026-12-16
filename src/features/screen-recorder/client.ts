import { $ } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { formatBytes } from '../../lib/bytes';
import { showToast } from '../../lib/toast';

const root = document.querySelector<HTMLElement>('[data-tool="screen-recorder"]');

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
  const supportEl = $('#rec-support', root)!;
  const formatSel = $<HTMLSelectElement>('#rec-format', root)!;
  const qualitySel = $<HTMLSelectElement>('#rec-quality', root)!;
  const fpsSel = $<HTMLSelectElement>('#rec-fps', root)!;
  const sysBox = $<HTMLInputElement>('#rec-sys-audio', root)!;
  const micBox = $<HTMLInputElement>('#rec-mic', root)!;
  const startBtn = $<HTMLButtonElement>('#rec-start', root)!;
  const pauseBtn = $<HTMLButtonElement>('#rec-pause', root)!;
  const stopBtn = $<HTMLButtonElement>('#rec-stop', root)!;
  const errorEl = $('#rec-error', root)!;
  const badge = $('#rec-badge', root)!;
  const statTime = $('#rec-stat-time', root)!;
  const statSize = $('#rec-stat-size', root)!;
  const statSource = $('#rec-stat-source', root)!;
  const statSourceLabel = $('#rec-stat-source-label', root)!;
  const statFormat = $('#rec-stat-format', root)!;
  const statusEl = $('#rec-status', root)!;
  const resultBox = $('#rec-result', root)!;
  const downloadBtn = $<HTMLButtonElement>('#rec-download', root)!;
  const discardBtn = $<HTMLButtonElement>('#rec-discard', root)!;
  const video = $<HTMLVideoElement>('#rec-video', root)!;
  const resultMeta = $('#rec-result-meta', root)!;

  const media = navigator.mediaDevices as MediaDevices | undefined;
  const canShare = !!media && typeof media.getDisplayMedia === 'function';
  const canRecord = typeof window.MediaRecorder === 'function';
  const canTest = canRecord && typeof MediaRecorder.isTypeSupported === 'function';
  const AudioCtx: typeof AudioContext | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  interface Format {
    label: string;
    withAudio: string[];
    videoOnly: string[];
  }
  const FORMATS: Record<string, Format> = {
    'webm-vp9': {
      label: 'WebM, VP9',
      withAudio: ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp9'],
      videoOnly: ['video/webm;codecs=vp9'],
    },
    'webm-vp8': {
      label: 'WebM, VP8',
      withAudio: ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm'],
      videoOnly: ['video/webm;codecs=vp8', 'video/webm'],
    },
    'mp4-h264': {
      label: 'MP4, H.264',
      withAudio: ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4'],
      videoOnly: ['video/mp4;codecs=avc1', 'video/mp4'],
    },
  };
  const LARGE_BYTES = 1024 * 1024 * 1024;

  let session = 0;
  let displayStream: MediaStream | null = null;
  let micStream: MediaStream | null = null;
  let mixCtx: AudioContext | null = null;
  let mixTrack: MediaStreamTrack | null = null;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let bytes = 0;
  let activeMs = 0;
  let segmentStart = 0;
  let tickTimer = 0;
  let warnedLarge = false;
  let endedByBrowser = false;
  let mimeInUse = '';
  let noFormats = false;
  let finishing = false;

  let resultBlob: Blob | null = null;
  let resultUrl = '';
  let resultName = '';
  let downloaded = true;

  // ---------- Helpers ----------

  function setError(msg: string): void {
    errorEl.textContent = msg;
  }
  function setStatus(msg: string): void {
    statusEl.textContent = msg;
  }

  function clock(ms: number): string {
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  }

  function stamp(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  function supportedMime(list: string[]): string {
    if (!canTest) return '';
    return list.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
  }

  function extFor(type: string): string {
    if (/mp4/i.test(type)) return 'mp4';
    if (/matroska/i.test(type)) return 'mkv';
    return 'webm';
  }

  /** "WebM VP9 + Opus"; `short` drops the audio codec for the narrow stat. */
  function describeMime(type: string, short = false): string {
    const container = /mp4/i.test(type) ? 'MP4' : /matroska/i.test(type) ? 'MKV' : 'WebM';
    const v = /vp9/i.test(type) ? 'VP9' : /vp8/i.test(type) ? 'VP8' : /avc1|h264/i.test(type) ? 'H.264' : /av01|av1/i.test(type) ? 'AV1' : '';
    const a = short ? '' : /opus/i.test(type) ? 'Opus' : /mp4a|aac/i.test(type) ? 'AAC' : '';
    return [container, [v, a].filter(Boolean).join(' + ')].filter(Boolean).join(' ');
  }

  function showSource(track: MediaStreamTrack | undefined): void {
    if (!track) {
      statSourceLabel.textContent = 'Capturing';
      statSource.textContent = '–';
      return;
    }
    const s = track.getSettings() as MediaTrackSettings & { displaySurface?: string };
    const kind =
      s.displaySurface === 'monitor' ? 'screen' : s.displaySurface === 'window' ? 'window' : s.displaySurface === 'browser' ? 'tab' : '';
    statSourceLabel.textContent = kind ? `Capturing a ${kind}` : 'Capturing';
    statSource.textContent = s.width && s.height ? `${s.width} × ${s.height}` : 'Shared';
  }

  function explainShare(err: unknown): { msg: string; isError: boolean } {
    const name = (err as { name?: string })?.name ?? '';
    const message = String((err as { message?: string })?.message ?? '');
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      if (/system/i.test(message)) {
        return {
          isError: true,
          msg: 'Your operating system is not letting this browser record the screen. On a Mac open System Settings > Privacy & Security > Screen & System Audio Recording, switch your browser on, then quit and reopen it.',
        };
      }
      return { isError: false, msg: 'Sharing was cancelled, so nothing is recording. Press Start recording when you are ready.' };
    }
    if (name === 'NotReadableError' || name === 'AbortError') {
      return {
        isError: true,
        msg: 'The browser could not start capturing that source. Try sharing a different screen, window or tab.',
      };
    }
    if (name === 'NotSupportedError' || name === 'TypeError') {
      return { isError: true, msg: 'This browser rejected the capture request. A current desktop browser is needed.' };
    }
    return { isError: true, msg: `Screen capture could not start${name ? ` (${name})` : ''}.` };
  }

  // ---------- Formats available in this browser ----------

  function syncFormats(): void {
    let firstOk = '';
    for (const opt of Array.from(formatSel.options)) {
      const f = FORMATS[opt.value];
      const ok = !!f && (!canTest || !!supportedMime(f.videoOnly));
      opt.disabled = !ok;
      if (ok && !firstOk) firstOk = opt.value;
    }
    if (formatSel.selectedOptions[0]?.disabled && firstOk) formatSel.value = firstOk;
  }

  // ---------- UI state ----------

  function isRecording(): boolean {
    return !!recorder && recorder.state !== 'inactive';
  }

  function setControls(): void {
    const busy = isRecording();
    const blocked = !canShare || !canRecord || noFormats;
    startBtn.disabled = busy || finishing || blocked;
    startBtn.textContent = resultBlob && !downloaded ? 'Start a new recording' : 'Start recording';
    pauseBtn.disabled = !busy;
    stopBtn.disabled = !busy;
    pauseBtn.textContent = recorder?.state === 'paused' ? 'Resume' : 'Pause';
    for (const el of [formatSel, qualitySel, fpsSel, sysBox, micBox]) el.disabled = busy || blocked;
    badge.hidden = !busy;
    badge.textContent = recorder?.state === 'paused' ? 'PAUSED' : 'REC';
    badge.className = recorder?.state === 'paused' ? 'badge badge-warn' : 'badge badge-danger';
  }

  function elapsed(): number {
    return activeMs + (recorder?.state === 'recording' && segmentStart ? performance.now() - segmentStart : 0);
  }

  function tick(): void {
    statTime.textContent = clock(elapsed());
    statSize.textContent = bytes ? formatBytes(bytes) : '0 B';
    if (displayStream) showSource(displayStream.getVideoTracks()[0]);
    if (!warnedLarge && bytes > LARGE_BYTES) {
      warnedLarge = true;
      setStatus(
        'This recording has passed 1 GB, all of it held in this tab’s memory. If the browser runs short it may reload the tab and the recording would be lost, so consider stopping and starting a fresh one.'
      );
    }
  }

  // ---------- Capture teardown ----------

  function releaseCapture(): void {
    for (const s of [displayStream, micStream]) {
      if (!s) continue;
      for (const t of s.getTracks()) {
        t.onended = null;
        t.stop();
      }
    }
    mixTrack?.stop();
    mixTrack = null;
    displayStream = null;
    micStream = null;
    if (mixCtx) {
      void mixCtx.close().catch(() => {});
      mixCtx = null;
    }
  }

  function clearResult(): void {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = '';
    resultBlob = null;
    resultName = '';
    downloaded = true;
    video.removeAttribute('src');
    video.load();
    resultBox.hidden = true;
    resultMeta.textContent = '';
  }

  // ---------- Recording lifecycle ----------

  async function finish(rec: MediaRecorder, durationMs: number, ownSession: number): Promise<void> {
    window.clearInterval(tickTimer);
    tickTimer = 0;
    const type = rec.mimeType || mimeInUse || 'video/webm';
    const raw = new Blob(chunks, { type });
    chunks = [];
    if (recorder === rec) recorder = null;
    // The recorder may have stopped on its own; make sure nothing keeps capturing.
    if (ownSession === session) releaseCapture();
    statTime.textContent = clock(durationMs);
    if (raw.size === 0) {
      finishing = false;
      setControls();
      setError('The recording came out empty. The source may have stopped before any video arrived; try again.');
      setStatus('Nothing was saved.');
      return;
    }
    const blob = await withWebmDuration(raw, durationMs);
    finishing = false;
    clearResult();
    resultBlob = blob;
    downloaded = false;
    resultUrl = URL.createObjectURL(blob);
    resultName = `screen-recording-${stamp()}.${extFor(type)}`;
    video.src = resultUrl;
    resultBox.hidden = false;
    resultMeta.textContent = `${clock(durationMs)} · ${formatBytes(blob.size)} · ${describeMime(type)} · saves as ${resultName}`;
    statSize.textContent = formatBytes(blob.size);
    setControls();
    setStatus(
      endedByBrowser
        ? 'Sharing was ended from the browser’s own controls, so the recording stopped there. Check it below, then download it.'
        : 'Recording stopped. Play it back below, then press Download to save it to your device.'
    );
  }

  /** Freeze the active-time clock; safe to call more than once. */
  function closeSegment(): void {
    if (segmentStart) activeMs += performance.now() - segmentStart;
    segmentStart = 0;
  }

  function stopRecording(): void {
    const rec = recorder;
    if (rec && rec.state !== 'inactive') {
      closeSegment();
      finishing = true;
      setStatus('Finishing the file…');
      try {
        // The onstop handler set at start builds the file.
        rec.stop();
      } catch {
        void finish(rec, activeMs, session);
      }
    }
    // Ending the tracks takes down the browser's "sharing" indicator straight away.
    releaseCapture();
    setControls();
  }

  async function startRecording(): Promise<void> {
    setError('');
    if (!canShare || !canRecord || noFormats) return;
    const mine = ++session;
    const wantSys = sysBox.checked;
    const wantMic = micBox.checked;
    const fps = Number(fpsSel.value) || 30;
    const vbps = Number(qualitySel.value) || 2_500_000;
    const format = FORMATS[formatSel.value] ?? FORMATS['webm-vp9']!;

    // A mixer may be needed; create it inside the click so the browser lets it run.
    let ctx: AudioContext | null = null;
    if (wantSys && wantMic && AudioCtx) {
      ctx = new AudioCtx();
      void ctx.resume().catch(() => {});
    }

    startBtn.disabled = true;
    setStatus('Choose a screen, window or tab in the browser’s share dialog…');

    let display: MediaStream;
    try {
      const options = {
        video: { frameRate: { ideal: fps, max: fps } },
        audio: wantSys,
        // Chromium hints; other browsers ignore them.
        systemAudio: wantSys ? 'include' : 'exclude',
        selfBrowserSurface: 'include',
        surfaceSwitching: 'include',
      } as DisplayMediaStreamOptions;
      display = await media!.getDisplayMedia(options);
    } catch (err) {
      void ctx?.close().catch(() => {});
      if (mine !== session) return;
      const { msg, isError } = explainShare(err);
      if (isError) {
        setError(msg);
        setStatus('Nothing is being captured.');
      } else {
        setStatus(msg);
      }
      setControls();
      return;
    }
    if (mine !== session) {
      for (const t of display.getTracks()) t.stop();
      void ctx?.close().catch(() => {});
      return;
    }
    displayStream = display;
    // The visitor has committed to a new recording, so the previous one goes.
    if (resultBlob) clearResult();
    const videoTrack = display.getVideoTracks()[0];
    if (!videoTrack) {
      releaseCapture();
      void ctx?.close().catch(() => {});
      setError('The browser shared no video. Try again and pick a screen, window or tab.');
      setControls();
      return;
    }

    const notes: string[] = [];
    let mic: MediaStream | null = null;
    if (wantMic) {
      setStatus('Asking for the microphone…');
      try {
        mic = await media!.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      } catch (err) {
        const name = (err as { name?: string })?.name ?? '';
        notes.push(
          name === 'NotAllowedError'
            ? 'Microphone permission was refused, so this recording has no narration.'
            : 'No microphone could be opened, so this recording has no narration.'
        );
      }
      if (mine !== session) {
        mic?.getTracks().forEach((t) => t.stop());
        void ctx?.close().catch(() => {});
        return;
      }
      micStream = mic;
    }

    const sysTrack = display.getAudioTracks()[0];
    const micTrack = mic?.getAudioTracks()[0];
    if (wantSys && !sysTrack) {
      notes.push('No tab or system audio was shared (the share dialog has its own audio switch, and some browsers never offer it).');
    }

    let audioTrack: MediaStreamTrack | undefined;
    if (sysTrack && micTrack) {
      // Two sources: mix them into one track with Web Audio.
      ctx ??= AudioCtx ? new AudioCtx() : null;
      if (ctx) {
        try {
          if (ctx.state !== 'running') await ctx.resume();
          const dest = ctx.createMediaStreamDestination();
          ctx.createMediaStreamSource(new MediaStream([sysTrack])).connect(dest);
          ctx.createMediaStreamSource(new MediaStream([micTrack])).connect(dest);
          mixCtx = ctx;
          mixTrack = dest.stream.getAudioTracks()[0] ?? null;
          audioTrack = mixTrack ?? undefined;
        } catch {
          audioTrack = sysTrack;
          notes.push('The browser could not mix the two audio sources, so only the tab or system audio is recorded.');
        }
      } else {
        audioTrack = sysTrack;
      }
    } else {
      audioTrack = sysTrack ?? micTrack;
      void ctx?.close().catch(() => {});
    }

    const recStream = new MediaStream(audioTrack ? [videoTrack, audioTrack] : [videoTrack]);
    const mime = supportedMime(audioTrack ? format.withAudio : format.videoOnly);
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(recStream, {
        ...(mime ? { mimeType: mime } : {}),
        videoBitsPerSecond: vbps,
        audioBitsPerSecond: 128_000,
      });
    } catch {
      releaseCapture();
      setError('This browser could not start a recorder for that format. Pick another format and try again.');
      setStatus('Nothing is being captured.');
      setControls();
      return;
    }

    recorder = rec;
    const ownSession = session;
    rec.onstop = () => {
      closeSegment();
      void finish(rec, activeMs, ownSession);
    };
    mimeInUse = mime;
    chunks = [];
    bytes = 0;
    activeMs = 0;
    warnedLarge = false;
    endedByBrowser = false;
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        chunks.push(e.data);
        bytes += e.data.size;
      }
    };
    rec.onerror = () => {
      setError('The recorder reported an error and stopped. Whatever was captured up to that point is kept below.');
      stopRecording();
    };

    videoTrack.onended = () => {
      if (recorder !== rec) return;
      endedByBrowser = true;
      stopRecording();
    };
    if (micTrack) {
      micTrack.onended = () => {
        if (recorder === rec) setStatus('The microphone went away mid-recording; the screen is still being recorded without narration.');
      };
    }

    rec.start(1000);
    segmentStart = performance.now();
    statFormat.textContent = describeMime(rec.mimeType || mime, true) || format.label;
    showSource(videoTrack);
    tickTimer = window.setInterval(tick, 500);
    tick();
    setControls();
    const what = audioTrack === mixTrack && mixTrack ? 'with tab or system audio and your microphone' : audioTrack === micTrack && micTrack ? 'with your microphone' : audioTrack ? 'with tab or system audio' : 'without sound';
    setStatus(`Recording ${what}. Switch to whatever you want to capture; come back here, or use the browser’s Stop sharing button, to finish.${notes.length ? ' ' + notes.join(' ') : ''}`);
  }

  function togglePause(): void {
    const rec = recorder;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      if (segmentStart) activeMs += performance.now() - segmentStart;
      segmentStart = 0;
      setStatus('Paused. Nothing is added to the file until you press Resume.');
    } else if (rec.state === 'paused') {
      rec.resume();
      segmentStart = performance.now();
      setStatus('Recording again.');
    }
    tick();
    setControls();
  }

  // ---------- Wiring ----------

  startBtn.addEventListener('click', () => void startRecording());
  pauseBtn.addEventListener('click', togglePause);
  stopBtn.addEventListener('click', () => {
    stopRecording();
    startBtn.focus();
  });
  downloadBtn.addEventListener('click', () => {
    if (!resultBlob) return;
    downloadBlob(resultBlob, resultName);
    downloaded = true;
    setControls();
    showToast(`Saved ${resultName}`);
  });
  discardBtn.addEventListener('click', () => {
    clearResult();
    statTime.textContent = '00:00';
    statSize.textContent = '–';
    showSource(undefined);
    statFormat.textContent = '–';
    setControls();
    setStatus('Recording discarded. Nothing is being captured.');
    startBtn.focus();
  });

  // Leaving mid-recording, or with an unsaved recording, would lose it.
  window.addEventListener('beforeunload', (e) => {
    if (isRecording() || (resultBlob && !downloaded)) {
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
    releaseCapture();
  });

  if (!canShare) {
    // Say it at the top, where a phone visitor will read it before the controls.
    supportEl.className = 'field-error';
    supportEl.setAttribute('role', 'alert');
    supportEl.textContent =
      'This browser cannot capture the screen from a web page. Screen recording here works in desktop Chrome, Edge, Firefox and Safari; phone and tablet browsers mostly do not offer it.';
  } else if (!canRecord) {
    setError('This browser can share the screen but has no MediaRecorder, so it cannot save a recording. Update it or try another desktop browser.');
  } else {
    syncFormats();
    if (canTest && Array.from(formatSel.options).every((o) => o.disabled)) {
      noFormats = true;
      setError('This browser offers none of the video formats this recorder writes (WebM or MP4).');
    }
  }
  setControls();
}
