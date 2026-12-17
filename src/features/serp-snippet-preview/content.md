---
name: Google SERP Preview
title: Google SERP Preview & Snippet Simulator | PrivacyKit
description: 'Google SERP preview for desktop and mobile: see where your title and meta description get cut, by pixel width, with keyword checks. Runs in your browser.'
category: developer
keywords:
  - google serp preview
  - serp simulator
  - serp snippet preview
  - google snippet preview
  - search result preview
  - title tag length checker
  - meta description length checker
  - pixel width checker
  - serp preview tool
icon: list-search
related:
  - meta-tag-generator
  - keyword-density-checker
  - open-graph-preview
  - word-counter
  - slug-generator
  - case-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "Why does Google cut off my title in search results?"
    a: >-
      Google cuts a title when it is wider than the space in the result,
      roughly 600 px of 20 px Arial on desktop, and replaces the rest with
      "...". The limit is a width, not a character count, so a title of narrow
      lowercase letters fits more characters than one full of capitals, M and
      W. Google trims at a whole word where it can. Keep the words that matter
      in the first 50 or so characters and a cut costs nothing important.
  - q: "How many characters fit in a Google search result?"
    a: >-
      About 55 to 65 title characters and about 150 description characters fit
      in a desktop result, and about 120 description characters on mobile. Those
      are averages for ordinary mixed-case English. The example on this page
      fits 61 title characters into 576 px, but its 155-character description
      needs about 929 px, so the last two words drop off on desktop.
  - q: "Why does Google show a different title or description from mine?"
    a: >-
      Google rewrites a title link or snippet when it judges other text a
      better description of the page for that search. Titles are most often
      replaced when they are missing, stuffed with keywords, very long, or
      identical across many pages; Google then draws on headings, anchor text
      or the site name. Descriptions are swapped for page text that matches the
      query more closely, so the same page can show different snippets for
      different searches.
  - q: "Does a date in the search result take space from the description?"
    a: >-
      A date before the snippet does take space from the description, because
      the date and its dash sit on the same lines as the description. "17 Dec
      2026" plus the dash measures about 95 px at 14 px, about 15 characters of
      text. Google picks the date from the page itself, such as a visible
      published date or datePublished in structured data. Tick "Show a date"
      to see the effect.
  - q: "How accurate is a SERP preview tool?"
    a: >-
      A SERP preview tool is accurate to within a word or so for the cut point,
      not to the pixel. Google publishes no fixed limits, sizes text slightly
      differently across devices and zoom levels, and runs layout experiments.
      This preview measures your text in Arial on a canvas against 600 px for
      titles and 920 px or 680 px for descriptions; if you see results cut
      elsewhere, change those numbers under "Assumptions and limits".
  - q: "Does title length affect Google rankings?"
    a: >-
      Title length is not a ranking factor in itself. Google's documentation
      says there is no limit on how long a title element can be and that title
      links are truncated as needed to fit the device. The costs of a long
      title are a cut-off headline and a greater chance Google replaces it, so
      the real test is whether the visible part tells a searcher what the page
      offers.
  - q: "Does the SERP preview send my titles to Google?"
    a: >-
      The SERP preview sends nothing to Google or any other server. Widths are
      measured by your browser's canvas, the previews are ordinary HTML drawn
      by script in this tab, and no search is run. Unpublished titles and
      descriptions for a site that is not live yet stay on your device.
---

This Google SERP preview shows how a page's title, URL and meta description are likely to look in Google's results on a desktop computer and on a phone, and exactly where each line will be cut. Type and both previews redraw, with the widths in pixels and a list of fixes.

## How to use

1. Enter the **Page title**, the **URL** and the **Meta description** you plan to publish. The example on load is a cooking guide; replace it.
2. Add a **Site name** if Google shows one for your site, otherwise the domain is used. Add a **Target keyword** to have matching words bolded, as Google does, and to check that the keyword survives the cut.
3. Tick **Show a date** if your page displays a publish date, which Google often shows before the snippet.
4. Compare the **Desktop result** and the **Mobile result**. Read **Checks** for anything cut, too short, or missing the keyword.
5. Use **Copy as text** to paste the truncated version into a brief or ticket.

## How it works

The preview measures each line of text in pixels with an HTML canvas, then cuts it at the last whole word that fits the width Google appears to allow. Titles are measured in 20 px Arial and descriptions in 14 px Arial, because pixel width, not character count, decides where Google stops.

Take the example on this page. "Cast Iron Pan Care: Seasoning, Cleaning and Rust Repair Guide" has 61 characters and measures about 576 px, so the whole title fits in 600 px. The description has 155 characters and measures about 929 px, 9 px over the 920 px desktop budget. Room has to be left for the trailing " ...", so the longest run of whole words that fits ends at "coats", and desktop shows "...and three thin coats ...", losing "of oil." On mobile, with 680 px, it stops after "bring back a rusty", with about a third missing. Ticking the date takes about 95 px more from both.

| Element | Font used to measure | Desktop | Mobile |
|---|---|---|---|
| Title | 20 px Arial | about 600 px | about 600 px, wrapped over two lines |
| Description | 14 px Arial | about 920 px | about 680 px |
| Date before snippet | 14 px Arial | counts toward the description | counts toward the description |
| URL line | 12 px | path shortened with "..." | shortened sooner |

The breadcrumb line imitates Google's: the scheme and host, then each folder of the path. Query strings and fragments are dropped, since Google does not show them. On a device without Arial, such as most Android phones, widths come from a built-in table of Arial's character metrics instead, so the cut points do not move.

## Use cases & limitations

Writers use it to fit a headline into the space before it goes live, SEO specialists to rewrite titles that report pages show being cut, and developers to check templated titles such as "Product name | Category | Brand" before they ship to thousands of pages. To produce the finished tags once the wording is right, take the text to the [meta tag generator](/tools/meta-tag-generator/). The [word counter](/tools/word-counter/) helps when an editor also sets a word limit.

The limits are real. Google rewrites titles and snippets it finds unhelpful, so the preview shows your text, not a guarantee of what appears. It cannot fetch your live page, so it does not see the headings or structured data Google may draw on. Rich results, sitelinks, star ratings, thumbnails and AI Overviews are not drawn. Widths are measured in Arial; Google's mobile results may use a different typeface on some phones.
