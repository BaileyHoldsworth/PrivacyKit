---
name: Placeholder Image Generator
title: 'Placeholder Image Generator: Any Size, PNG or SVG | PrivacyKit'
description: 'Placeholder image generator: choose any size up to 4000 px, colours and text, then download PNG, JPEG, WebP or SVG or copy a data URL. Drawn in your browser.'
category: images
keywords:
  - placeholder image generator
  - placeholder image
  - dummy image generator
  - placeholder image url
  - svg placeholder image
  - blank image generator
  - mockup placeholder image
  - data url image generator
  - og image placeholder
  - fake image generator
icon: photo-square-rounded
related:
  - image-resizer
  - image-cropper
  - image-converter
  - lorem-ipsum-generator
  - base64-file
  - favicon-generator
  - contrast-checker
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: 'What is a placeholder image generator used for?'
    a: >-
      A placeholder image generator makes stand-in pictures of an exact pixel
      size for layouts that are built before the real artwork exists:
      wireframes, prototypes, CMS templates, email designs and ad slots. Each
      image prints its own dimensions by default, so anyone reviewing the
      draft can see at a glance that the hero slot expects 1920 × 1080 and
      the sidebar ad 300 × 250, and nobody mistakes the grey box for a
      finished design.
  - q: 'What size should an Open Graph image be?'
    a: >-
      An Open Graph image should be 1200 × 630 pixels, a ratio of about
      1.91:1. Facebook's sharing guidance asks for at least that size so the
      large link card looks sharp on high-density screens, and anything below
      600 × 315 is shown as a small thumbnail instead. LinkedIn, Slack and
      most chat apps read the same `og:image` tag, so one 1200 × 630 file
      covers them all. Pick **Open Graph link preview** from the presets to
      mock one up.
  - q: 'What size is a YouTube thumbnail?'
    a: >-
      A YouTube thumbnail is 1280 × 720 pixels, a 16:9 ratio, and YouTube
      asks for a minimum width of 640 pixels. The same ratio matches the
      player, so a thumbnail of any other shape gets letterboxed. The
      **YouTube thumbnail** preset sets 1280 × 720; JPEG or PNG output both
      upload without trouble.
  - q: 'What is a data URL image?'
    a: >-
      A data URL image is a picture written out as text inside the URL
      itself, in the form `data:image/png;base64,` followed by the encoded
      file, as defined in [RFC 2397](https://www.rfc-editor.org/rfc/rfc2397).
      A browser decodes it in place, so an `<img src>` or CSS `url()` holding
      one needs no file on a server and no extra request. Base64 makes the
      data about a third larger than the file (every 3 bytes become 4
      characters), which is why data URLs suit small images best.
  - q: 'Should I use SVG or PNG for a placeholder image?'
    a: >-
      SVG is usually the better placeholder for web mockups. A 600 × 400
      SVG from this tool is about 350 bytes against roughly 16 KB for the
      same image as a PNG, it scales to any size without blurring, and its
      data URL is short enough to paste into HTML. PNG is
      the safer choice when the placeholder goes somewhere that rejects SVG,
      such as a social network upload, an email client or a CMS image field,
      and its text looks identical everywhere because the letters are
      already pixels.
  - q: 'Why does the text in an SVG placeholder look different on another computer?'
    a: >-
      An SVG placeholder names a list of fonts rather than carrying one, so
      each device draws the label in the first font on that list it has
      installed: San Francisco on a Mac, Segoe UI on Windows, Roboto on
      Android. The image size, colours and position never change, only the
      letter shapes. If the label must look the same everywhere, download
      PNG, JPEG or WebP instead, where the text is baked into the pixels.
  - q: 'Why not hot-link an online placeholder image service instead?'
    a: >-
      A hot-linked placeholder service makes your page depend on someone
      else's server. When it is slow, blocked by a content security policy,
      or shut down, every placeholder on the page breaks at once, and each
      request tells that service which site you are building. A file made
      here, or a data URL pasted into your code, has no outside dependency
      and keeps working offline.
---

This placeholder image generator paints a solid-colour picture at exactly the pixel size you ask for, prints the dimensions (or your own label) in the middle, and gives you the file or a data URL to paste straight into code. The default, 600 × 400 in warm grey, is ready to download as soon as the page opens.

## How to use

1. Pick a preset, such as the 1200 × 630 Open Graph card or a 728 × 90 leaderboard, or type any width and height from 1 to 4000 pixels. **Swap** turns a landscape size into a portrait one.
2. Type a label if you want something other than the dimensions. Enter starts a new line, and long text wraps by itself.
3. Set the background and text colours with the pickers or by typing hex codes, then choose a font and weight. Leave **Font size** empty for auto-fit, or enter a size in pixels.
4. Choose PNG, JPEG, WebP or SVG. The preview, the file size and the data URL refresh as you change anything.
5. Press **Download**, use **Copy image**, or copy the data URL from the box underneath. Its menu also offers a ready `<img>` tag, a CSS background rule and a Markdown image.

## How it works

A raster placeholder is painted on an HTML canvas the exact size of the finished image and then encoded by the browser's own PNG, JPEG or WebP encoder; the SVG version is written out as text, a rectangle plus a `<text>` element.

Auto-fit takes the smallest of three limits. The widest line may span 75% of the image width, the block of lines may fill 60% of the height, and the font size never exceeds 15% of the square root of the image's area. That last rule keeps a short label in proportion on a wide image, where the width rule alone would make it oversized.

Take the Open Graph preset, 1200 × 630. The area rule allows 0.15 × √(1200 × 630) = 0.15 × 869.5 = 130.4 px. The height rule allows 0.6 × 630 = 378 px. In a sans-serif face the label "1200 × 630" measures about 505 px wide at 100 px, so the width rule allows 900 ÷ 505 × 100 = 178 px. The smallest, 130 px after rounding down, wins. The baseline sits 0.35 em below the centre line, at 315 + 0.35 × 130 = 360.5 px, which puts the middle of the digits on the image's centre.

For a PNG, JPEG or WebP data URL, the file's bytes are Base64-encoded after a `data:image/png;base64,` prefix, and every 3 bytes become 4 characters. The default 600 × 400 PNG, 16,587 bytes in Chrome, turns into 22,116 characters plus the 22-character prefix. SVG is already text, so it is percent-encoded instead, which keeps its data URL shorter.

| Placement | Size (px) | Ratio |
|---|---|---|
| Open Graph link preview | 1200 × 630 | 1.91:1 |
| YouTube thumbnail | 1280 × 720 | 16:9 |
| Instagram portrait post | 1080 × 1350 | 4:5 |
| Story or Reel | 1080 × 1920 | 9:16 |
| X (Twitter) header | 1500 × 500 | 3:1 |
| LinkedIn profile banner | 1584 × 396 | 4:1 |
| Leaderboard ad | 728 × 90 | 8.1:1 |
| Medium rectangle ad | 300 × 250 | 6:5 |

## Use cases & limitations

Designers drop these into wireframes so a reviewer sees which slot needs which crop. Developers use them to test responsive image boxes, `srcset` breakpoints and aspect-ratio CSS before photography arrives, and marketers use them to check how a social card crops before the artwork is final. Pair one with filler copy from the [lorem ipsum generator](/tools/lorem-ipsum-generator/) and a mockup page is complete.

There are limits. Each side tops out at 4000 pixels, which keeps the canvas inside what phone browsers can allocate. SVG text depends on the viewer's installed fonts, so the same file can look slightly different on Windows and on a Mac. Safari has no WebP encoder, so a WebP request there produces a PNG and the status line says so. JPEG adds faint compression noise around the letters. Finally, data URLs suit small images only: a 300 KB JPEG becomes 400 KB of text inside your HTML, re-downloaded with every page, so above a few kilobytes it is better to save the file and, if needed, shrink it with the [image resizer](/tools/image-resizer/).
