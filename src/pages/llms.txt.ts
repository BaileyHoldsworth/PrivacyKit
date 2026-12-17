import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { SITE } from '../config/site';
import { CATEGORIES } from '../config/categories';

/**
 * /llms.txt (llmstxt.org): a plain Markdown map of the site for AI assistants.
 * Built from the same collections as the sitemap, so new tools, guides and
 * categories appear automatically. Optional and ignored by Google.
 */
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export const GET: APIRoute = async () => {
  const tools = (await getCollection('tools')).sort((a, b) => a.data.name.localeCompare(b.data.name));
  const guides = (await getCollection('guides')).sort((a, b) => a.data.title.localeCompare(b.data.title));
  const local = tools.filter((t) => t.data.privacy === 'local').length;
  const remote = tools.length - local;

  const out: string[] = [
    `# ${SITE.name}`,
    '',
    `> ${SITE.name} (${SITE.url}) is a free collection of ${tools.length} privacy and developer tools that run in the web browser. ${local} of them process input entirely on the user's device; the other ${remote} call a named external service, which each of those pages states before you use it. No signup, no uploads, no accounts.`,
    '',
    'Each tool page has the working tool first, then numbered usage steps, a "How it works" section with a worked example, use cases and limitations, and an FAQ. Guides explain the underlying ideas in depth.',
    '',
  ];

  for (const c of CATEGORIES) {
    const inCat = tools.filter((t) => t.data.category === c.slug);
    if (inCat.length === 0) continue;
    out.push(`## ${c.name}`, '', oneLine(c.description), '');
    for (const t of inCat) {
      const net = t.data.privacy === 'external-api' ? ` Network use: ${oneLine(t.data.apiNote ?? '')}` : '';
      out.push(`- [${t.data.name}](${SITE.url}/tools/${t.id}/): ${oneLine(t.data.description)}${net}`);
    }
    out.push('');
  }

  out.push('## Guides', '');
  for (const g of guides) out.push(`- [${g.data.title}](${SITE.url}/guides/${g.id}/): ${oneLine(g.data.description)}`);

  out.push(
    '',
    '## Reference pages',
    '',
    `- [Time zone conversions](${SITE.url}/time/): pair pages such as EST to PST, with live clocks and daylight saving dates`,
    `- [Cron expression examples](${SITE.url}/cron/): common crontab schedules explained field by field`,
    `- [Color hex codes](${SITE.url}/colors/): popular named colours in HEX, RGB, HSL and OKLCH`,
    `- [Number base conversions](${SITE.url}/convert/): worked binary, hex and decimal conversions`,
    `- [Passwords by length](${SITE.url}/password-generator/): password generator presets with their entropy`,
    `- [chmod permissions](${SITE.url}/chmod/): common Unix permission modes such as 755, 644 and 600 explained`,
    `- [Week numbers by year](${SITE.url}/week-numbers/): every ISO week with its dates, 2025 to 2030`,
    `- [Subnet cheat sheet](${SITE.url}/subnet/): every CIDR prefix from /0 to /32 with masks and host counts`,
    `- [Port numbers](${SITE.url}/port/): what commonly used TCP and UDP ports are for and whether to expose them`,
    `- [HTTP status codes](${SITE.url}/http-status/): every registered status code with causes, fixes and example responses`,
    '',
    '## Optional',
    '',
    `- [About ${SITE.name}](${SITE.url}/about/): who builds the site, the client-side promise, and how it is funded`,
    `- [Privacy policy](${SITE.url}/privacy-policy/): exactly what each network-using tool sends, and to whom`,
    `- [All tools](${SITE.url}/tools/): every tool grouped by category`,
    `- [Sitemap](${SITE.url}/sitemap.xml)`,
    '',
  );

  return new Response(out.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
