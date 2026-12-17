---
name: Convert PDF to Black and White
title: 'Convert PDF to Black and White or Greyscale | PrivacyKit'
description: Convert a PDF to black and white or greyscale in your browser. Pick the resolution and JPEG quality, preview page 1 and compare file sizes before you download.
category: pdf
keywords:
  - convert pdf to black and white
  - pdf to grayscale
  - greyscale pdf
  - grayscale pdf
  - black and white pdf
  - remove colour from pdf
  - pdf to monochrome
  - convert colour pdf to black and white
  - make pdf black and white for printing
icon: brightness-half
related:
  - pdf-to-jpg
  - jpg-to-pdf
  - crop-pdf
  - extract-images-from-pdf
  - merge-pdf
  - image-compressor
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I convert a PDF to black and white?"
    a: >-
      Converting a PDF to black and white takes three choices here: open the
      file, pick Greyscale or Black and white only, choose a resolution, then
      press Convert and download. Every page is drawn by pdf.js at that
      resolution, each pixel is replaced by its grey level, and pdf-lib builds
      a new PDF from the converted pages, so the copy looks the same in every
      viewer and prints without touching the colour cartridges.
  - q: "What is the difference between greyscale and black and white?"
    a: >-
      Greyscale keeps 256 shades from black to white, so photos, shading and
      faint pencil marks survive; black and white keeps only two, so each
      pixel is either ink or paper. Here greyscale pages are stored as JPEG
      and black-and-white pages as lossless 1-bit images, which are usually
      far smaller for text and forms but turn photos into speckled patterns.
      The threshold slider decides where grey splits into black or white.
  - q: "Why is the converted PDF bigger than the original?"
    a: >-
      A converted PDF is often bigger because a normal PDF stores text as
      font glyphs, a few bytes per letter, while the converted copy stores
      every page as a picture. In our test a 3-page typed report of 3.1 KB
      came out at 249 KB in greyscale at 150 dpi, but only 59 KB as black and
      white at 300 dpi. Black and white mode, 100 dpi and a lower JPEG quality
      all shrink the result; scanned colour PDFs, which are pictures already,
      usually get smaller.
  - q: "Will the text still be selectable after converting to black and white?"
    a: >-
      Text is not selectable after converting, because each page becomes a
      single image: search, copy and paste, screen readers, links, bookmarks
      and form fields all stop working. That is the cost of guaranteeing the
      same grey output everywhere. Keep the original file for editing, and if
      a searchable grey copy matters, run the pages through OCR afterwards.
  - q: "Which resolution should I choose for a black and white PDF?"
    a: >-
      The resolution to choose is 150 dpi for reading on screen or emailing,
      and 300 dpi for printing small text or anything with fine lines. An A4
      page at 150 dpi becomes 1240 × 1753 pixels; at 300 dpi it is 2480 ×
      3507, four times the pixels and a correspondingly larger file
      for photos. 100 dpi suits long documents that only need to be legible.
  - q: "Can I just print a colour PDF in black and white instead?"
    a: >-
      Printing a colour PDF in black and white needs no conversion at all:
      the print dialog in Acrobat, Preview, Chrome and Windows offers a
      greyscale or monochrome option, and it keeps text sharp because the
      printer receives vectors. Convert here when you need a grey file, for
      example a portal that rejects colour uploads, a print shop that charges
      colour rates for any colour page, or a copy that must look identical on
      every printer.
---

To convert PDF to black and white on this page, open the file: pdf.js draws each page, every pixel is turned into its grey level, and pdf-lib rebuilds the pages into a new PDF at the resolution you pick. The preview shows page 1 before and after, and the readouts compare file sizes once the copy is saved.

## How to use

1. Give the tool your PDF by dragging it in or clicking to pick it. Page 1 appears in its original colours with a grey version beside it.
2. Pick **Output**: **Greyscale** for photos, scans and anything shaded, or **Black and white only** for text, forms and line drawings. In black and white mode, move **Threshold** until faint text stays dark and grey backgrounds drop out.
3. Choose a **Resolution**, and for greyscale a **JPEG quality**. Higher numbers look sharper and make bigger files.
4. Press **Convert and download**. A bar tracks the pages; **Cancel** stops without saving. The copy is named like `invoice-greyscale.pdf`, and **Size after** sits next to **Size before**.

## How it works

Conversion redraws each page as pixels and replaces every pixel with its luma, the brightness-weighted mix of red, green and blue defined in [ITU-R BT.601](https://www.itu.int/rec/R-REC-BT.601/): `Y = 0.299 R + 0.587 G + 0.114 B`. Green counts most because the eye is most sensitive to it, blue least. Pages render at the chosen dpi divided by 72, since PDF measures in points, and the work runs in strips of about 600,000 pixels so the page stays responsive.

| | Greyscale | Black and white only |
|---|---|---|
| Values per pixel | 256 (0 to 255) | 2 (0 or 255) |
| Stored as | JPEG at your quality setting | 1-bit DeviceGray image, Flate-compressed (lossless) |
| Suits | Photos, scans, shaded charts | Typed text, forms, line drawings |
| A4 at 150 dpi | 1240 × 1753 pixels | 1240 × 1753 pixels, 271,715 bytes before compression |

A worked example: a letterhead logo in cobalt, RGB (37, 78, 200), gives Y = 11.06 + 45.79 + 22.80 = 79.65, so it becomes grey 80 in greyscale and black at the default threshold of 128. A pale yellow highlighter stripe, RGB (255, 240, 150), gives Y = 76.25 + 140.88 + 17.10 = 234.23: light grey 234 in greyscale, and white in black and white mode, which is why highlights vanish there. In black and white mode each row of 1240 pixels packs into 155 bytes, so an A4 page holds 155 × 1753 = 271,715 bytes before the browser's own deflate compressor shrinks it.

## Use cases & limitations

Typical reasons: a government or university portal that rejects colour scans, a print shop that bills any page with colour at colour rates, a document to fax or archive in a uniform grey style, or a colour scan that should be smaller.

Be clear about the trade-offs before converting:

- Pages become pictures. Text can't be selected or searched, and links, bookmarks and form fields are dropped.
- Digital-born PDFs usually get larger; scanned ones usually get smaller.
- Fine vector detail is limited to the resolution chosen.
- To pull out photos instead of greying them, use [Extract Images from PDF](/tools/extract-images-from-pdf/); to get individual page images, use [PDF to JPG](/tools/pdf-to-jpg/).

## Privacy note

Every page is rendered, converted and reassembled inside this tab. The PDF, the previews and the converted copy are never uploaded, and Clear releases them from memory.
