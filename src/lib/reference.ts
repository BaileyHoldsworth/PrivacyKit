/**
 * Build-time helpers for the programmatic reference pages (/port/, /subnet/).
 * TechArticle JSON-LD plus guards that fail the build when a generated title
 * or description breaks the site rules, so a bad row can never ship quietly.
 */
import { SITE } from '../config/site';

const SUFFIX = ' | PrivacyKit';
const TITLE_MAX = 65;
const DESC_MIN = 120;
const DESC_MAX = 165;
// Em-dash and arrow glyphs are banned in visible copy (docs/voice.md).
const BANNED = /[—←-⇿⟰-⟿⤀-⥿]/;

/** The first candidate that fits the 65-character cap once the suffix is added. */
export function fitTitle(candidates: string[], where: string): string {
  for (const c of candidates) {
    const t = `${c}${SUFFIX}`;
    if (t.length <= TITLE_MAX) return assertCopy(t, where);
  }
  throw new Error(`${where}: no title candidate fits ${TITLE_MAX} characters: ${candidates.join(' / ')}`);
}

/** The first head + tail combination inside 120-165 characters. */
export function fitDescription(head: string, tails: string[], where: string): string {
  for (const tail of tails) {
    const d = `${head}${tail}`;
    if (d.length >= DESC_MIN && d.length <= DESC_MAX) return assertCopy(d, where);
  }
  throw new Error(`${where}: no description fits ${DESC_MIN}-${DESC_MAX} characters (head is ${head.length}): ${head}`);
}

/** Throws if visible copy contains an em-dash or arrow glyph. */
export function assertCopy(text: string, where: string): string {
  if (BANNED.test(text)) throw new Error(`${where}: banned glyph in "${text}"`);
  return text;
}

export function techArticleLd(page: {
  headline: string;
  description: string;
  path: string;
  updated: string;
  about?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: page.headline,
    description: page.description,
    url: `${SITE.url}${page.path}`,
    mainEntityOfPage: `${SITE.url}${page.path}`,
    dateModified: page.updated,
    inLanguage: 'en',
    ...(page.about ? { about: { '@type': 'Thing', name: page.about } } : {}),
    publisher: { '@type': 'Organization', name: SITE.name, url: SITE.url },
  };
}

/** "16,777,216" style grouping, matching the rest of the site. */
export function fmtInt(n: number): string {
  return n.toLocaleString('en-AU');
}
