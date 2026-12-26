/**
 * Page families kept out of search engines and ad-free.
 *
 * AdSense rejected the site for "low value content" in December 2026. These
 * families fill one template with different values, so much of their wording
 * repeats from page to page. They stay online and linked for visitors, but
 * carry `noindex`, load no ad code and are left out of the sitemap.
 *
 * To bring a family back once its pages have enough original text, delete its
 * line here: robots tag, ads and sitemap all follow from this list.
 */
const HIDDEN_FAMILIES = [
  'time',
  'cron',
  'chmod',
  'subnet',
  'colors',
  'convert',
  'password-generator',
  'week-numbers',
];

/** Hubs (/time/, /cron/ ...) stay public; these are too short to stand alone. */
const HIDDEN_PAGES = ['/week-numbers/'];

/** `path` is a site path with a trailing slash, e.g. "/chmod/755/". */
export function isHiddenPath(path: string): boolean {
  if (HIDDEN_PAGES.includes(path)) return true;
  const [family, child] = path.split('/').filter(Boolean);
  return Boolean(child) && HIDDEN_FAMILIES.includes(family!);
}
