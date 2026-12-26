/**
 * JSON-LD builders (build-time only). 2026 policy: WebApplication,
 * BreadcrumbList, Organization, WebSite, Article, CollectionPage (+ ItemList)
 * and WebPage are worth emitting; FAQPage and HowTo are NOT (rich results
 * removed). FAQs stay visible text.
 *
 * Every node links into one graph by @id: a single Organization and WebSite
 * (full nodes on the homepage, references everywhere else), each tool's
 * WebApplication at /tools/<slug>/#app, and programmatic pages pointing at
 * the tool they belong to. No aggregateRating or review: none are real, and
 * inventing them would be spammy structured data.
 */
import { SITE } from '../config/site';

export const ORG_ID = `${SITE.url}/#organization`;
export const SITE_ID = `${SITE.url}/#website`;
const orgRef = { '@id': ORG_ID };
const siteRef = { '@id': SITE_ID };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const abs = (path: string) => `${SITE.url}${path}`;

/** Trim to at most `max` characters on a word boundary (no mid-word cuts). */
export function clip(text: string, max = 160): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > 60 ? cut.slice(0, at) : text.slice(0, max)).replace(/[,;:.\s]+$/, '')}.`;
}

/** The person behind the site; the visible bio is on the About page. */
export function personLd() {
  return {
    '@type': 'Person',
    '@id': abs(SITE.author.path),
    name: SITE.author.name,
    url: abs(SITE.author.path),
  };
}

export function organizationLd() {
  const sameAs = [SITE.koFiUrl].filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': ORG_ID,
    name: SITE.name,
    alternateName: 'privacykit.dev',
    url: `${SITE.url}/`,
    description: SITE.tagline,
    founder: personLd(),
    logo: {
      '@type': 'ImageObject',
      url: `${SITE.url}/icons/icon-512.png`,
      width: 512,
      height: 512,
    },
    ...(sameAs.length ? { sameAs } : {}),
    ...(SITE.contactEmail
      ? {
          contactPoint: {
            '@type': 'ContactPoint',
            contactType: 'customer support',
            email: SITE.contactEmail,
            url: abs('/contact/'),
          },
        }
      : {}),
  };
}

export function webSiteLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': SITE_ID,
    name: SITE.name,
    url: `${SITE.url}/`,
    description: SITE.description,
    inLanguage: 'en',
    publisher: orgRef,
  };
}

/**
 * A tool page (/tools/<slug>/). A slug containing a slash is treated as a
 * full path (legacy programmatic callers); new programmatic pages should use
 * toolVariantPageLd instead so they don't mint duplicate app entities.
 */
export function softwareApplicationLd(tool: {
  name: string;
  description: string;
  slug: string;
  jsonLdCategory: string;
  updated?: Date;
}) {
  const url = tool.slug.includes('/') ? abs(`/${tool.slug}/`) : abs(`/tools/${tool.slug}/`);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    '@id': `${url}#app`,
    name: tool.name,
    url,
    description: tool.description,
    applicationCategory: tool.jsonLdCategory,
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    inLanguage: 'en',
    isAccessibleForFree: true,
    ...(tool.updated ? { dateModified: iso(tool.updated) } : {}),
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    isPartOf: siteRef,
    publisher: orgRef,
  };
}

/**
 * A programmatic page (/cron/, /colors/, /convert/, /password-generator/,
 * /time/, /http-status/, ...): a WebPage about the parent tool's app node.
 */
export function toolVariantPageLd(p: {
  name: string;
  description: string;
  path: string;
  /** Slug of the /tools/<slug>/ page this page belongs to. */
  parentToolSlug?: string;
  updated?: Date;
}) {
  const url = abs(p.path);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    name: p.name,
    url,
    description: p.description,
    inLanguage: 'en',
    isPartOf: siteRef,
    ...(p.parentToolSlug ? { about: { '@id': `${abs(`/tools/${p.parentToolSlug}/`)}#app` } } : {}),
    publisher: orgRef,
    ...(p.updated ? { dateModified: iso(p.updated) } : {}),
  };
}

export function breadcrumbLd(crumbs: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: abs(c.path),
    })),
  };
}

export function articleLd(guide: {
  title: string;
  description: string;
  slug: string;
  updated: Date;
  published?: Date;
  /** Site path of a >=1200px-wide image, e.g. the guide's OG card. */
  image?: string;
}) {
  const url = abs(`/guides/${guide.slug}/`);
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${url}#article`,
    headline: guide.title.slice(0, 110),
    description: guide.description,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    datePublished: iso(guide.published ?? guide.updated),
    dateModified: iso(guide.updated),
    inLanguage: 'en',
    image: [abs(guide.image ?? `/og/guides/${guide.slug}.png`)],
    author: personLd(),
    publisher: orgRef,
    isPartOf: siteRef,
  };
}

export function collectionPageLd(page: {
  name: string;
  description: string;
  path: string;
  items?: { name: string; path: string }[];
}) {
  const url = abs(page.path);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${url}#webpage`,
    name: page.name,
    description: page.description,
    url,
    inLanguage: 'en',
    isPartOf: siteRef,
    publisher: orgRef,
    ...(page.items?.length
      ? {
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: page.items.length,
            itemListElement: page.items.map((it, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: it.name,
              url: abs(it.path),
            })),
          },
        }
      : {}),
  };
}

export function aboutPageLd(page: { name: string; description: string; path: string }) {
  const url = abs(page.path);
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    '@id': `${url}#webpage`,
    name: page.name,
    description: page.description,
    url,
    inLanguage: 'en',
    isPartOf: siteRef,
    about: orgRef,
  };
}
