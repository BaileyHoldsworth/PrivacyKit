---
name: Robots.txt Generator
title: 'Robots.txt Generator: Block AI Bots and Test Rules | PrivacyKit'
description: 'Robots.txt generator with one-click rules for GPTBot, ClaudeBot and ten more AI crawlers, plus an RFC 9309 tester for any URL. Runs in your browser.'
category: developer
keywords:
  - robots.txt generator
  - robots txt generator
  - robots.txt tester
  - robots.txt checker
  - block ai crawlers robots.txt
  - block gptbot
  - disallow all robots.txt
  - robots.txt validator
  - create robots.txt
  - robots.txt ai bots
icon: robot
related:
  - meta-tag-generator
  - serp-snippet-preview
  - open-graph-preview
  - regex-tester
  - url-encoder-decoder
  - slug-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I block AI crawlers with robots.txt?"
    a: >-
      Blocking an AI crawler takes a group that names its token followed by
      Disallow: /, for example "User-agent: GPTBot" then "Disallow: /". Several
      tokens can share one group, which is how the generator writes them. Decide
      between training and search first: blocking GPTBot, ClaudeBot, CCBot or
      Google-Extended keeps pages out of model training, while blocking
      OAI-SearchBot, Claude-SearchBot or PerplexityBot also removes the site
      from those assistants' search answers.
  - q: "Does blocking Google-Extended remove my site from AI Overviews?"
    a: >-
      Blocking Google-Extended does not remove a site from AI Overviews.
      Google-Extended only controls whether pages Googlebot fetches may be used
      to train Gemini models and to ground Gemini's answers. AI Overviews and AI
      Mode are part of Google Search, so they follow Googlebot's access and the
      snippet rules (nosnippet, max-snippet) in your pages' robots meta tags.
  - q: "Does a Disallow rule stop a page being indexed?"
    a: >-
      A Disallow rule stops compliant crawlers fetching a page, but it does not
      keep the page out of Google's index. If other pages link to a blocked URL,
      Google can still list the bare address without a snippet. To keep a page
      out, allow crawling and add a noindex robots meta tag or X-Robots-Tag
      header. Google stopped honouring noindex lines inside robots.txt in
      September 2019.
  - q: "How does Google decide between Allow and Disallow rules?"
    a: >-
      Google follows the most specific matching rule, meaning the one with the
      longest path, and picks Allow when an Allow and a Disallow of equal length
      both match. Order in the file makes no difference. With "Disallow:
      /drafts/" (8 characters) and "Allow: /drafts/public-" (15 characters),
      the URL /drafts/public-launch-notes is allowed, while /drafts/q3-plan is
      blocked.
  - q: "Does Google respect crawl-delay in robots.txt?"
    a: >-
      Googlebot ignores the Crawl-delay line. Google sets its own crawl rate
      from how quickly a server responds and backs off when it receives 500,
      503 or 429 errors, which is the way to slow it down in an emergency.
      Bingbot does honour Crawl-delay, and Anthropic documents that ClaudeBot
      does too.
  - q: "Where does the robots.txt file go?"
    a: >-
      The robots.txt file goes at the root of each host, such as
      https://shop.example/robots.txt; a copy in a subfolder is never read.
      Every subdomain needs its own file, so blog.shop.example is not covered by
      the one on shop.example. Google reads the first 500 KiB, usually caches
      the file for up to 24 hours, and treats a missing file (404) as
      permission to crawl everything.
  - q: "Do all bots obey robots.txt?"
    a: >-
      Not all bots obey robots.txt, because the file is a published request,
      not access control. Search engines and the AI companies listed here say
      their crawlers follow it, with exceptions: OpenAI says robots.txt may not
      apply to ChatGPT-User visits that a person triggers, and site owners have
      reported Bytespider ignoring it. Use a login or firewall rules for
      anything that must stay private.
---

This robots.txt generator builds the plain-text file that tells crawlers which parts of a site to leave alone, with ready-made rules for twelve AI crawlers and training tokens. Its second tab tests any robots.txt you paste: give it a URL and a crawler name and it says Allowed or Blocked, and which line decided it.

## How to use

1. In **All crawlers**, list the paths every bot should skip under **Disallow**, one per line, and any exceptions under **Allow**. **Block everything** suits a staging site.
2. Tick the **AI crawlers** to block, or press **Block AI training** to stop the training crawlers while leaving AI search and user-requested fetchers alone.
3. Press **Add a group** to give one crawler, such as Bingbot, its own rules.
4. Add your **Sitemap** URL, read **Checks**, then **Copy** or **Download** the file and upload it to your site's root.
5. Press **Test this file**, or open **Test a robots.txt** and paste your live file. Enter a URL or path and a crawler token; the verdict updates as you type.

## How it works

A robots.txt file is a list of groups, each naming one or more crawlers followed by Allow and Disallow rules, and the tester evaluates it with the matching rules of [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html), the 2022 standard that Google's own parser follows. It works in four steps:

1. **Pick the group.** Crawler names are compared without regard to case. Every group that names the crawler is merged into one; if none does, the `*` group applies. Googlebot-Image, -News and -Video fall back to a `googlebot` group first, as Google documents.
2. **Normalise the path.** Only the path and query are compared. Characters outside ASCII are percent-encoded, and escapes of plain letters such as `%61` are decoded, so equivalent spellings match.
3. **Find matching rules.** A rule matches from the start of the path, `*` stands for any run of characters, and a final `$` means the path must end there.
4. **Choose the winner.** The longest matching rule decides, counted in characters including `*` and `$`. A tie goes to Allow.

Try the sample file with the crawler Bingbot. No group names Bingbot, so the `*` group applies. The path /search/help matches both `Disallow: /search` (7 characters) and `Allow: /search/help$` (13), so it is allowed. Add a page, /search/help/returns, and the `$` no longer fits, leaving only the Disallow: blocked. /products/boots?sort=price is caught by `Disallow: /*?sort=`.

| Token | Operator | Used for |
|---|---|---|
| GPTBot, ClaudeBot, CCBot, Bytespider, meta-externalagent | OpenAI, Anthropic, Common Crawl, ByteDance, Meta | Collecting training data |
| Google-Extended, Applebot-Extended | Google, Apple | Training opt-out tokens, not separate crawlers |
| OAI-SearchBot, Claude-SearchBot, PerplexityBot | OpenAI, Anthropic, Perplexity | AI search indexes |
| ChatGPT-User, Claude-User | OpenAI, Anthropic | Fetches a person asked for |

## Use cases & limitations

Site owners use the generator to opt out of AI training without vanishing from search, developers to keep staging and faceted-search URLs out of crawl budgets, and SEO auditors to explain why a page was never crawled. Pair it with the [meta tag generator](/tools/meta-tag-generator/) when the real goal is noindex rather than a crawl block.

The tester does not download anything, so paste the live file from yourdomain/robots.txt. It applies Google's reading of the standard; a few older crawlers still follow the first matching rule or ignore `*` and `$`, so test unusual patterns against the crawler you care about. And robots.txt is voluntary: it cannot stop a scraper that chooses to ignore it.
