import { $, $$ } from '../../lib/dom';
import { randomBytes } from '../../lib/random';

const root = document.querySelector<HTMLElement>('[data-tool="tone-generator"]');

const MIN_F = 1;
const MAX_F = 22000;
const SLIDER_MAX = 10000;
const SPEED_OF_SOUND = 343; // m/s in air at 20 °C
const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
/** Square and sawtooth carry more energy in their harmonics; trim them so a
 *  switch of waveform doesn't jump in loudness. */
const SHAPE_GAIN: Record<string, number> = { sine: 1, triangle: 1, square: 0.55, sawtooth: 0.7 };

type Mode = 'tone' | 'sweep' | 'noise';
type Wave = 'sine' | 'square' | 'triangle' | 'sawtooth';

const clampF = (f: number) => Math.min(MAX_F, Math.max(MIN_F, f));
const sliderToF = (v: number) => MAX_F ** (v / SLIDER_MAX);
const fToSlider = (f: number) => Math.round((Math.log(clampF(f)) / Math.log(MAX_F)) * SLIDER_MAX);
const dbToGain = (db: number) => 10 ** (db / 20);

function roundForSlider(f: number): number {
  if (f < 10) return Math.round(f * 100) / 100;
  if (f < 100) return Math.round(f * 10) / 10;
  return Math.round(f);
}

function fmtHz(f: number): string {
  return f.toLocaleString('en-AU', { maximumFractionDigits: f < 100 ? 2 : f < 1000 ? 2 : 1 });
}

function noteOf(f: number): { name: string; cents: number; midi: number } | null {
  const exact = 69 + 12 * Math.log2(f / 440);
  const midi = Math.round(exact);
  if (midi < 0 || midi > 127) return null;
  return {
    name: `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`,
    cents: Math.round((exact - midi) * 100),
    midi,
  };
}

function describe(f: number): string {
  const parts: string[] = [];
  const n = noteOf(f);
  if (n) {
    const off = n.cents === 0 ? 'exactly in tune' : `${Math.abs(n.cents)} cent${Math.abs(n.cents) === 1 ? '' : 's'} ${n.cents > 0 ? 'sharp' : 'flat'}`;
    parts.push(`${n.name}, ${off}`);
  } else {
    parts.push(f < 20 ? 'Infrasound, below the musical range' : 'Above the musical range');
  }
  const periodMs = 1000 / f;
  parts.push(`period ${periodMs >= 1000 ? `${(periodMs / 1000).toFixed(2)} s` : `${periodMs.toPrecision(4)} ms`}`);
  const lambda = SPEED_OF_SOUND / f;
  parts.push(
    `wavelength ${lambda >= 1 ? `${lambda.toFixed(2)} m` : lambda >= 0.01 ? `${(lambda * 100).toFixed(1)} cm` : `${(lambda * 1000).toFixed(1)} mm`}`
  );
  return parts.join(' · ');
}

if (root) {
  const modeButtons = $$<HTMLButtonElement>('[data-tone-mode]', root);
  const panels = $$<HTMLElement>('[data-tone-panel]', root);
  const waveSet = $('#tone-wave-set', root)!;
  const waveRadios = $$<HTMLInputElement>('input[name="tone-wave"]', root);
  const noiseRadios = $$<HTMLInputElement>('input[name="tone-noise"]', root);
  const channelRadios = $$<HTMLInputElement>('input[name="tone-channel"]', root);
  const readout = $('#tone-readout', root)!;
  const unit = $('#tone-unit', root)!;
  const detail = $('#tone-detail', root)!;
  const slider = $<HTMLInputElement>('#tone-slider', root)!;
  const freqIn = $<HTMLInputElement>('#tone-freq', root)!;
  const stepBtns = $$<HTMLButtonElement>('[data-tone-step]', root);
  const octaveBtns = $$<HTMLButtonElement>('[data-tone-octave]', root);
  const presetSel = $<HTMLSelectElement>('#tone-preset', root)!;
  const noteSel = $<HTMLSelectElement>('#tone-note', root)!;
  const octaveSel = $<HTMLSelectElement>('#tone-octave', root)!;
  const swStart = $<HTMLInputElement>('#tone-sw-start', root)!;
  const swEnd = $<HTMLInputElement>('#tone-sw-end', root)!;
  const swDur = $<HTMLInputElement>('#tone-sw-dur', root)!;
  const swCurve = $<HTMLSelectElement>('#tone-sw-curve', root)!;
  const swLoop = $<HTMLInputElement>('#tone-sw-loop', root)!;
  const volume = $<HTMLInputElement>('#tone-volume', root)!;
  const volumeValue = $('#tone-volume-value', root)!;
  const loudNote = $('#tone-loud', root)!;
  const errorEl = $('#tone-error', root)!;
  const playBtn = $<HTMLButtonElement>('#tone-play', root)!;
  const statusEl = $('#tone-status', root)!;

  const AudioCtx: typeof AudioContext | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  let mode: Mode = 'tone';
  let freq = 440;
  let ctx: AudioContext | null = null;
  let vol: GainNode | null = null;
  let env: GainNode | null = null;
  let merger: ChannelMergerNode | null = null;
  let shape: GainNode | null = null;
  let src: OscillatorNode | AudioBufferSourceNode | null = null;
  let playing = false;
  let rafId = 0;
  let sweepTimer = 0;
  let sweep = { start: 20, end: 20000, dur: 20, log: true, loop: false, t0: 0 };
  const noiseCache = new Map<string, AudioBuffer>();

  const setError = (m: string) => {
    errorEl.textContent = m;
  };
  const setStatus = (m: string) => {
    statusEl.textContent = m;
  };
  const wave = (): Wave => (waveRadios.find((r) => r.checked)?.value as Wave) ?? 'sine';
  const noiseKind = (): 'white' | 'pink' => (noiseRadios.find((r) => r.checked)?.value === 'pink' ? 'pink' : 'white');
  const channel = (): 'left' | 'both' | 'right' =>
    (channelRadios.find((r) => r.checked)?.value as 'left' | 'both' | 'right') ?? 'both';
  const channelWords = () => ({ left: 'the left channel only', right: 'the right channel only', both: 'both channels' })[channel()];

  // ---------- Readout ----------

  function showFreq(f: number): void {
    readout.textContent = fmtHz(f);
    unit.textContent = 'Hz';
    detail.textContent = describe(f);
  }

  function showReadout(): void {
    if (mode === 'noise') {
      readout.textContent = noiseKind() === 'pink' ? 'Pink' : 'White';
      unit.textContent = 'noise';
      detail.textContent =
        noiseKind() === 'pink'
          ? 'Power falls 3 dB per octave, so every octave carries equal energy'
          : 'Flat spectrum: every hertz from 0 to the Nyquist limit carries equal power';
    } else if (mode === 'sweep' && !playing) {
      const s = readSweep();
      if (s) {
        readout.textContent = `${fmtHz(s.start)}–${fmtHz(s.end)}`;
        unit.textContent = 'Hz';
        detail.textContent = `${s.log ? 'Logarithmic' : 'Linear'} sweep over ${s.dur.toLocaleString('en-AU')} s${
          s.log ? `, ${(Math.abs(Math.log2(s.end / s.start)) / s.dur).toFixed(2)} octaves per second` : `, ${fmtHz(Math.abs(s.end - s.start) / s.dur)} Hz per second`
        }`;
      }
    } else if (mode === 'tone') {
      showFreq(freq);
    }
  }

  // ---------- Frequency control ----------

  function syncNote(): void {
    const n = noteOf(freq);
    if (!n) return;
    const oct = Math.floor(n.midi / 12) - 1;
    if (oct < 0 || oct > 8) return;
    noteSel.value = String(n.midi % 12);
    octaveSel.value = String(oct);
  }

  function setFreq(f: number, from: 'slider' | 'input' | 'other'): void {
    if (!Number.isFinite(f)) return;
    freq = clampF(Math.round(f * 100) / 100);
    if (from !== 'slider') slider.value = String(fToSlider(freq));
    if (from !== 'input') freqIn.value = String(freq);
    slider.setAttribute('aria-valuetext', `${fmtHz(freq)} Hz`);
    if (presetSel.value && Math.abs(Number(presetSel.value) - freq) > 0.01) presetSel.value = '';
    syncNote();
    setError('');
    checkNyquist(freq);
    showReadout();
    if (playing && mode === 'tone' && src instanceof OscillatorNode && ctx) {
      src.frequency.setTargetAtTime(freq, ctx.currentTime, 0.012);
    }
  }

  function checkNyquist(f: number): boolean {
    if (ctx && f > ctx.sampleRate / 2) {
      setError(
        `Your audio output runs at ${ctx.sampleRate.toLocaleString('en-AU')} samples per second, so it cannot reproduce anything above ${fmtHz(ctx.sampleRate / 2)} Hz. Tones higher than that come out silent or as a lower alias.`
      );
      return false;
    }
    return true;
  }

  slider.addEventListener('input', () => setFreq(roundForSlider(sliderToF(Number(slider.value))), 'slider'));

  freqIn.addEventListener('input', () => {
    const raw = freqIn.value.trim();
    const f = Number(raw);
    if (raw === '' || !Number.isFinite(f)) {
      setError('Enter a frequency in hertz, such as 440.');
      return;
    }
    if (f < MIN_F || f > MAX_F) {
      setError('The frequency must be between 1 and 22,000 Hz.');
      return;
    }
    setFreq(f, 'input');
  });
  freqIn.addEventListener('blur', () => {
    if (Number(freqIn.value) !== freq) freqIn.value = String(freq);
    if (errorEl.textContent?.startsWith('Enter a frequency') || errorEl.textContent?.startsWith('The frequency must')) setError('');
  });

  for (const b of stepBtns) {
    b.addEventListener('click', () => setFreq(freq + Number(b.dataset.toneStep), 'other'));
  }
  for (const b of octaveBtns) {
    b.addEventListener('click', () => {
      const next = freq * Number(b.dataset.toneOctave);
      if (next < MIN_F || next > MAX_F) {
        setStatus(`An octave ${next > freq ? 'up' : 'down'} from ${fmtHz(freq)} Hz would leave the 1 to 22,000 Hz range.`);
        return;
      }
      setFreq(next, 'other');
    });
  }
  presetSel.addEventListener('change', () => {
    if (!presetSel.value) return;
    const keep = presetSel.value;
    setFreq(Number(keep), 'other');
    presetSel.value = keep;
  });
  const fromNote = () => {
    const midi = Number(noteSel.value) + 12 * (Number(octaveSel.value) + 1);
    setFreq(440 * 2 ** ((midi - 69) / 12), 'other');
  };
  noteSel.addEventListener('change', fromNote);
  octaveSel.addEventListener('change', fromNote);

  // ---------- Sweep settings ----------

  function readSweep(): typeof sweep | null {
    const start = Number(swStart.value);
    const end = Number(swEnd.value);
    const dur = Number(swDur.value);
    if (!(start >= MIN_F && start <= MAX_F) || !(end >= MIN_F && end <= MAX_F) || swStart.value === '' || swEnd.value === '') {
      setError('Sweep start and end must both be between 1 and 22,000 Hz.');
      return null;
    }
    if (!(dur >= 0.5 && dur <= 600) || swDur.value === '') {
      setError('Sweep duration must be between 0.5 and 600 seconds.');
      return null;
    }
    if (start === end) {
      setError('Sweep start and end are the same frequency; use Steady tone for a single pitch.');
      return null;
    }
    setError('');
    return { start, end, dur, log: swCurve.value === 'log', loop: swLoop.checked, t0: 0 };
  }

  for (const el of [swStart, swEnd, swDur]) el.addEventListener('input', () => mode === 'sweep' && !playing && showReadout());
  for (const el of [swStart, swEnd, swDur, swCurve, swLoop]) {
    el.addEventListener('change', () => {
      if (mode !== 'sweep') return;
      if (playing) {
        stop(true);
        void play();
      } else {
        showReadout();
      }
    });
  }

  // ---------- Audio graph ----------

  function routeChannel(): void {
    if (!env || !merger) return;
    env.disconnect();
    const c = channel();
    if (c !== 'right') env.connect(merger, 0, 0);
    if (c !== 'left') env.connect(merger, 0, 1);
  }

  function ensureGraph(): boolean {
    if (ctx) return true;
    if (!AudioCtx) return false;
    try {
      ctx = new AudioCtx();
    } catch {
      return false;
    }
    vol = ctx.createGain();
    env = ctx.createGain();
    env.gain.value = 0;
    merger = ctx.createChannelMerger(2);
    vol.connect(env);
    merger.connect(ctx.destination);
    routeChannel();
    vol.gain.value = dbToGain(Number(volume.value));
    return true;
  }

  function makeNoise(kind: 'white' | 'pink'): AudioBuffer {
    const c = ctx!;
    const rate = c.sampleRate;
    const len = Math.round(rate * 4);
    const fade = Math.round(rate * 0.05);
    const total = len + fade;
    const bytes = randomBytes(total * 2);
    const u16 = new Uint16Array(bytes.buffer, bytes.byteOffset, total);
    const raw = new Float32Array(total);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < total; i++) {
      const white = u16[i]! / 32767.5 - 1;
      if (kind === 'white') {
        raw[i] = white;
        continue;
      }
      // Paul Kellet's refined pink filter: a sum of first-order low-passes.
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      raw[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
    }
    const buffer = c.createBuffer(1, len, rate);
    const out = buffer.getChannelData(0);
    // Crossfade the overrun into the start so the 4-second loop has no seam.
    for (let i = 0; i < len; i++) {
      if (i < fade) {
        const w = i / fade;
        out[i] = raw[i]! * w + raw[len + i]! * (1 - w);
      } else {
        out[i] = raw[i]!;
      }
    }
    // Normalise to an RMS of 0.2 (about -14 dBFS) so both colours sit at the
    // same level as each other and a little below a full-scale sine.
    let sum = 0;
    for (let i = 0; i < len; i++) sum += out[i]! * out[i]!;
    const scale = 0.2 / Math.sqrt(sum / len || 1);
    for (let i = 0; i < len; i++) out[i] = Math.max(-1, Math.min(1, out[i]! * scale));
    return buffer;
  }

  function sweepFreqAt(t: number): number {
    const elapsed = t - sweep.t0;
    let p = elapsed / sweep.dur;
    p = sweep.loop ? p - Math.floor(p) : Math.min(1, Math.max(0, p));
    return sweep.log ? sweep.start * (sweep.end / sweep.start) ** p : sweep.start + (sweep.end - sweep.start) * p;
  }

  function scheduleSweepCycle(osc: OscillatorNode, t: number): void {
    const f = osc.frequency;
    f.setValueAtTime(sweep.start, t);
    if (sweep.log) f.exponentialRampToValueAtTime(sweep.end, t + sweep.dur);
    else f.linearRampToValueAtTime(sweep.end, t + sweep.dur);
    if (sweep.loop) {
      const next = t + sweep.dur;
      const wait = Math.max(0, (next - ctx!.currentTime - 0.5) * 1000);
      sweepTimer = window.setTimeout(() => {
        if (playing && src === osc) scheduleSweepCycle(osc, next);
      }, wait);
    }
  }

  function sweepFrame(): void {
    if (!playing || mode !== 'sweep' || !ctx) return;
    showFreq(roundForSlider(sweepFreqAt(ctx.currentTime)));
    rafId = requestAnimationFrame(sweepFrame);
  }

  async function play(): Promise<void> {
    setError('');
    if (!ensureGraph() || !ctx || !vol || !env) {
      setError('This browser has no Web Audio support, so it cannot generate tones.');
      return;
    }
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        /* checked below */
      }
    }
    let s: typeof sweep | null = null;
    if (mode === 'sweep') {
      s = readSweep();
      if (!s) return;
      if (!checkNyquist(Math.max(s.start, s.end))) return;
    } else if (mode === 'tone' && !checkNyquist(freq)) {
      return;
    }

    const now = ctx.currentTime;
    shape = ctx.createGain();
    let node: OscillatorNode | AudioBufferSourceNode;
    if (mode === 'noise') {
      const kind = noiseKind();
      let buffer = noiseCache.get(kind);
      if (!buffer) {
        buffer = makeNoise(kind);
        noiseCache.set(kind, buffer);
      }
      const b = ctx.createBufferSource();
      b.buffer = buffer;
      b.loop = true;
      node = b;
      shape.gain.value = 1;
    } else {
      const osc = ctx.createOscillator();
      osc.type = wave();
      shape.gain.value = SHAPE_GAIN[wave()] ?? 1;
      if (s) {
        sweep = { ...s, t0: now + 0.02 };
        osc.frequency.setValueAtTime(s.start, now);
        scheduleSweepCycle(osc, sweep.t0);
      } else {
        osc.frequency.setValueAtTime(freq, now);
      }
      node = osc;
    }
    node.connect(shape);
    shape.connect(vol);
    env.gain.cancelScheduledValues(now);
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(1, now + 0.02);
    node.start(now);
    src = node;
    playing = true;
    const once = s && !s.loop ? s : null;
    if (once) {
      const end = sweep.t0 + once.dur;
      env.gain.setValueAtTime(1, end);
      env.gain.linearRampToValueAtTime(0, end + 0.03);
      node.stop(end + 0.05);
      node.onended = () => {
        if (src !== node) return;
        playing = false;
        src = null;
        cancelAnimationFrame(rafId);
        setControls();
        showReadout();
        setStatus(`Sweep finished: ${fmtHz(once.start)} to ${fmtHz(once.end)} Hz in ${once.dur.toLocaleString('en-AU')} s.`);
      };
    }
    if (mode === 'sweep') rafId = requestAnimationFrame(sweepFrame);
    setControls();
    announcePlaying();
    if (ctx.state !== 'running') {
      setStatus('The browser is holding audio paused. Click Stop, then Play again to start it.');
    }
  }

  function announcePlaying(): void {
    const level = `${volume.value} dB`;
    if (mode === 'noise') setStatus(`Playing ${noiseKind()} noise in ${channelWords()} at ${level}.`);
    else if (mode === 'sweep')
      setStatus(
        `Sweeping a ${wave()} wave from ${fmtHz(sweep.start)} to ${fmtHz(sweep.end)} Hz over ${sweep.dur.toLocaleString('en-AU')} s${sweep.loop ? ', repeating' : ''}, in ${channelWords()} at ${level}.`
      );
    else setStatus(`Playing a ${fmtHz(freq)} Hz ${wave()} wave in ${channelWords()} at ${level}.`);
  }

  function stop(quiet = false): void {
    window.clearTimeout(sweepTimer);
    cancelAnimationFrame(rafId);
    const node = src;
    src = null;
    playing = false;
    if (node && ctx && env) {
      const now = ctx.currentTime;
      env.gain.cancelScheduledValues(now);
      env.gain.setValueAtTime(env.gain.value, now);
      env.gain.linearRampToValueAtTime(0, now + 0.03);
      node.onended = null;
      try {
        node.stop(now + 0.04);
      } catch {
        /* already stopped */
      }
      const old = shape;
      window.setTimeout(() => {
        node.disconnect();
        old?.disconnect();
      }, 120);
    }
    setControls();
    showReadout();
    if (!quiet) setStatus('Stopped.');
  }

  // ---------- Controls ----------

  const PLAY_LABEL: Record<Mode, string> = { tone: 'Play tone', sweep: 'Play sweep', noise: 'Play noise' };

  function setControls(): void {
    playBtn.disabled = !AudioCtx;
    playBtn.textContent = playing ? 'Stop' : PLAY_LABEL[mode];
    playBtn.classList.toggle('btn-primary', !playing);
  }

  function setMode(next: Mode): void {
    if (playing) stop(true);
    mode = next;
    for (const b of modeButtons) {
      const on = b.dataset.toneMode === next;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    }
    for (const p of panels) p.hidden = p.dataset.tonePanel !== next;
    waveSet.hidden = next === 'noise';
    setError('');
    setControls();
    showReadout();
    setStatus(next === 'noise' ? 'Stopped. Pick a noise colour, then press Play noise.' : 'Stopped.');
  }

  for (const b of modeButtons) b.addEventListener('click', () => setMode(b.dataset.toneMode as Mode));

  playBtn.addEventListener('click', () => {
    if (playing) stop();
    else void play();
  });

  for (const r of waveRadios) {
    r.addEventListener('change', () => {
      if (playing && src instanceof OscillatorNode && ctx && shape) {
        src.type = wave();
        shape.gain.setTargetAtTime(SHAPE_GAIN[wave()] ?? 1, ctx.currentTime, 0.01);
        announcePlaying();
      }
    });
  }
  for (const r of noiseRadios) {
    r.addEventListener('change', () => {
      showReadout();
      if (playing && mode === 'noise') {
        stop(true);
        void play();
      }
    });
  }
  for (const r of channelRadios) {
    r.addEventListener('change', () => {
      routeChannel();
      if (playing) announcePlaying();
    });
  }

  function syncVolume(): void {
    const db = Number(volume.value);
    volumeValue.textContent = `${db} dB`;
    volume.setAttribute('aria-valuetext', `${db} decibels`);
    loudNote.hidden = db <= -10;
    if (vol && ctx) vol.gain.setTargetAtTime(dbToGain(db), ctx.currentTime, 0.02);
  }
  volume.addEventListener('input', syncVolume);
  volume.addEventListener('change', () => playing && announcePlaying());

  window.addEventListener('pagehide', () => {
    stop(true);
    void ctx?.close().catch(() => {});
    ctx = null;
  });

  syncVolume();
  setFreq(Number(freqIn.value) || 440, 'other');
  setControls();
  if (!AudioCtx) {
    setError('This browser has no Web Audio support, so it cannot generate tones. Any current version of Chrome, Edge, Firefox or Safari can.');
  }
}
