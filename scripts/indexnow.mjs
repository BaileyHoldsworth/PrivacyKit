#!/usr/bin/env node
/**
 * Tell IndexNow search engines (Bing, Yandex, Seznam, Naver; Google does not
 * use IndexNow) about the site's URLs. Run AFTER the deploy is live, because
 * the engines fetch the key file and the pages straight away (a POST in the
 * first seconds of a deploy can get a 403; retry a minute later).
 *
 *   node scripts/indexnow.mjs                      every URL in the LIVE sitemap
 *   node scripts/indexnow.mjs --since 2026-12-01   live URLs whose lastmod is on or after a date
 *   node scripts/indexnow.mjs --from-dist          use dist/sitemap.xml instead of the live one
 *   node scripts/indexnow.mjs --dry-run            print the list, send nothing
 *
 * Submitting the whole sitemap is cheap (one request per 10,000 URLs) and is
 * the reliable default: after a deploy the live sitemap already contains the
 * new pages, so diffing against it finds nothing.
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

let entries;
if (flag('--from-dist')) {
  entries = parseSitemap(readFileSync('dist/sitemap.xml', 'utf8'));
} else {
  const res = await fetch(`https://${HOST}/sitemap.xml?nocache=${Date.now()}`);
  if (!res.ok) throw new Error(`indexnow: live sitemap returned HTTP ${res.status}`);
  entries = parseSitemap(await res.text());
}
const since = opt('--since');
const urls = (since ? entries.filter((u) => u.lastmod && u.lastmod >= since) : entries).map((u) => u.loc);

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
