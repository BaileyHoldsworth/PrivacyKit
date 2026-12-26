import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SITE } from '../config/site';
import { CATEGORIES } from '../config/categories';
import { isHiddenPath } from '../config/visibility';
import { CRON_PRESETS } from '../data/cron-presets';
import { PASSWORD_PRESETS } from '../data/password-presets';
import { COLOR_PRESETS } from '../data/color-presets';
import { BASE_PRESETS } from '../data/base-presets';
import { TIMEZONE_PAIRS } from '../data/timezone-pairs';
import { CHMOD_MODES } from '../data/chmod-modes';
import { WEEK_YEARS } from '../data/week-years';
import { PAGE_PREFIXES, SUBNET_UPDATED } from '../data/subnets';
import { PORTS, PORTS_UPDATED } from '../data/ports';
import { HTTP_STATUSES, HTTP_STATUS_UPDATED } from '../data/http-status';

/**
 * Hand-rolled sitemap so <lastmod> only ever comes from truthful per-entry
 * `updated` frontmatter. Static pages carry no lastmod at all — we don't
 * track their edit dates, and an invented date is worse than none.
 * No changefreq/priority: Google ignores both.
 */

const STATIC_PAGES = [
  '/',
  '/tools/',
  '/guides/',
  '/about/',
  '/contact/',
  '/privacy-policy/',
  '/terms/',
  '/affiliate-disclosure/',
  '/licenses/',
  // Programmatic family hubs.
  '/time/',
  '/cron/',
  '/colors/',
  '/convert/',
  '/password-generator/',
  '/chmod/',
  '/week-numbers/',
];

interface SitemapEntry {
  path: string;
  lastmod?: string;
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function escapeXml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll("'", '&apos;')
    .replaceAll('"', '&quot;');
}

export const GET: APIRoute = async () => {
  const tools = await getCollection('tools');
  const guides = await getCollection('guides');

  const entries: SitemapEntry[] = [
    ...STATIC_PAGES.map((path) => ({ path })),
    // Only categories that have tools; an empty hub is a thin page.
    ...CATEGORIES.filter((c) => tools.some((t) => t.data.category === c.slug)).map((c) => ({
      path: `/category/${c.slug}/`,
    })),
    ...tools.map((t) => ({
      path: `/tools/${t.id}/`,
      lastmod: toIsoDate(t.data.updated),
    })),
    ...guides.map((g) => ({
      path: `/guides/${g.id}/`,
      lastmod: toIsoDate(g.data.updated),
    })),
    ...CRON_PRESETS.map((p) => ({ path: `/cron/${p.slug}/` })),
    ...PASSWORD_PRESETS.map((p) => ({ path: `/password-generator/${p.slug}/` })),
    ...COLOR_PRESETS.map((p) => ({ path: `/colors/${p.slug}/` })),
    ...BASE_PRESETS.map((p) => ({ path: `/convert/${p.slug}/` })),
    ...TIMEZONE_PAIRS.map((p) => ({ path: `/time/${p.slug}/` })),
    ...CHMOD_MODES.map((m) => ({ path: `/chmod/${m.mode}/` })),
    ...WEEK_YEARS.map((y) => ({ path: `/week-numbers/${y}/` })),
    { path: '/subnet/', lastmod: SUBNET_UPDATED },
    ...PAGE_PREFIXES.map((p) => ({ path: `/subnet/${p}/`, lastmod: SUBNET_UPDATED })),
    { path: '/port/', lastmod: PORTS_UPDATED },
    ...PORTS.map((p) => ({ path: `/port/${p.port}/`, lastmod: PORTS_UPDATED })),
    { path: '/http-status/', lastmod: HTTP_STATUS_UPDATED },
    ...HTTP_STATUSES.map((s) => ({ path: `/http-status/${s.code}/`, lastmod: HTTP_STATUS_UPDATED })),
  ];

  const urls = entries
    // noindex pages don't belong in a sitemap.
    .filter((e) => !isHiddenPath(e.path))
    .map((e) => {
      const loc = `<loc>${escapeXml(`${SITE.url}${e.path}`)}</loc>`;
      const lastmod = e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : '';
      return `  <url>${loc}${lastmod}</url>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
