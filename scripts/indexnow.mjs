#!/usr/bin/env node
/**
 * Tell IndexNow search engines (Bing, Yandex, Seznam, Naver; Google does not
 * use IndexNow) which URLs changed. Run AFTER the deploy is live, because the
 * engines fetch the key file and the pages straight away.
 *
 *   node scripts/indexnow.mjs              new URLs (in dist, not in the live sitemap)
 *                                          plus any whose lastmod is today
 *   node scripts/indexnow.mjs --since 2026-12-01   ...lastmod on or after a date
 *   node scripts/indexnow.mjs --all        every URL in dist/sitemap.xml
 *   node scripts/indexnow.mjs --dry-run    print the list, send nothing
 *
 * The key is the file public/<32 hex chars>.txt whose content is its own name.
 */
import { readFileSync, readdirSync } from 'node:fs';

const HOST = 'privacykit.dev';
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const keyFile = readdirSync('public').find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error('No IndexNow key file (public/<32 hex>.txt) found.');
const key = keyFile.slice(0, -4);

function parseSitemap(xml) {
  return [...xml.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)].map((m) => ({
    loc: m[1],
    lastmod: m[2],
  }));
}

const built = parseSitemap(readFileSync('dist/sitemap.xml', 'utf8'));
let urls;
if (flag('--all')) {
  urls = built.map((u) => u.loc);
} else {
  const since = opt('--since') ?? new Date(Date.now() + 14 * 3600e3).toISOString().slice(0, 10);
  let live = new Set();
  try {
    const res = await fetch(`https://${HOST}/sitemap.xml`, { headers: { 'cache-control': 'no-cache' } });
    if (res.ok) live = new Set(parseSitemap(await res.text()).map((u) => u.loc));
  } catch {
    console.warn('indexnow: could not read the live sitemap; sending lastmod matches only.');
  }
  urls = built.filter((u) => (live.size && !live.has(u.loc)) || (u.lastmod && u.lastmod >= since)).map((u) => u.loc);
}

if (!urls.length) {
  console.log('indexnow: nothing to submit.');
  process.exit(0);
}
console.log(`indexnow: ${urls.length} URL(s)`);
if (flag('--dry-run')) {
  console.log(urls.join('\n'));
  process.exit(0);
}

// The API takes up to 10,000 URLs per request.
for (let i = 0; i < urls.length; i += 10000) {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: HOST,
      key,
      keyLocation: `https://${HOST}/${key}.txt`,
      urlList: urls.slice(i, i + 10000),
    }),
  });
  console.log(`indexnow: HTTP ${res.status} ${res.statusText}`);
  if (res.status >= 400) process.exitCode = 1;
}
