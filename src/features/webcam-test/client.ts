import { $ } from '../../lib/dom';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { copyText } from '../../lib/clipboard';

const root = document.querySelector<HTMLElement>('[data-tool="webcam-test"]');

if (root) {
  const deviceSel = $<HTMLSelectElement>('#cam-device', root)!;
  const resSel = $<HTMLSelectElement>('#cam-res', root)!;
  const startBtn = $<HTMLButtonElement>('#cam-start', root)!;
  const stopBtn = $<HTMLButtonElement>('#cam-stop', root)!;
  const snapBtn = $<HTMLButtonElement>('#cam-snap', root)!;
  const mirrorBox = $<HTMLInputElement>('#cam-mirror', root)!;
  const errorEl = $('#cam-error', root)!;
  const video = $<HTMLVideoElement>('#cam-video', root)!;
  const placeholder = $('#cam-placeholder', root)!;
  const statusEl = $('#cam-status', root)!;
  const statRes = $('#cam-stat-res', root)!;
  const statFps = $('#cam-stat-fps', root)!;
  const statMeasured = $('#cam-stat-measured', root)!;
  const statLight = $('#cam-stat-light', root)!;
  const detailsList = $<HTMLUListElement>('#cam-details', root)!;
  const detailsEmpty = $('#cam-details-empty', root)!;
  const copyBtn = $<HTMLButtonElement>('#cam-copy', root)!;

  const media = navigator.mediaDevices as MediaDevices | undefined;
  const canCapture = !!media && typeof media.getUserMedia === 'function';

  let stream: MediaStream | null = null;
  // Bumped on every start/stop so a slow getUserMedia from an earlier press
  // can't resurrect a stream the visitor already stopped.
  let session = 0;
  let starting = false;
  let sampleTimer = 0;
  let frameHandle = 0;
  let framesSeen = 0;
  let presentedAtStart = -1;
  let windowStart = 0;
  let measuredFps = NaN;
  let lastQualityFrames = -1;
  let brightnessPct = NaN;
  const sampler = document.createElement('canvas');
  sampler.width = 64;
  sampler.height = 36;
  const samplerCtx = sampler.getContext('2d', { willReadFrequently: true });

  type VideoWithRvfc = HTMLVideoElement & {
    requestVideoFrameCallback?: (
      cb: (now: number, meta: { presentedFrames?: number }) => void
    ) => number;
    cancelVideoFrameCallback?: (handle: number) => void;
  };
  const rvfcVideo = video as VideoWithRvfc;
  const hasRvfc = typeof rvfcVideo.requestVideoFrameCallback === 'function';

  // ---------- Small helpers ----------

  function setError(msg: string): void {
    errorEl.textContent = msg;
  }

  function setStatus(msg: string): void {
    statusEl.textContent = msg;
  }

  function fmtFps(n: number | undefined): string {
    if (n === undefined || !Number.isFinite(n) || n <= 0) return '–';
    return Number.isInteger(n) ? `${n} fps` : `${n.toFixed(n >= 10 ? 1 : 2)} fps`;
  }

  const KNOWN_RATIOS: [string, number][] = [
    ['16:9', 16 / 9],
    ['4:3', 4 / 3],
    ['16:10', 16 / 10],
    ['3:2', 3 / 2],
    ['1:1', 1],
    ['21:9', 21 / 9],
    ['9:16', 9 / 16],
    ['3:4', 3 / 4],
  ];

  function aspectLabel(w: number, h: number): string {
    if (!w || !h) return '–';
    const r = w / h;
    for (const [label, value] of KNOWN_RATIOS) {
      if (Math.abs(r - value) / value < 0.01) return label;
    }
    return `${r.toFixed(2)}:1`;
  }

  function stamp(): string {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  function lightingAdvice(pct: number): string {
    if (pct < 20) return 'Very dark: add light facing you';
    if (pct < 35) return 'Dim: more light from the front';
    if (pct <= 75) return 'Good';
    return 'Very bright: check for a window behind you';
  }

  function explain(err: unknown): string {
    const name = (err as { name?: string })?.name ?? '';
    const message = String((err as { message?: string })?.message ?? '');
    switch (name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
      case 'SecurityError':
        if (/system/i.test(message)) {
          return 'Your operating system is blocking this browser from the camera. On a Mac open System Settings > Privacy & Security > Camera and switch your browser on; on Windows open Settings > Privacy & security > Camera. Restart the browser, then press Start camera again.';
        }
        if (/dismiss/i.test(message)) {
          return 'The permission prompt was closed without an answer. Press Start camera again and choose Allow.';
        }
        return 'Camera access is blocked for this site. Click the camera or site-settings icon in the address bar, set Camera to Allow, then press Start camera again.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No camera was found. Check it is plugged in and switched on (some laptops have a privacy shutter or a camera key on the keyboard), then press Start camera again.';
      case 'OverconstrainedError':
        return 'The selected camera is no longer available. Pick another one from the list and press Start camera.';
      case 'NotReadableError':
      case 'TrackStartError':
      case 'AbortError':
        return 'The camera is in use or the system refused to start it. Close anything else that might hold it (Zoom, Teams, FaceTime, Photo Booth, OBS or another browser tab), then press Start camera again.';
      default:
        return `The camera could not start${name ? ` (${name})` : ''}. Reload the page and try again.`;
    }
  }

  // ---------- Device list ----------

  async function refreshDevices(): Promise<void> {
    if (!media || typeof media.enumerateDevices !== 'function') return;
    let devices: MediaDeviceInfo[];
    try {
      devices = await media.enumerateDevices();
    } catch {
      return;
    }
    // Before permission, browsers hide device ids and names; skip those blanks.
    const cams = devices.filter((d) => d.kind === 'videoinput' && d.deviceId);
    const previous = deviceSel.value;
    const opts = [new Option('Default camera', '')];
    cams.forEach((d, i) => opts.push(new Option(d.label || `Camera ${i + 1}`, d.deviceId)));
    deviceSel.replaceChildren(...opts);
    const active = stream?.getVideoTracks()[0]?.getSettings().deviceId;
    const want = active ?? previous;
    if (want && cams.some((d) => d.deviceId === want)) deviceSel.value = want;
  }

  // ---------- Live measurements ----------

  function onVideoFrame(now: number, meta: { presentedFrames?: number }): void {
    if (!stream) return;
    framesSeen++;
    if (windowStart === 0) {
      windowStart = now;
      framesSeen = 0;
      presentedAtStart = meta.presentedFrames ?? -1;
    } else if (now - windowStart >= 1000) {
      // presentedFrames also counts frames that arrived between callbacks.
      const frames =
        presentedAtStart >= 0 && meta.presentedFrames !== undefined
          ? meta.presentedFrames - presentedAtStart
          : framesSeen;
      measuredFps = (frames * 1000) / (now - windowStart);
      windowStart = now;
      framesSeen = 0;
      presentedAtStart = meta.presentedFrames ?? -1;
    }
    frameHandle = rvfcVideo.requestVideoFrameCallback!(onVideoFrame);
  }

  function sampleOnce(): void {
    if (!stream || video.readyState < 2) return;
    // Fallback frame counter for browsers without requestVideoFrameCallback.
    if (!hasRvfc && typeof video.getVideoPlaybackQuality === 'function') {
      const total = video.getVideoPlaybackQuality().totalVideoFrames;
      if (lastQualityFrames >= 0 && total >= lastQualityFrames) measuredFps = total - lastQualityFrames;
      lastQualityFrames = total;
    }
    if (samplerCtx) {
      try {
        samplerCtx.drawImage(video, 0, 0, sampler.width, sampler.height);
        const px = samplerCtx.getImageData(0, 0, sampler.width, sampler.height).data;
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) {
          sum += 0.2126 * px[i]! + 0.7152 * px[i + 1]! + 0.0722 * px[i + 2]!;
        }
        brightnessPct = (sum / (px.length / 4) / 255) * 100;
      } catch {
        brightnessPct = NaN;
      }
    }
    renderStats();
  }

  // ---------- Rendering ----------

  function detailRow(label: string, value: string): HTMLLIElement {
    const li = document.createElement('li');
    const k = document.createElement('span');
    k.textContent = label;
    const v = document.createElement('span');
    v.textContent = value;
    li.append(k, v);
    return li;
  }

  let lastDetails = '';
  let requestedLabel = '';

  function collectDetails(): [string, string][] {
    const track = stream?.getVideoTracks()[0];
    if (!track) return [];
    const s = track.getSettings();
    const rows: [string, string][] = [['Camera', track.label || 'Unnamed camera']];
    const w = s.width ?? video.videoWidth;
    const h = s.height ?? video.videoHeight;
    rows.push(['Aspect ratio', aspectLabel(w, h)]);
    if (requestedLabel) rows.push(['You asked for', requestedLabel]);
    const caps =
      typeof track.getCapabilities === 'function'
        ? (track.getCapabilities() as MediaTrackCapabilities)
        : undefined;
    if (caps?.width?.max && caps?.height?.max) {
      rows.push(['Largest size advertised', `${caps.width.max} × ${caps.height.max}`]);
    } else {
      rows.push(['Largest size advertised', 'Not reported by this browser']);
    }
    if (caps?.frameRate?.max) rows.push(['Fastest rate advertised', fmtFps(Math.round(caps.frameRate.max * 100) / 100)]);
    if (s.facingMode) {
      const facing = s.facingMode === 'user' ? 'Front (towards you)' : s.facingMode === 'environment' ? 'Rear' : s.facingMode;
      rows.push(['Facing', facing]);
    }
    if (Number.isFinite(brightnessPct)) rows.push(['Lighting', lightingAdvice(brightnessPct)]);
    return rows;
  }

  function renderStats(): void {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    const s = track.getSettings();
    const w = s.width ?? video.videoWidth;
    const h = s.height ?? video.videoHeight;
    statRes.textContent = w && h ? `${w} × ${h}` : '–';
    statFps.textContent = fmtFps(s.frameRate);
    statMeasured.textContent = Number.isFinite(measuredFps) ? `${measuredFps.toFixed(1)} fps` : 'measuring…';
    statLight.textContent = Number.isFinite(brightnessPct) ? `${Math.round(brightnessPct)}%` : '–';

    const rows = collectDetails();
    const key = JSON.stringify(rows);
    // Rebuild only when something changed so screen readers aren't spammed.
    if (key !== lastDetails) {
      lastDetails = key;
      detailsList.replaceChildren(...rows.map(([k, v]) => detailRow(k, v)));
      detailsEmpty.hidden = rows.length > 0;
    }
  }

  function resetStats(): void {
    statRes.textContent = '–';
    statFps.textContent = '–';
    statMeasured.textContent = '–';
    statLight.textContent = '–';
    detailsList.replaceChildren();
    detailsEmpty.hidden = false;
    lastDetails = '';
    measuredFps = NaN;
    brightnessPct = NaN;
    lastQualityFrames = -1;
    windowStart = 0;
    framesSeen = 0;
  }

  function setRunningUi(running: boolean): void {
    startBtn.disabled = running || starting || !canCapture;
    stopBtn.disabled = !running;
    snapBtn.disabled = !running;
    copyBtn.disabled = !running;
    video.hidden = !running;
    placeholder.hidden = running;
  }

  // ---------- Start / stop ----------

  function releaseStream(): void {
    window.clearInterval(sampleTimer);
    sampleTimer = 0;
    if (frameHandle && hasRvfc && typeof rvfcVideo.cancelVideoFrameCallback === 'function') {
      rvfcVideo.cancelVideoFrameCallback(frameHandle);
    }
    frameHandle = 0;
    if (stream) {
      for (const t of stream.getTracks()) {
        t.onended = null;
        t.stop();
      }
    }
    stream = null;
    video.srcObject = null;
  }

  function stopCamera(message: string): void {
    session++;
    starting = false;
    const wasRunning = !!stream;
    releaseStream();
    resetStats();
    setRunningUi(false);
    if (wasRunning || message) setStatus(message);
  }

  async function startCamera(): Promise<void> {
    setError('');
    if (!canCapture) {
      setError('This page cannot reach a camera here. Camera access needs a secure (https) page in a browser that supports it.');
      return;
    }
    const mine = ++session;
    releaseStream();
    resetStats();
    starting = true;
    setRunningUi(false);
    setStatus('Waiting for camera permission…');

    const constraints: MediaTrackConstraints = {};
    const deviceId = deviceSel.value;
    if (deviceId) constraints.deviceId = { exact: deviceId };
    const res = resSel.value;
    requestedLabel = '';
    if (res !== 'auto') {
      const [w, h] = res.split('x').map(Number);
      if (w && h) {
        constraints.width = { ideal: w };
        constraints.height = { ideal: h };
        requestedLabel = `${w} × ${h}`;
      }
    }

    let s: MediaStream;
    try {
      s = await media!.getUserMedia({
        video: Object.keys(constraints).length ? constraints : true,
        audio: false,
      });
    } catch (err) {
      if (mine !== session) return;
      starting = false;
      setRunningUi(false);
      setStatus('The camera is off.');
      setError(explain(err));
      if ((err as { name?: string })?.name === 'OverconstrainedError') {
        deviceSel.value = '';
        void refreshDevices();
      }
      return;
    }

    if (mine !== session) {
      // Stopped (or restarted) while the prompt was open: release at once.
      for (const t of s.getTracks()) t.stop();
      return;
    }

    starting = false;
    stream = s;
    const track = s.getVideoTracks()[0];
    if (!track) {
      releaseStream();
      setRunningUi(false);
      setError('The browser returned no video track. Try another camera from the list.');
      return;
    }

    track.onended = () => {
      if (stream !== s) return;
      stopCamera('The camera is off.');
      setError(
        'The camera stopped sending video. It may have been unplugged, switched off, or taken over by another app.'
      );
    };

    video.srcObject = s;
    setRunningUi(true);
    try {
      await video.play();
    } catch {
      // Muted + playsinline video normally plays; the stats still fill in once frames arrive.
    }
    if (mine !== session) return;

    if (hasRvfc) frameHandle = rvfcVideo.requestVideoFrameCallback!(onVideoFrame);
    sampleTimer = window.setInterval(sampleOnce, 1000);
    renderStats();

    const settings = track.getSettings();
    const got = settings.width && settings.height ? `${settings.width} × ${settings.height}` : '';
    if (requestedLabel && got && got !== requestedLabel) {
      setStatus(`Camera on. You asked for ${requestedLabel}; it delivered ${got}, its closest match.`);
    } else {
      setStatus(`Camera on${got ? ` at ${got}` : ''}. The measured frame rate appears after about a second.`);
    }
    void refreshDevices();
  }

  // ---------- Snapshot & copy ----------

  function snapshot(): void {
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!stream || !w || !h) {
      showToast('No video frame yet. Wait for the picture to appear', 'error');
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      showToast('This browser could not create a canvas for the snapshot', 'error');
      return;
    }
    if (mirrorBox.checked) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);
    canvas.toBlob((blob) => {
      if (!blob || blob.size === 0) {
        showToast('The snapshot could not be encoded as PNG', 'error');
        return;
      }
      downloadBlob(blob, `webcam-snapshot-${stamp()}.png`);
      showToast(`Saved a ${w} × ${h} PNG${mirrorBox.checked ? ' (mirrored)' : ''}`);
    }, 'image/png');
  }

  function summary(): string {
    const lines = [
      `Resolution: ${statRes.textContent}`,
      `Reported frame rate: ${statFps.textContent}`,
      `Measured frame rate: ${statMeasured.textContent}`,
      `Brightness: ${statLight.textContent}`,
    ];
    for (const [k, v] of collectDetails()) lines.push(`${k}: ${v}`);
    lines.push(`Browser: ${navigator.userAgent}`);
    return lines.join('\n');
  }

  // ---------- Wiring ----------

  mirrorBox.addEventListener('change', () => {
    video.classList.toggle('cam-mirrored', mirrorBox.checked);
  });
  video.classList.toggle('cam-mirrored', mirrorBox.checked);

  startBtn.addEventListener('click', () => void startCamera());
  stopBtn.addEventListener('click', () => {
    stopCamera(
      'Camera stopped and released. Its light should now be off; if it stays on, another app or tab still has it open.'
    );
    startBtn.focus();
  });
  snapBtn.addEventListener('click', snapshot);
  copyBtn.addEventListener('click', () => void copyText(summary()));

  // Switching camera or size while running restarts capture with the new choice.
  deviceSel.addEventListener('change', () => {
    if (stream) void startCamera();
  });
  resSel.addEventListener('change', () => {
    if (stream) void startCamera();
  });

  if (media && typeof media.addEventListener === 'function') {
    media.addEventListener('devicechange', () => void refreshDevices());
  }

  // Hand the camera back when the visitor leaves the tab or the page.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (stream || starting)) {
      stopCamera('Camera released because you left this tab. Press Start camera to turn it back on.');
    }
  });
  window.addEventListener('pagehide', () => {
    session++;
    releaseStream();
  });

  if (!canCapture) {
    setError(
      'This page cannot reach a camera here. Camera access needs a secure (https) page in a browser that supports it.'
    );
  } else {
    void refreshDevices();
    // Tell the visitor up front if they blocked the camera on an earlier visit.
    try {
      void navigator.permissions
        ?.query({ name: 'camera' as PermissionName })
        .then((p) => {
          const note = () => {
            if (p.state === 'denied' && !stream) {
              setStatus(
                'Camera access is currently blocked for this site. Allow it from the camera or site-settings icon in the address bar, then press Start camera.'
              );
            }
          };
          note();
          p.onchange = note;
        })
        .catch(() => {});
    } catch {
      /* Permissions API without a "camera" name (Firefox, older Safari). */
    }
  }
  setRunningUi(false);
}
