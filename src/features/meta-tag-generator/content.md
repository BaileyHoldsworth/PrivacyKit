---
name: Meta Tag Generator
title: 'Meta Tag Generator: SEO, Open Graph & X Cards | PrivacyKit'
description: 'Meta tag generator for title, description, canonical, robots, Open Graph and X cards, with pixel-width counters and checks for mistakes. Runs in your browser.'
category: developer
keywords:
  - meta tag generator
  - seo meta tags
  - meta description generator
  - open graph tag generator
  - twitter card generator
  - robots meta tag
  - html meta tags
  - og tags generator
  - meta title length checker
  - canonical tag generator
icon: tags
related:
  - serp-snippet-preview
  - open-graph-preview
  - robots-txt-generator
  - favicon-generator
  - slug-generator
  - html-entities
  - url-cleaner
  - placeholder-image-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How long should a meta title be?"
    a: >-
      A meta title of 50 to 60 characters usually fits, but Google cuts title
      links by pixel width, about 600 px on desktop, not by character count.
      Letters differ a lot: "illicit lilies" (14 characters) measures about
      82 px in 20 px Arial, while "WOMBAT MOWING" (13 characters) measures
      about 182 px. A title full of capitals and wide letters can be cut at 45
      characters; a lowercase one can run past 65. The counter under the title
      field shows both figures.
  - q: "How long should a meta description be?"
    a: >-
      A meta description of roughly 120 to 155 characters suits most pages.
      Google sets no maximum and trims the snippet to fit the screen: about
      920 px of 14 px text on desktop and about 680 px on mobile, which is
      near 150 and 120 characters of ordinary prose. Put the point of the
      page first so a mobile cut loses only detail. Google also writes its own
      snippet from the page whenever that matches the search better.
  - q: "Does Google still use the meta keywords tag?"
    a: >-
      Google does not use the meta keywords tag, and said so publicly in
      September 2009. Bing has said a stuffed keywords tag is more likely to
      be read as a spam signal than as a ranking signal. The tag also hands
      competitors your keyword list, so this generator leaves it out.
  - q: "What is the difference between Open Graph and Twitter card tags?"
    a: >-
      Open Graph tags (og:title, og:image and the rest) are a protocol
      Facebook published in 2010, and most apps read them for link previews:
      LinkedIn, Slack, Discord, WhatsApp and iMessage among them. Twitter card
      tags are X's own set. X falls back to og:title, og:description and
      og:image when the twitter: versions are missing, so the only X tag most
      pages need is twitter:card, plus twitter:site for the account handle.
  - q: "Should I use noindex or robots.txt to keep a page out of Google?"
    a: >-
      Use noindex to keep a page out of Google's results. A robots.txt
      Disallow only stops crawling, and a blocked URL can still be indexed,
      without a snippet, if other sites link to it. Worse, Google cannot see a
      noindex tag on a page it is not allowed to fetch, so combining the two
      keeps the page in the index. Allow crawling and set the Indexing field
      to noindex.
  - q: "What does max-image-preview:large do?"
    a: >-
      max-image-preview:large allows Google to show images from the page at
      full width in results. Google Discover shows large preview images only
      for pages that allow them, and its documentation recommends this
      setting, so the generator includes it by default. Use standard for a
      thumbnail-sized preview or none to show no image preview at all.
  - q: "Do meta tags affect Google's AI Overviews?"
    a: >-
      The robots meta rules do affect Google's AI Overviews and AI Mode.
      Google applies nosnippet and max-snippet to those features as well as to
      ordinary snippets, so max-snippet:0 limits both, and noindex removes the
      page from all of them. The title and description tags themselves have no
      special role there. The Google-Extended token in robots.txt is a
      separate control that covers Gemini training and grounding, not Search.
  - q: "Is anything I type into the meta tag generator sent to a server?"
    a: >-
      The meta tag generator sends nothing anywhere. The HTML is assembled by
      string templates in this page, and pixel widths come from a canvas
      measuring text in your browser. The tool never fetches your page or
      image URLs; they are only written into the output, so it works for a
      site that is not live yet.
---

This meta tag generator writes the `<head>` tags that decide how a page appears in search results and link previews: title, meta description, canonical URL, robots rules, Open Graph, an X card, charset, viewport and theme-color. While you type it estimates how many pixels the title and description take up in Google and lists the mistakes that most often cost clicks.

## How to use

1. Fill in **Title**, **Meta description** and **Canonical URL**. The line under each text field gives the character count, the estimated width in pixels and whether Google is likely to cut it.
2. Leave **Robots** at index and follow unless the page should stay out of search. Set **max-snippet** to -1 for no limit, and keep **max-image-preview** at large for Discover.
3. Under **Open Graph**, add an absolute **og:image** URL and its alt text. Leave og:title, og:description and og:url blank to reuse the search values shown in grey.
4. Pick an **X card** type and add the site's handle.
5. Read **Checks**, fix anything marked Problem, then press **Copy** or **Download** under the generated HTML and paste it into your page's `<head>`.

## How it works

The generator turns each filled field into one HTML element, escapes it, and measures the title and description in pixels with a canvas set to Arial. Escaping matters because a stray quote ends an attribute early: a site called Fish & Chips becomes `content="Fish &amp; Chips"`, and a `"` becomes `&quot;`. Empty fields produce no tag, and index and follow are skipped because crawlers assume them.

Search engines cut titles by width, not character count. Take the example title loaded on this page, "Sourdough Starter in 7 Days: A Beginner’s Feeding Plan". It has 54 characters and measures about 500 px at 20 px, inside the 600 px desktop budget. Its 135-character description measures about 856 px at 14 px, which fits desktop's 920 px but passes the 680 px where mobile results tend to stop, so the checks suggest putting the key point first. If Arial is missing (on most Android phones, for one), the tool falls back to Arial's published character widths.

| Tag | What it controls | Read by |
|---|---|---|
| `<title>` | The clickable headline in results, and the tab name | Every search engine |
| `meta name="description"` | The snippet under the headline, when it fits the search | Google, Bing, most apps |
| `link rel="canonical"` | Which URL gets indexed when several show the same page | Google, Bing |
| `meta name="robots"` | Indexing, link following, snippet and preview size | All major crawlers |
| `og:` properties | Title, text and image of shared links | Facebook, LinkedIn, Slack, Discord, iMessage |
| `twitter:card` | Card layout on X | X |
| `meta name="viewport"` | Layout width on phones | Browsers |

The Open Graph fields follow the [Open Graph protocol](https://ogp.me/). Link-preview crawlers read og:image and og:url out of context and expect full https:// addresses, which is why a relative image path is flagged as a Problem.

## Use cases & limitations

Reach for it when launching a page, building a CMS template, or auditing a page whose shared links show the wrong picture. Developers can paste the output into a layout and swap the values for template variables, and the [slug generator](/tools/slug-generator/) makes the URL part. Before publishing, check the result in the [Google SERP preview](/tools/serp-snippet-preview/) and the [Open Graph preview](/tools/open-graph-preview/), which draws the cards Facebook, X and LinkedIn will show.

The tool writes tags; it does not visit your site. It cannot confirm that the image exists, that the canonical URL returns 200, or that the page has no conflicting tags further down the `<head>`. Pixel figures are estimates: Google changes its layout, scales text on some devices, and rewrites titles it judges unhelpful, so treat 600 px as a guide rather than a promise. Structured data, hreflang and favicon links are outside its scope.
