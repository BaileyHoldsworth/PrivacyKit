---
name: UTM Builder
title: 'UTM Builder: Campaign URL Builder for GA4 | PrivacyKit'
description: 'UTM builder for GA4: add utm_source, medium and campaign tags to any link, keep its parameters, see the likely channel and tag in bulk, all in your browser.'
category: developer
keywords:
  - utm builder
  - campaign url builder
  - utm link builder
  - utm generator
  - google analytics campaign url builder
  - ga4 utm builder
  - utm parameters
  - utm tag generator
  - bulk utm builder
  - utm code generator
icon: link-plus
related:
  - url-cleaner
  - qr-code-generator
  - url-encoder-decoder
  - slug-generator
  - meta-tag-generator
  - open-graph-preview
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What are UTM parameters?"
    a: >-
      UTM parameters are tags added to a link's query string that tell an
      analytics tool which campaign sent the visit. The classic five are
      utm_source, utm_medium, utm_campaign, utm_term and utm_content; GA4 also
      reads utm_id, utm_source_platform, utm_creative_format and
      utm_marketing_tactic. UTM stands for Urchin Tracking Module, after the
      Urchin analytics software Google bought in 2005 and turned into Google
      Analytics.
  - q: "Which UTM parameters are required?"
    a: >-
      utm_source is the only UTM parameter Google's own campaign URL builder
      marks as required. In practice set utm_medium and utm_campaign as well:
      GA4 needs the medium to sort a visit into a channel such as Email or
      Paid Social, and without a campaign name the visit shows as (not set) in
      campaign reports. utm_term, utm_content and utm_id are optional.
  - q: "Are UTM parameters case-sensitive?"
    a: >-
      UTM values are case-sensitive in GA4, so utm_source=Facebook and
      utm_source=facebook appear as two separate sources and split the numbers.
      Agree on lowercase for every value, and on one separator for spaces
      (hyphen or underscore). The Tidy values button lowercases every field
      and turns spaces into hyphens.
  - q: "Why does my UTM traffic show as Unassigned in GA4?"
    a: >-
      GA4 labels traffic Unassigned when the source and medium match none of
      its default channel rules. A medium of "newsletter" or "post" fits no
      rule, while "email" and "social" do. Paid social needs two things at
      once: a source on Google's list of social sites, such as facebook or
      linkedin, and a medium matching its paid pattern, such as paid_social,
      cpc or ppc. The builder shows the channel these tags are likely to land
      in.
  - q: "Should I add UTM tags to Google Ads links?"
    a: >-
      Google Ads links are better served by auto-tagging than by UTM tags.
      Auto-tagging adds a gclid parameter that GA4 matches to the exact
      campaign, ad group and keyword, including cost data. Use the Google Ads
      preset (google / cpc) only when auto-tagging is switched off, or when a
      tool other than Google Analytics needs to read the link.
  - q: "Should I use UTM parameters on internal links?"
    a: >-
      UTM parameters do not belong on links between pages of your own site.
      GA4 treats a tagged click as a new campaign touch, so the visitor who
      arrived from a search or an ad gets credited to your own banner instead.
      Track internal promotions with events, and keep UTM tags for links
      placed somewhere else: emails, social posts, ads, QR codes and partner
      sites.
  - q: "Do UTM parameters hurt SEO?"
    a: >-
      UTM parameters on links you share elsewhere do not hurt rankings.
      Search engines can still find tagged addresses, so give each page a
      canonical tag pointing at the clean URL; Google then folds the variants
      together. Never put UTM tags on links within your own pages or in your
      sitemap, where crawlers would treat every tagged version as another URL
      to crawl.
---

This UTM builder adds campaign tags to a link so Google Analytics 4, and any other analytics tool that reads them, can tell which newsletter, post or ad sent each visitor. It keeps the link's own parameters and #fragment intact, shows the GA4 channel the visit is likely to land in, and can tag hundreds of links at once.

## How to use

1. Paste the **Website URL** you are promoting. Existing parameters and a #fragment are fine.
2. Pick a **Preset** to fill utm_source and utm_medium for a newsletter or a common social or ad platform, or type your own.
3. Fill in **utm_campaign**, and utm_content if you need to tell two links in the same email apart. Press **Tidy values** if the checks mention capitals or spaces.
4. Copy the **Campaign URL**, or press **Open** to check that the page loads with the tags attached.
5. For many links, switch to **Bulk: many URLs** (one page per line, same tags) or **Bulk: many sources** (one base URL, a line per source), then **Copy all** or **Download CSV**.

## How it works

The builder splits your address into its path, query string and fragment, drops any utm_ tags already present, appends the new tags percent-encoded, and puts the fragment back at the end. Order matters: anything after # stays in the browser and never reaches the server or the analytics script's view of the query string, so tags placed after the fragment are invisible to GA4.

Here is the example on this page. The base URL is `https://yarn.example/patterns/beanie/?size=adult#materials`, with source newsletter, medium email, campaign winter_knits_2026 and content header_button. The size=adult parameter is kept byte for byte, the four tags follow it, and #materials goes last:

`https://yarn.example/patterns/beanie/?size=adult&utm_source=newsletter&utm_medium=email&utm_campaign=winter_knits_2026&utm_content=header_button#materials`

Values are encoded with the rules of [RFC 3986](https://www.rfc-editor.org/rfc/rfc3986), so a campaign typed as "Winter Knits & Yarn" becomes `Winter%20Knits%20%26%20Yarn`: the space is `%20` and the ampersand `%26`, so it cannot be mistaken for the start of another parameter. Tidy values turns it into `winter-knits-&-yarn` before encoding.

| Parameter | Answers | Example |
|---|---|---|
| utm_source | Which site, list or app? | newsletter, facebook, google |
| utm_medium | What kind of traffic? | email, social, paid_social, cpc |
| utm_campaign | Which promotion? | winter_knits_2026 |
| utm_content | Which link or ad version? | header_button, video_b |
| utm_term | Which paid keyword? | merino beanie pattern |
| utm_id | Which campaign ID, for cost imports? | wk26 |

The **Likely GA4 channel** comes from Google's published default channel rules, applied in Google's order: newsletter with email lands in Email, facebook with paid_social in Paid Social, and a medium GA4 does not recognise in Unassigned.

## Use cases & limitations

Marketers tag every link in a newsletter so the button and the footer link can be compared, social teams give each platform its own source, and anyone printing a flyer tags the link before turning it into a [QR code](/tools/qr-code-generator/). The bulk modes suit a product launch with dozens of pages, or one landing page shared through ten partners.

The channel shown is a prediction. Google keeps long lists of social, search, video and shopping sites, and the builder checks only the best-known names from each, so an unusual source may be classed differently in your reports. The builder does not shorten links or check that the page exists. Tags are visible to everyone who sees the link, and anyone can strip them with a tool like the [URL tracker cleaner](/tools/url-cleaner/).
