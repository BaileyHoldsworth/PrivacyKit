/**
 * Readability formulas over plain English text. No DOM, so it can be tested
 * on its own. Syllables are estimated with spelling rules plus a short list of
 * exceptions; no dictionary lookup is involved (see the FAQ on accuracy).
 */

export interface Sentence {
  start: number;
  end: number;
  words: number;
}

export interface Analysis {
  words: number;
  sentences: number;
  syllables: number;
  /** Words of three or more syllables (all of them; SMOG uses this). */
  polysyllables: number;
  /** Gunning Fog's "complex" words: 3+ syllables, not capitalised mid-sentence, not hyphenated, suffixes -es/-ed/-ing ignored. */
  complex: number;
  letters: number;
  /** Letters plus digits, for ARI. */
  characters: number;
  sentenceList: Sentence[];
  /** Complex words with how often each appears, most frequent first. */
  hardWords: [string, number][];
}

export interface Scores {
  fleschEase: number;
  fleschKincaid: number;
  fog: number;
  smog: number;
  colemanLiau: number;
  ari: number;
}

// Words the spelling rules get wrong often enough to matter.
const EXCEPTIONS: Record<string, number> = {
  the: 1, every: 2, everything: 3, everyone: 3, business: 2, businesses: 3, people: 2, area: 3, areas: 3,
  idea: 3, ideas: 3, real: 1, really: 2, create: 2, created: 3, creates: 2, creating: 3, being: 2, science: 2,
  poem: 2, poems: 2, quiet: 2, diet: 2, client: 2, clients: 2, video: 3, radio: 3, piano: 3, police: 2,
  courage: 2, minute: 2, minutes: 2, different: 3, family: 3, families: 3, chocolate: 3, interest: 3,
  interesting: 4, evening: 2, several: 3, beautiful: 3, camera: 3, average: 3, general: 3, natural: 3,
  favourite: 3, favorite: 3, separate: 3, vegetable: 4, comfortable: 4, temperature: 4, especially: 4,
  actually: 4, usually: 4, naive: 2, cooperate: 4, cooperation: 5, reality: 4, society: 4,
  variety: 4, anxiety: 4, alien: 3, period: 3, experience: 4, serious: 3, various: 3,
  previous: 3, obvious: 3, ocean: 2, oceans: 2, someone: 2, sometimes: 2, something: 2, somewhere: 2,
  anyone: 3, whole: 1, where: 1, there: 1, here: 1, were: 1, are: 1, fire: 1, hour: 1, our: 1, iron: 2,
  lion: 2, doing: 2, going: 2, seeing: 2, agreeing: 3, eyes: 1, ones: 1, shoes: 1, does: 1,
  goes: 1, gives: 1, lives: 1, moves: 1, loves: 1, sure: 1, wednesday: 2, australia: 4, australian: 4,
};

/** Estimated syllables in one word. */
export function countSyllables(raw: string): number {
  const word = raw.toLowerCase().replace(/[’']/g, '');
  if (/^\d/.test(word)) return 1;
  const w0 = word.replace(/[^a-z]/g, '');
  if (!w0) return 0;
  const known = EXCEPTIONS[w0];
  if (known) return known;
  if (w0.length <= 3) return 1;
  let w = w0;
  // A silent e before a suffix: lately, movement, careful, careless, likeness.
  w = w.replace(/([^aeiouy])e(ly|ment|ful|less|ness)$/, '$1$2');
  // Silent endings: a final e (but not "-le" as in table), "-es" after a
  // non-sibilant (makes, not boxes or places), and "-ed" not after d or t.
  w = w.replace(/(?:[^laeiouysxzcgh]es|[^dt]ed|[^laeiouy]e)$/, (m) => m[0]!);
  w = w.replace(/^y/, '');
  // A u after q, or after g before another vowel, is a consonant sound (quite, guard).
  w = w.replace(/qu/g, 'q').replace(/gu(?=[aeiouy])/g, 'g');
  // A y between vowels is a consonant (player, mayor, buyer).
  w = w.replace(/([aeiou])y(?=[aeiou])/g, '$1_');
  const groups = w.match(/[aeiouy]+/g) ?? [];
  let n = groups.length;
  // Vowel pairs that are usually two syllables: "ia" (media), "io" (radio
  // aside), "eo" (video), "ua" (actual), "uo", "iu"; "-ian", "-ious" handled by them.
  for (const g of groups) if (/(?:ia|io|eo|ua|uo|iu|ii)/.test(g) && !/(?:tio|sio|cio|cia|tia|gio|gia|xio)/.test(w)) n++;
  // "oe" before a consonant is usually two sounds (poet, poetry).
  if (/oe[^aeiouys]/.test(w)) n++;
  // A final "sm" or "thm" carries its own syllable (prism, tourism, rhythm).
  if (/(?:sm|thm)s?$/.test(w0)) n++;
  return Math.max(1, n);
}

function syllablesFor(word: string): number {
  // Hyphenated compounds and contractions: sum the parts.
  return word
    .split(/[-–]/)
    .filter(Boolean)
    .reduce((sum, part) => sum + countSyllables(part), 0) || 1;
}

const ABBREVIATIONS = new Set(
  'mr mrs ms dr prof sr jr st mt vs etc eg ie e.g i.e a.m p.m no nos fig figs approx dept est inc ltd co corp ave rd jan feb mar apr jun jul aug sep sept oct nov dec'.split(' ')
);

const WORD_RE = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

/** Sentence boundaries: . ! ? (not after a known abbreviation or an initial), blank lines, and list items. */
export function splitSentences(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start = 0;
  const push = (end: number) => {
    const slice = text.slice(start, end);
    if (/[\p{L}\p{N}]/u.test(slice)) {
      const lead = slice.length - slice.trimStart().length;
      out.push({ start: start + lead, end: start + slice.trimEnd().length });
    }
    start = end;
  };
  const re = /([.!?…]+)(["'”’)\]]*)(?=\s|$)|\n[ \t]*\n|\n(?=[ \t]*(?:[-*•]|\d+[.)])\s)/g;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m[1]) {
      if (m[1] === '.') {
        const before = text.slice(Math.max(0, m.index - 12), m.index);
        const prevWord = /([\p{L}.]+)$/u.exec(before)?.[1]?.toLowerCase() ?? '';
        if (ABBREVIATIONS.has(prevWord) || /^\p{Lu}$/u.test(/(\p{L}+)$/u.exec(before)?.[1] ?? '') && /(?:^|\s)\p{Lu}$/u.test(before)) {
          continue;
        }
      }
      push(m.index + m[0].length);
    } else {
      push(m.index);
    }
  }
  push(text.length);
  return out;
}

export function analyse(text: string): Analysis {
  const spans = splitSentences(text);
  const sentenceList: Sentence[] = [];
  let words = 0;
  let syllables = 0;
  let polysyllables = 0;
  let complex = 0;
  let letters = 0;
  let characters = 0;
  const hard = new Map<string, number>();

  for (const span of spans) {
    const slice = text.slice(span.start, span.end);
    let count = 0;
    for (const m of slice.matchAll(WORD_RE)) {
      const word = m[0];
      count++;
      const s = syllablesFor(word);
      syllables += s;
      const l = (word.match(/\p{L}/gu) ?? []).length;
      letters += l;
      characters += (word.match(/[\p{L}\p{N}]/gu) ?? []).length;
      if (s >= 3) {
        polysyllables++;
        const lower = word.toLowerCase();
        const stem = lower.replace(/(?:es|ed|ing)$/, '');
        const capitalisedMidSentence = count > 1 && /^\p{Lu}/u.test(word);
        if (!word.includes('-') && !capitalisedMidSentence && syllablesFor(stem) >= 3) {
          complex++;
          hard.set(lower, (hard.get(lower) ?? 0) + 1);
        }
      }
    }
    if (count) {
      words += count;
      sentenceList.push({ start: span.start, end: span.end, words: count });
    }
  }

  const hardWords = [...hard].sort((a, b) => b[1] - a[1] || syllablesFor(b[0]) - syllablesFor(a[0]) || a[0].localeCompare(b[0]));
  return { words, sentences: sentenceList.length, syllables, polysyllables, complex, letters, characters, sentenceList, hardWords };
}

export function score(a: Analysis): Scores | null {
  if (!a.words || !a.sentences) return null;
  const wps = a.words / a.sentences;
  const spw = a.syllables / a.words;
  return {
    fleschEase: 206.835 - 1.015 * wps - 84.6 * spw,
    fleschKincaid: 0.39 * wps + 11.8 * spw - 15.59,
    fog: 0.4 * (wps + (100 * a.complex) / a.words),
    smog: 1.043 * Math.sqrt((a.polysyllables * 30) / a.sentences) + 3.1291,
    colemanLiau: 0.0588 * ((a.letters / a.words) * 100) - 0.296 * ((a.sentences / a.words) * 100) - 15.8,
    ari: 4.71 * (a.characters / a.words) + 0.5 * wps - 21.43,
  };
}

/** The conventional Flesch Reading Ease bands. */
export function easeBand(s: number): string {
  if (s >= 90) return 'Very easy (US grade 5)';
  if (s >= 80) return 'Easy (grade 6)';
  if (s >= 70) return 'Fairly easy (grade 7)';
  if (s >= 60) return 'Plain English (grades 8 to 9)';
  if (s >= 50) return 'Fairly difficult (grades 10 to 12)';
  if (s >= 30) return 'Difficult (university level)';
  return 'Very difficult (graduate level)';
}
