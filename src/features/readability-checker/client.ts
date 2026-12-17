import { $, onInput } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import { showToast } from '../../lib/toast';
import { analyse, score, easeBand, type Analysis, type Scores } from './readability';

const root = document.querySelector<HTMLElement>('[data-tool="readability-checker"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#rdb-input', root)!;
  const note = $('#rdb-note', root)!;
  const marked = $('#rdb-marked', root)!;
  const longest = $<HTMLOListElement>('#rdb-longest', root)!;
  const hardEl = $('#rdb-hard', root)!;
  const set = (id: string, text: string) => {
    $(`#rdb-${id}`, root)!.textContent = text;
  };

  const SAMPLE =
    'Rock pools fill and drain twice a day. At low tide, a single pool on the Bondi platform can hold sea stars, anemones, shore crabs and the occasional blue-ringed octopus, which is small, shy and dangerously venomous, so the safest rule is to look with your eyes and keep your hands out of the water. Wear shoes with grip. Check the tide chart before you go, because the platform floods quickly once the tide turns and the swell can arrive without much warning, particularly in winter when southerly storms push larger sets onto the rocks. Children love it. Bring a hat.';

  /** Above this the highlighted copy of the text is skipped; the scores still cover everything. */
  const MARK_LIMIT = 150_000;

  const f1 = (n: number) => n.toFixed(1);
  const f2 = (n: number) => n.toFixed(2);
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  function gradeBand(g: number): string {
    if (g < 6) return 'Primary school reading level';
    if (g < 9) return 'Around school years 6 to 8';
    if (g < 13) return 'Around school years 9 to 12';
    if (g < 17) return 'University level';
    return 'Postgraduate or specialist level';
  }

  let lastReport = '';

  function reset(): void {
    for (const id of ['ease', 'grade', 'words', 'sentences', 'syllables', 'wps', 'spw', 'complex']) set(id, '–');
    for (const id of ['ease', 'fk', 'fog', 'smog', 'cli', 'ari']) {
      set(`f-${id}`, '–');
      set(`f-${id}-calc`, '');
    }
    set('ease-band', 'Flesch score from 0 to 100');
    set('grade-band', 'Mean of the five grade formulas');
    marked.innerHTML = '<span class="rdb-placeholder">Your text appears here with its longest sentences marked.</span>';
    longest.textContent = '';
    hardEl.textContent = '';
    note.textContent = 'Plain English prose gives the most meaningful scores.';
    lastReport = '';
  }

  function renderMarked(text: string, a: Analysis): void {
    if (text.length > MARK_LIMIT) {
      marked.innerHTML = `<span class="rdb-placeholder">The text is over ${MARK_LIMIT.toLocaleString()} characters, so it is not repeated here. The list below still names the longest sentences.</span>`;
      return;
    }
    let html = '';
    let pos = 0;
    for (const s of a.sentenceList) {
      html += esc(text.slice(pos, s.start));
      const body = esc(text.slice(s.start, s.end));
      if (s.words > 30) html += `<mark class="rdb-vlong" title="${s.words} words">${body}</mark>`;
      else if (s.words > 20) html += `<mark class="rdb-long" title="${s.words} words">${body}</mark>`;
      else html += body;
      pos = s.end;
    }
    html += esc(text.slice(pos));
    marked.innerHTML = html;
  }

  function selectRange(start: number, end: number): void {
    input.focus({ preventScroll: true });
    input.setSelectionRange(start, end);
    const lineHeight = parseFloat(getComputedStyle(input).lineHeight) || 20;
    const line = input.value.slice(0, start).split('\n').length;
    input.scrollTop = Math.max(0, (line - 1) * lineHeight - input.clientHeight / 3);
    input.scrollIntoView({ block: 'nearest' });
  }

  function renderLongest(text: string, a: Analysis): void {
    longest.textContent = '';
    const top = [...a.sentenceList].sort((x, y) => y.words - x.words).slice(0, 5).filter((s) => s.words > 1);
    for (const s of top) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost btn-sm';
      btn.textContent = `${s.words} words`;
      btn.setAttribute('aria-label', `Select this ${s.words}-word sentence in the text box`);
      btn.addEventListener('click', () => selectRange(s.start, s.end));
      const span = document.createElement('span');
      const body = text.slice(s.start, s.end).replace(/\s+/g, ' ');
      span.textContent = body.length > 280 ? `${body.slice(0, 280)}…` : body;
      li.append(btn, span);
      longest.append(li);
    }
  }

  function render(): void {
    const text = input.value;
    const a = analyse(text);
    const sc: Scores | null = score(a);
    if (!sc) {
      reset();
      if (text.trim()) note.textContent = 'No words found yet. The formulas work on English words and sentences.';
      return;
    }
    const wps = a.words / a.sentences;
    const spw = a.syllables / a.words;
    const L = (a.letters / a.words) * 100;
    const S = (a.sentences / a.words) * 100;
    const grades = [sc.fleschKincaid, sc.fog, sc.smog, sc.colemanLiau, sc.ari];
    const avg = grades.reduce((x, y) => x + y, 0) / grades.length;

    set('ease', f1(sc.fleschEase));
    set('ease-band', easeBand(sc.fleschEase));
    set('grade', f1(avg));
    set('grade-band', gradeBand(avg));
    set('words', a.words.toLocaleString());
    set('sentences', a.sentences.toLocaleString());
    set('syllables', a.syllables.toLocaleString());
    set('wps', f1(wps));
    set('spw', f2(spw));
    set('complex', `${a.complex.toLocaleString()} (${f1((100 * a.complex) / a.words)}%)`);

    set('f-ease', f1(sc.fleschEase));
    set('f-fk', `Grade ${f1(sc.fleschKincaid)}`);
    set('f-fog', f1(sc.fog));
    set('f-smog', f1(sc.smog));
    set('f-cli', `Grade ${f1(sc.colemanLiau)}`);
    set('f-ari', `Grade ${f1(sc.ari)}`);

    set('f-ease-calc', `206.835 − 1.015 × ${f2(wps)} − 84.6 × ${f2(spw)} = ${f1(sc.fleschEase)}`);
    set('f-fk-calc', `0.39 × ${f2(wps)} + 11.8 × ${f2(spw)} − 15.59 = ${f1(sc.fleschKincaid)}`);
    set('f-fog-calc', `0.4 × (${f2(wps)} + 100 × ${a.complex} ÷ ${a.words}) = ${f1(sc.fog)}`);
    set(
      'f-smog-calc',
      `1.043 × √(${a.polysyllables} × 30 ÷ ${a.sentences}) + 3.1291 = ${f1(sc.smog)}${a.sentences < 30 ? `  (SMOG expects 30 sentences; this text has ${a.sentences}, so treat it as rough)` : ''}`
    );
    set('f-cli-calc', `0.0588 × ${f2(L)} − 0.296 × ${f2(S)} − 15.8 = ${f1(sc.colemanLiau)}`);
    set('f-ari-calc', `4.71 × ${f2(a.characters / a.words)} + 0.5 × ${f2(wps)} − 21.43 = ${f1(sc.ari)}`);

    note.textContent =
      a.words < 100
        ? `${a.words} words so far. The formulas were built for samples of 100 words or more, so short texts swing a lot.`
        : `${a.words.toLocaleString()} words in ${a.sentences.toLocaleString()} sentences.`;

    renderMarked(text, a);
    renderLongest(text, a);
    const hard = a.hardWords.slice(0, 12).map(([w, n]) => (n > 1 ? `${w} (${n})` : w));
    hardEl.textContent = hard.length ? `Complex words (three or more syllables): ${hard.join(', ')}${a.hardWords.length > 12 ? ', and more' : ''}.` : 'No complex words of three or more syllables.';

    lastReport = [
      `Words: ${a.words}, sentences: ${a.sentences}, syllables: ${a.syllables}`,
      `Flesch Reading Ease: ${f1(sc.fleschEase)} (${easeBand(sc.fleschEase)})`,
      `Flesch-Kincaid Grade: ${f1(sc.fleschKincaid)}`,
      `Gunning Fog: ${f1(sc.fog)}`,
      `SMOG: ${f1(sc.smog)}`,
      `Coleman-Liau: ${f1(sc.colemanLiau)}`,
      `ARI: ${f1(sc.ari)}`,
      `Average grade: ${f1(avg)}`,
    ].join('\n');
  }

  onInput(input, render, 250);

  $('#rdb-sample', root)!.addEventListener('click', () => {
    input.value = SAMPLE;
    render();
  });
  $('#rdb-clear', root)!.addEventListener('click', () => {
    input.value = '';
    reset();
    input.focus();
  });
  $('#rdb-copy', root)!.addEventListener('click', () => {
    if (!lastReport) {
      showToast('Nothing to copy yet: paste some text first', 'error');
      return;
    }
    void copyText(lastReport);
  });

  if (input.value.trim()) render();
}
