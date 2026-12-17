/**
 * Build-time helpers for the /http-status/ pages: the two-token inline markup
 * used in src/data/http-status.ts, and their JSON-LD.
 */
import { SITE } from '../config/site';
import { HTTP_STATUS_UPDATED, type HttpStatus } from '../data/http-status';

const escapeHtml = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/**
 * Renders `code spans` and [text](href) links to HTML. Everything else is
 * escaped, so data strings can hold <, > and & freely. Code spans are
 * literal: a link inside backticks stays text.
 */
export function inline(text: string): string {
  return text
    .split('`')
    .map((part, i) => {
      const safe = escapeHtml(part);
      if (i % 2 === 1) return `<code>${safe}</code>`;
      return safe.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, href: string) => {
        const external = href.startsWith('http');
        return `<a href="${href}"${external ? ' rel="noopener"' : ''}>${label}</a>`;
      });
    })
    .join('');
}

/** Same text with the markup removed, for meta tags and JSON-LD. */
export function plain(text: string): string {
  return text.replace(/`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
}

const pageUrl = (code: number) => `${SITE.url}/http-status/${code}/`;
const SET_URL = `${SITE.url}/http-status/`;

function definedTerm(s: HttpStatus) {
  return {
    '@type': 'DefinedTerm',
    termCode: String(s.code),
    name: `${s.code} ${s.name}`,
    description: plain(s.short),
    url: pageUrl(s.code),
    inDefinedTermSet: SET_URL,
  };
}

/** TechArticle for one code page, about the status code as a DefinedTerm. */
export function techArticleLd(s: HttpStatus, headline: string, description: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline,
    description,
    url: pageUrl(s.code),
    inLanguage: 'en',
    dateModified: HTTP_STATUS_UPDATED,
    about: definedTerm(s),
    isBasedOn: s.sourceUrl,
    isPartOf: { '@type': 'CollectionPage', name: 'HTTP status codes', url: SET_URL },
    publisher: { '@type': 'Organization', name: SITE.name, url: SITE.url },
  };
}

/** DefinedTermSet for the index: one DefinedTerm per code page. */
export function definedTermSetLd(statuses: HttpStatus[], description: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'DefinedTermSet',
    '@id': SET_URL,
    name: 'HTTP status codes',
    description,
    url: SET_URL,
    inLanguage: 'en',
    dateModified: HTTP_STATUS_UPDATED,
    hasDefinedTerm: statuses.map(definedTerm),
  };
}
