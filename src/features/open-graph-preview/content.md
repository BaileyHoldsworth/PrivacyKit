---
name: Open Graph Preview
title: 'Open Graph Preview for Facebook, X, LinkedIn & Slack | PrivacyKit'
description: 'Open Graph preview: paste a page head or type the tags to see link cards for Facebook, X, LinkedIn, Slack, Discord and iMessage, with checks. Runs in your browser.'
category: developer
keywords:
  - open graph preview
  - og tag checker
  - social media link preview
  - facebook link preview
  - twitter card preview
  - linkedin post preview
  - og image checker
  - open graph checker
  - link preview tester
  - discord embed preview
icon: browser-share
related:
  - meta-tag-generator
  - serp-snippet-preview
  - robots-txt-generator
  - image-resizer
  - image-cropper
  - image-compressor
  - html-entities
  - placeholder-image-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What size should an Open Graph image be?"
    a: >-
      An Open Graph image of 1200 × 630 pixels, an aspect ratio of 1.91:1,
      works on Facebook, LinkedIn and X's large card. Facebook ignores images
      smaller than 200 × 200 and shows anything under 600 × 315 as a small
      thumbnail. X's summary_large_image card takes images from 300 × 157 to
      4096 × 4096 under 5 MB, cropped towards 2:1. Keep text and faces away
      from the edges, where the crops differ.
  - q: "Why is Facebook still showing my old image or title?"
    a: >-
      Facebook caches link previews, so a new og:image or og:title only
      appears after Facebook scrapes the page again. Paste the URL into Meta's
      Sharing Debugger and press Scrape Again; LinkedIn's Post Inspector does
      the same for LinkedIn. A new image file name also helps, because some
      apps cache the image separately from the page.
  - q: "Does X (Twitter) use Open Graph tags?"
    a: >-
      X uses Open Graph tags as a fallback. When twitter:title,
      twitter:description or twitter:image is missing, X reads og:title,
      og:description and og:image instead, so most pages need only
      twitter:card from X's own set. Without twitter:card, X shows a small
      summary card at best; summary_large_image gives the full-width image.
  - q: "Why does my link preview have no image?"
    a: >-
      A link preview usually has no image because og:image is missing,
      relative, or unreachable for the app's crawler. Check that the tag holds
      a full https:// address, that the file is a JPEG, PNG, WebP or GIF (not
      SVG), that it is under 5 MB for X and 8 MB for Facebook, and that
      robots.txt or a firewall does not block crawlers such as
      facebookexternalhit, Twitterbot or LinkedInBot.
  - q: "Which Open Graph tags are required?"
    a: >-
      The Open Graph protocol names four required properties: og:title,
      og:type, og:image and og:url. og:description, og:site_name and
      og:image:alt are optional, but most apps show the description, and the
      alt text is what screen-reader users hear. Platforms are forgiving about
      og:type, which defaults to website when absent.
  - q: "Can the Open Graph preview read tags straight from a URL?"
    a: >-
      The Open Graph preview cannot read a URL, because browsers block one
      website from loading another site's pages unless that site allows it,
      and this tool keeps everything on your device. Open the page, view its
      source (Ctrl+U, or Option+Cmd+U on a Mac), copy it and paste it in. The
      HTML is parsed as text and never run.
  - q: "Where does Discord get the colour of a link embed?"
    a: >-
      Discord colours the stripe down the left of a link embed with the page's
      theme-color meta tag, and leaves it a neutral dark grey when there is
      none. The Discord card here uses the theme-color from your HTML, or the
      value typed into the theme-color field.
---

This Open Graph preview shows how a link to your page will look when someone shares it on Facebook, X, LinkedIn, Slack, Discord or in iMessage, and lists the tag problems that most often leave a card blank or cropped. Paste the page's HTML or type the tags yourself, and add the share image from your computer to see it in place.

## How to use

1. Paste the page's `<head>` into **Page `<head>` HTML**, or press **Sample**. The card fields fill in from the tags.
2. Add the **Page URL** if the HTML uses relative links, so they can be resolved for the checks.
3. Edit any **Card fields** to try a different title, description or card type; the previews update as you type.
4. Drop the share image onto **Share image** to see it in every card and check its size, ratio and file weight.
5. Read **Checks** and press **Copy report** to send the list to whoever maintains the site.

## How it works

The tool reads pasted HTML with the browser's DOMParser into an inert document, collects every meta tag whose property or name starts with og:, twitter:, article: or fb:, and fills the card fields with the same fallbacks the apps use. A missing og:title falls back to the `<title>` element and a missing og:description to the meta description, while X prefers its own twitter: tags and falls back to the og: ones. Each field is then checked against the [Open Graph protocol](https://ogp.me/) and the platforms' published image rules.

In the sample, og:image is `/images/mugs-share.jpg`. Crawlers fetch the tag out of context, so a relative path is flagged as a Problem, and the tool shows the address it should be by resolving it against og:url: `https://kiln.example/images/mugs-share.jpg`. The declared size, 1200 × 630, has a ratio of 1.905:1, inside the 8% tolerance the checks allow around 1.91:1, so no crop warning appears.

Load a square 1080 × 1080 photo instead and the ratio drops to 1.00:1. A 1.91:1 card shows only a band 1080 ÷ 1.91 = 565 px tall from the middle, about 52% of the photo, so the checks warn to keep the subject away from the top and bottom.

| App | Text it shows | Image shape |
|---|---|---|
| Facebook | Domain, title, one line of description | 1.91:1 across the full width |
| X | Domain only, over or under the image | 2:1 (large card) or a square (summary) |
| LinkedIn | Title and domain | 1.91:1 |
| Slack | Site name, title, description | Below the text |
| Discord | Site name, title, description, theme-color stripe | Below the text |
| iMessage | Title and domain | Above the text |

## Use cases & limitations

Use it before launching a page, when a shared link shows the wrong picture, or to review a CMS template's tags across many page types. To write the tags from scratch, start with the [meta tag generator](/tools/meta-tag-generator/); if crawlers seem unable to reach the page or image at all, check the site's rules with the [robots.txt tester](/tools/robots-txt-generator/). The [image resizer](/tools/image-resizer/) can turn a photo into a 1200 × 630 card.

The previews are close approximations, not screenshots. Each app restyles its cards now and then, and some, such as iMessage, fetch the page themselves and may choose a different image. The tool never downloads anything, so it cannot tell whether the image URL actually works, whether a crawler is blocked, or what an app has cached from an earlier visit.
