import { $ } from '../../lib/dom';

const root = document.querySelector<HTMLElement>('[data-tool="text-to-speech"]');

const MAX_CHUNK = 220;
const WORDS_PER_MINUTE = 165; // typical synthetic speech at rate 1
const STORE_KEY = 'pk-tts-prefs';

interface Chunk {
  start: number;
  end: number;
}

/** Split into utterance-sized pieces on sentence, then clause, then word
 *  boundaries. Long single utterances stall in some engines (Chrome's online
 *  voices stop after roughly 15 seconds), and short ones make progress and
 *  live setting changes possible. */
function chunkText(text: string): Chunk[] {
  const sentences: Chunk[] = [];
  const Seg = (Intl as unknown as { Segmenter?: typeof Intl.Segmenter }).Segmenter;
  if (Seg) {
    for (const s of new Seg(undefined, { granularity: 'sentence' }).segment(text)) {
      sentences.push({ start: s.index, end: s.index + s.segment.length });
    }
  } else {
    const re = /[^.!?\n]+(?:[.!?]+|\n+|$)\s*/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) && m[0].length) sentences.push({ start: m.index, end: m.index + m[0].length });
  }

  const pieces: Chunk[] = [];
  for (const s of sentences) {
    let { start } = s;
    while (s.end - start > MAX_CHUNK) {
      const window = text.slice(start, start + MAX_CHUNK);
      let cut = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '), window.lastIndexOf(': '));
      if (cut < MAX_CHUNK / 3) cut = window.lastIndexOf(' ');
      if (cut < MAX_CHUNK / 3) cut = MAX_CHUNK - 1;
      pieces.push({ start, end: start + cut + 1 });
      start += cut + 1;
    }
    pieces.push({ start, end: s.end });
  }

  // Merge short neighbours up to the limit, and drop pieces with nothing to say.
  const out: Chunk[] = [];
  for (const p of pieces) {
    if (!/[\p{L}\p{N}]/u.test(text.slice(p.start, p.end))) {
      if (out.length) out[out.length - 1]!.end = p.end;
      continue;
    }
    const last = out[out.length - 1];
    if (last && p.end - last.start <= MAX_CHUNK && !/\n\s*$/.test(text.slice(last.start, last.end))) last.end = p.end;
    else out.push({ ...p });
  }
  return out;
}

if (root) {
  const input = $<HTMLTextAreaElement>('#tts-input', root)!;
  const clearBtn = $<HTMLButtonElement>('#tts-clear', root)!;
  const countEl = $('#tts-count', root)!;
  const langSel = $<HTMLSelectElement>('#tts-lang', root)!;
  const voiceSel = $<HTMLSelectElement>('#tts-voice', root)!;
  const onlineBox = $<HTMLInputElement>('#tts-online', root)!;
  const voiceNote = $('#tts-voice-note', root)!;
  const rate = $<HTMLInputElement>('#tts-rate', root)!;
  const rateValue = $('#tts-rate-value', root)!;
  const pitch = $<HTMLInputElement>('#tts-pitch', root)!;
  const pitchValue = $('#tts-pitch-value', root)!;
  const volume = $<HTMLInputElement>('#tts-volume', root)!;
  const volumeValue = $('#tts-volume-value', root)!;
  const errorEl = $('#tts-error', root)!;
  const speakBtn = $<HTMLButtonElement>('#tts-speak', root)!;
  const pauseBtn = $<HTMLButtonElement>('#tts-pause', root)!;
  const stopBtn = $<HTMLButtonElement>('#tts-stop', root)!;
  const progressEl = $('#tts-progress', root)!;
  const follow = $('#tts-follow', root)!;

  const synth: SpeechSynthesis | undefined = 'speechSynthesis' in window ? window.speechSynthesis : undefined;
  const canSpeak = !!synth && typeof window.SpeechSynthesisUtterance === 'function';

  let voices: SpeechSynthesisVoice[] = [];
  let state: 'idle' | 'speaking' | 'paused' = 'idle';
  let run = 0;
  let spokenText = '';
  let chunks: Chunk[] = [];
  let current = 0;
  let sawBoundary = false;
  let wantedVoice = '';

  const langNames = (() => {
    try {
      return new Intl.DisplayNames(['en-AU'], { type: 'language' });
    } catch {
      return null;
    }
  })();
  const normLang = (l: string) => l.replace('_', '-');
  function langLabel(tag: string): string {
    if (!tag) return 'Unknown language';
    try {
      return langNames?.of(tag) ?? tag;
    } catch {
      return tag;
    }
  }
  const baseLang = (tag: string) => normLang(tag).split('-')[0]!.toLowerCase();

  function provider(v: SpeechSynthesisVoice): string {
    if (/^google/i.test(v.name)) return 'Google';
    if (/microsoft/i.test(v.name)) return 'Microsoft';
    if (/apple|siri/i.test(v.name)) return 'Apple';
    if (/amazon|polly/i.test(v.name)) return 'Amazon';
    return '';
  }

  const setError = (m: string) => {
    errorEl.textContent = m;
  };

  // ---------- Preferences (per-viewer convenience only) ----------

  function loadPrefs(): void {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const p = JSON.parse(raw) as { voice?: string; rate?: number; pitch?: number };
      if (typeof p.voice === 'string') wantedVoice = p.voice;
      if (typeof p.rate === 'number' && p.rate >= 0.5 && p.rate <= 2) rate.value = String(p.rate);
      if (typeof p.pitch === 'number' && p.pitch >= 0 && p.pitch <= 2) pitch.value = String(p.pitch);
    } catch {
      /* storage blocked or malformed; defaults stand */
    }
  }
  function savePrefs(): void {
    try {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({ voice: voiceSel.value || wantedVoice, rate: Number(rate.value), pitch: Number(pitch.value) })
      );
    } catch {
      /* not essential */
    }
  }

  // ---------- Counting ----------

  function updateCount(): void {
    const text = input.value;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const secs = Math.round((words / WORDS_PER_MINUTE) * 60 / Number(rate.value || 1));
    const dur = secs < 60 ? `${secs} s` : `${Math.floor(secs / 60)} min ${secs % 60} s`;
    countEl.textContent = words
      ? `${words.toLocaleString('en-AU')} word${words === 1 ? '' : 's'}, ${text.length.toLocaleString('en-AU')} characters, about ${dur} to read at ${Number(rate.value).toFixed(1)}× speed.`
      : 'No text yet.';
  }

  // ---------- Voices ----------

  function selectedVoice(): SpeechSynthesisVoice | undefined {
    return voices.find((v) => v.voiceURI === voiceSel.value);
  }

  function voiceLabel(v: SpeechSynthesisVoice): string {
    const lang = langLabel(normLang(v.lang));
    if (v.localService) return `${v.name} (${lang})`;
    const who = provider(v);
    return `${v.name} (${lang}), online: text goes to ${who || 'the voice provider'}`;
  }

  function buildLanguages(): void {
    const prev = langSel.value;
    const visible = voices.filter((v) => v.localService || onlineBox.checked);
    const tags = new Map<string, string>();
    for (const v of visible) {
      const base = baseLang(v.lang);
      if (!tags.has(base)) tags.set(base, langLabel(base));
    }
    const sorted = [...tags.entries()].sort((a, b) => a[1].localeCompare(b[1]));
    langSel.replaceChildren(new Option('All languages', ''), ...sorted.map(([tag, name]) => new Option(name, tag)));
    const pageLang = baseLang(navigator.language || 'en');
    if (prev && tags.has(prev)) langSel.value = prev;
    else if (tags.has(pageLang)) langSel.value = pageLang;
    else langSel.value = '';
  }

  function buildVoices(): void {
    const prev = voiceSel.value || wantedVoice;
    const lang = langSel.value;
    const visible = voices
      .filter((v) => v.localService || onlineBox.checked)
      .filter((v) => !lang || baseLang(v.lang) === lang)
      .sort((a, b) => Number(b.localService) - Number(a.localService) || normLang(a.lang).localeCompare(normLang(b.lang)) || a.name.localeCompare(b.name));

    const opts: (HTMLOptionElement | HTMLOptGroupElement)[] = [new Option('System default voice', '')];
    const local = visible.filter((v) => v.localService);
    const online = visible.filter((v) => !v.localService);
    const group = (label: string, list: SpeechSynthesisVoice[]) => {
      if (!list.length) return;
      const g = document.createElement('optgroup');
      g.label = label;
      for (const v of list) g.append(new Option(voiceLabel(v), v.voiceURI));
      opts.push(g);
    };
    group('On this device', local);
    group('Online, text leaves this device', online);
    voiceSel.replaceChildren(...opts);

    const keep = visible.find((v) => v.voiceURI === prev);
    if (keep) voiceSel.value = keep.voiceURI;
    else {
      // Prefer the browser's default if it is visible, then the first local voice.
      const preferred = local.find((v) => v.default) ?? local[0];
      voiceSel.value = preferred?.voiceURI ?? '';
    }
    describeVoices(local.length, online.length);
  }

  function describeVoices(localShown: number, onlineShown: number): void {
    const totalLocal = voices.filter((v) => v.localService).length;
    const totalOnline = voices.length - totalLocal;
    if (!voices.length) {
      voiceNote.textContent =
        'This browser has not offered any voices. On Linux, install a speech engine such as speech-dispatcher with espeak-ng; on other systems, check that a text-to-speech voice is installed in the system settings.';
      return;
    }
    const v = selectedVoice();
    let msg: string;
    if (!totalLocal && !onlineBox.checked) {
      msg = `This browser offers only online voices (${totalOnline}). Tick the box above to list them, knowing that your text will be sent to their provider to be spoken.`;
    } else if (v && !v.localService) {
      msg = `${v.name} is an online voice: when you press Speak, the text is sent to ${provider(v) || 'its provider'} over the internet to be turned into sound. Choose a voice under "On this device" to keep it local.`;
    } else {
      msg = `${localShown} voice${localShown === 1 ? '' : 's'} on this device${
        langSel.value ? ` for ${langLabel(langSel.value)}` : ''
      }${onlineBox.checked ? ` and ${onlineShown} online` : totalOnline ? `; ${totalOnline} online voice${totalOnline === 1 ? ' is hidden because it sends' : 's are hidden because they send'} text off the device` : ''}.`;
    }
    voiceNote.textContent = msg;
  }

  function loadVoices(): void {
    if (!synth) return;
    const list = synth.getVoices();
    if (!list.length && voices.length) return;
    voices = list;
    buildLanguages();
    buildVoices();
    setControls();
  }

  // ---------- Read-along view ----------

  let doneNode: HTMLSpanElement | null = null;
  let markNode: HTMLElement | null = null;
  let restNode: Text | null = null;

  function resetFollow(): void {
    follow.replaceChildren();
    const p = document.createElement('span');
    p.className = 'tts-placeholder';
    p.textContent =
      'The text appears here while it is spoken, with the current word highlighted when the voice reports word positions.';
    follow.append(p);
    doneNode = markNode = restNode = null;
  }

  function showFollow(text: string): void {
    doneNode = document.createElement('span');
    doneNode.className = 'tts-done';
    markNode = document.createElement('mark');
    restNode = document.createTextNode(text);
    follow.replaceChildren(doneNode, markNode, restNode);
    follow.scrollTop = 0;
  }

  function highlight(start: number, end: number): void {
    if (!doneNode || !markNode || !restNode) return;
    doneNode.textContent = spokenText.slice(0, start);
    markNode.textContent = spokenText.slice(start, end);
    restNode.data = spokenText.slice(end);
    // Keep the mark visible inside the pane without scrolling the page.
    const top = markNode.offsetTop - follow.offsetTop;
    if (top < follow.scrollTop || top > follow.scrollTop + follow.clientHeight - 40) {
      follow.scrollTop = Math.max(0, top - follow.clientHeight / 3);
    }
  }

  function wordEnd(from: number): number {
    const m = /^[\p{L}\p{N}\p{M}'’._-]*[\p{L}\p{N}\p{M}]/u.exec(spokenText.slice(from, from + 80));
    return from + (m ? m[0].length : 1);
  }

  // ---------- Speaking ----------

  function setControls(): void {
    const hasText = !!input.value.trim();
    speakBtn.disabled = !canSpeak || !hasText;
    speakBtn.textContent = state === 'idle' ? 'Speak' : 'Start again';
    pauseBtn.disabled = state === 'idle';
    pauseBtn.textContent = state === 'paused' ? 'Resume' : 'Pause';
    stopBtn.disabled = state === 'idle';
  }

  function explainError(code: string, v?: SpeechSynthesisVoice): string {
    switch (code) {
      case 'network':
        return `${v?.name ?? 'This voice'} needs an internet connection, and the request failed. Choose a voice under "On this device" to speak offline.`;
      case 'not-allowed':
        return 'The browser blocked speech because it did not start from a click or tap. Press Speak again.';
      case 'voice-unavailable':
        return 'That voice is no longer available. Pick another one from the list.';
      case 'language-unavailable':
        return 'No installed voice can speak this language. Pick a voice for the language of your text.';
      case 'text-too-long':
        return 'The speech engine rejected a passage as too long. Shorten the text and try again.';
      case 'audio-busy':
      case 'audio-hardware':
        return 'The audio output is busy or unavailable. Check your speakers or headphones and try again.';
      default:
        return `The speech engine stopped with an error${code ? ` (${code})` : ''}. Try another voice.`;
    }
  }

  function finish(message: string): void {
    run++;
    state = 'idle';
    setControls();
    progressEl.textContent = message;
  }

  function speakFrom(index: number): void {
    if (!synth) return;
    const mine = ++run;
    synth.cancel();
    const v = selectedVoice();
    const r = Number(rate.value);
    const p = Number(pitch.value);
    const vol = Number(volume.value);
    current = index;
    for (let i = index; i < chunks.length; i++) {
      const c = chunks[i]!;
      const u = new SpeechSynthesisUtterance(spokenText.slice(c.start, c.end));
      if (v) {
        u.voice = v;
        u.lang = v.lang;
      }
      u.rate = r;
      u.pitch = p;
      u.volume = vol;
      u.onstart = () => {
        if (mine !== run) return;
        current = i;
        progressEl.textContent = `Speaking passage ${i + 1} of ${chunks.length}.`;
        if (!sawBoundary) highlight(c.start, c.end);
      };
      u.onboundary = (e) => {
        if (mine !== run || e.name === 'sentence') return;
        sawBoundary = true;
        const start = c.start + e.charIndex;
        const len = (e as SpeechSynthesisEvent & { charLength?: number }).charLength;
        highlight(start, len ? start + len : wordEnd(start));
      };
      u.onend = () => {
        if (mine !== run || i !== chunks.length - 1) return;
        if (doneNode && markNode && restNode) highlight(spokenText.length, spokenText.length);
        finish(
          `Finished: ${chunks.length} passage${chunks.length === 1 ? '' : 's'} read.${
            sawBoundary ? '' : ' This voice did not report word positions, so passages were highlighted instead of single words.'
          }`
        );
      };
      u.onerror = (e) => {
        if (mine !== run) return;
        const code = (e as SpeechSynthesisErrorEvent).error;
        if (code === 'interrupted' || code === 'canceled') return;
        synth.cancel();
        setError(explainError(code, v));
        finish('Stopped because of an error.');
      };
      synth.speak(u);
    }
    state = 'speaking';
    setControls();
  }

  function speak(): void {
    setError('');
    if (!canSpeak || !synth) return;
    const text = input.value;
    if (!text.trim()) {
      setError('Type or paste some text to read aloud.');
      return;
    }
    const v = selectedVoice();
    if (v && !v.localService && !onlineBox.checked) {
      setError('That voice sends text off the device. Pick a voice under "On this device".');
      return;
    }
    spokenText = text;
    chunks = chunkText(text);
    if (!chunks.length) {
      setError('There are no words to read in that text, only spaces and punctuation.');
      return;
    }
    sawBoundary = false;
    showFollow(text);
    savePrefs();
    speakFrom(0);
  }

  function togglePause(): void {
    if (!synth) return;
    if (state === 'speaking') {
      synth.pause();
      state = 'paused';
      progressEl.textContent = `Paused at passage ${current + 1} of ${chunks.length}.`;
    } else if (state === 'paused') {
      synth.resume();
      state = 'speaking';
      progressEl.textContent = `Speaking passage ${current + 1} of ${chunks.length}.`;
    }
    setControls();
  }

  function stop(): void {
    run++;
    synth?.cancel();
    state = 'idle';
    setControls();
    progressEl.textContent = 'Stopped.';
  }

  // Setting changes while speaking take effect from the passage being read.
  function restartIfSpeaking(): void {
    savePrefs();
    if (state === 'speaking') speakFrom(current);
    else if (state === 'paused') {
      speakFrom(current);
      progressEl.textContent = `Speaking passage ${current + 1} of ${chunks.length} with the new setting.`;
    }
  }

  // ---------- Wiring ----------

  function syncSliders(): void {
    const r = Number(rate.value);
    rateValue.textContent = `${r.toFixed(1)}×`;
    rate.setAttribute('aria-valuetext', `${r.toFixed(1)} times normal speed`);
    const p = Number(pitch.value);
    pitchValue.textContent = p.toFixed(1);
    pitch.setAttribute('aria-valuetext', `${p.toFixed(1)}${p === 1 ? ', normal pitch' : p < 1 ? ', lower' : ', higher'}`);
    const vol = Math.round(Number(volume.value) * 100);
    volumeValue.textContent = `${vol}%`;
    volume.setAttribute('aria-valuetext', `${vol} percent`);
  }

  input.addEventListener('input', () => {
    updateCount();
    setControls();
    if (errorEl.textContent?.startsWith('Type or paste')) setError('');
  });
  clearBtn.addEventListener('click', () => {
    if (state !== 'idle') stop();
    input.value = '';
    updateCount();
    setControls();
    resetFollow();
    input.focus();
  });
  for (const el of [rate, pitch, volume]) {
    el.addEventListener('input', () => {
      syncSliders();
      if (el === rate) updateCount();
    });
    el.addEventListener('change', restartIfSpeaking);
  }
  langSel.addEventListener('change', () => {
    buildVoices();
    restartIfSpeaking();
  });
  voiceSel.addEventListener('change', () => {
    wantedVoice = voiceSel.value;
    describeVoices(
      voices.filter((v) => v.localService && (!langSel.value || baseLang(v.lang) === langSel.value)).length,
      voices.filter((v) => !v.localService && (!langSel.value || baseLang(v.lang) === langSel.value)).length
    );
    restartIfSpeaking();
  });
  onlineBox.addEventListener('change', () => {
    const v = selectedVoice();
    if (!onlineBox.checked && v && !v.localService && state !== 'idle') stop();
    buildLanguages();
    buildVoices();
  });
  speakBtn.addEventListener('click', speak);
  pauseBtn.addEventListener('click', togglePause);
  stopBtn.addEventListener('click', () => {
    stop();
    speakBtn.focus();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      speak();
    }
  });

  window.addEventListener('pagehide', () => {
    run++;
    synth?.cancel();
  });

  loadPrefs();
  syncSliders();
  updateCount();
  if (!canSpeak) {
    setError(
      'This browser has no speech synthesis, so it cannot read text aloud. Current versions of Chrome, Edge, Safari and Firefox on desktop and mobile all include it.'
    );
    voiceNote.textContent = 'No voices are available in this browser.';
  } else {
    // Some engines cancel nothing until asked; clear speech left over from a previous page.
    synth!.cancel();
    loadVoices();
    synth!.addEventListener?.('voiceschanged', loadVoices);
    if (!synth!.addEventListener) synth!.onvoiceschanged = loadVoices;
    // Voices arrive late in some browsers and the event never fires in others.
    window.setTimeout(loadVoices, 600);
    window.setTimeout(() => {
      if (!voices.length) loadVoices();
      if (!voices.length) describeVoices(0, 0);
    }, 2500);
  }
  setControls();
}
