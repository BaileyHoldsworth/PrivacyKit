---
name: PDF to JPG
title: "PDF to JPG: Convert PDF Pages to JPG or PNG | PrivacyKit"
description: Turn PDF pages into JPG or PNG images at 72, 150 or 300 dpi, rendered in your browser by pdf.js. Pick a page range, set JPEG quality, save one image or a ZIP.
category: pdf
keywords:
  - pdf to jpg
  - pdf to png
  - pdf to image
  - convert pdf to jpeg
  - pdf page to picture
  - pdf to jpg 300 dpi
  - save pdf page as image
icon: file-type-jpg
related:
  - jpg-to-pdf
  - split-pdf
  - merge-pdf
  - sign-pdf
  - image-compressor
  - image-resizer
  - image-converter
  - extract-images-from-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: What dpi should I use to convert a PDF to JPG?
    a: >-
      Match it to where the image is going. 72 dpi reproduces the page at its
      nominal on-screen size (an A4 page becomes 595 × 841 px), which is
      enough for a thumbnail or a quick look. 150 dpi (1240 × 1753 px for A4)
      reads comfortably on a laptop or phone and keeps email attachments
      small. Choose 300 dpi (2480 × 3507 px) when the image will be printed or
      run through OCR, where small type needs the extra pixels. Each doubling
      of dpi quadruples the pixel count, and roughly the file size with it.
  - q: Should I pick JPG or PNG for PDF pages?
    a: >-
      PNG for anything made of text, lines and flat colour, such as contracts,
      slides, spreadsheets and diagrams. It is lossless, so letter edges stay exact, and
      for a page of type it costs about the same as a good JPG: a dense A4
      page of 11 pt text at 150 dpi came to 588 KB as PNG and 557 KB as JPG at
      0.90 in our test. JPG for pages dominated by photographs or scanned
      paper, where the gap is enormous: 236 KB as JPG against 3.1 MB as PNG
      for a page filled with a continuous-tone image. Faint grey speckles
      around letters in a JPG are compression ringing; switch to PNG or raise
      the quality.
  - q: Why won't my password-protected PDF open?
    a: >-
      A PDF with an *open* password is encrypted, and its pages can't be read
      without the password, so the tool stops and says so rather than guessing.
      Open the file in your PDF reader, enter the password, and save or print
      an unprotected copy, then convert that. Files with only an *owner*
      password (the kind that blocks printing or copying but opens without a
      prompt) render normally.
  - q: Can I select or search the text in the images?
    a: >-
      No. Rendering turns every glyph into pixels, so the output behaves like
      a photograph of the page: nothing to highlight, copy or search, and
      screen readers can't read it. Keep the PDF when text matters, or run the
      300 dpi image through an OCR tool to recover the words. To pull pages
      out while keeping them as real, selectable PDF text, use
      [Split PDF](/tools/split-pdf/) instead.
  - q: Why does a page look slightly different from my PDF reader?
    a: >-
      Usually fonts. A PDF can name a typeface without embedding it, and then
      every viewer has to borrow one. pdf.js still places each character
      exactly where the PDF says, but draws it with a font installed on your
      device: Helvetica, Times and Courier have close equivalents on most
      systems, while a custom or corporate typeface falls back to a generic
      sans or serif, so letter shapes and weights can differ from what your
      reader shows. Interactive form fields appear as their last saved
      appearance, without their live widgets.
  - q: Why does one page say "Reduced to 161 dpi"?
    a: >-
      That page was too big to draw at the dpi you picked. Each canvas is
      capped at 40 megapixels (16.7 MP on iPhone and iPad, where Safari
      refuses larger ones) and 16,384 px on a side. An A0 poster at 300 dpi
      would need 9933 × 14043 px, about 139 MP, so the scale is cut to fit
      the cap and the page comes out at roughly 161 dpi, 5318 × 7519 px.
      Every other page keeps the resolution you chose.
  - q: Does the PDF get uploaded anywhere?
    a: >-
      No. pdf.js parses the file in a Web Worker inside this tab, each page is
      painted onto a canvas in the same tab, and `canvas.toBlob` encodes it
      there; the ZIP is assembled locally by fflate. The only network
      requests are for the tool's own code (pdf.js and its worker, fetched
      from this site the first time you open a file) plus, for some PDFs,
      character maps or image decoders from the same folder. None of them
      carries your document, as the developer tools' network panel shows
      while a conversion runs.
---

## How to use

1. Drop a PDF onto the box, or click it and choose one. The line underneath confirms the file name, page count and size; empty files, files that aren't PDFs, damaged ones and password-protected ones are stopped here with the reason.
2. Choose **Image format** and **Resolution**. The figures below the options show the first page's paper size and the exact pixel dimensions it will come out at, and they change as you switch between 72, 150 and 300 dpi.
3. With JPG selected, set **JPEG quality**; 0.90 is the default. With PNG, tick **Transparent background** if blank parts of the page should stay see-through, for instance to lay a signed form over a coloured slide.
4. Keep **All pages**, or pick **Only these** and type a selection such as `2, 5-7, 12-`.
5. Press **Convert**. A progress bar and a line like "Rendering page 7 of 24" follow the job; **Cancel** stops after the page being drawn and keeps everything already finished.
6. Save one page with the **Download** button under its preview, or everything with **Download all (ZIP)**. When the result is a single page, that button hands over the image directly. Files take the PDF's name plus a page number padded to the page count, so `budget-2027.pdf` with 24 pages gives `budget-2027-page-03.jpg`.

## How it works

PDF pages have no pixels. A page is a list of drawing instructions (place this glyph from this font here, stroke this path, paint this embedded image into this rectangle), measured in points, where one point is 1/72 of an inch. To get an image, something has to replay those instructions onto a grid at a chosen density. Here that something is Mozilla's pdf.js, the same engine Firefox uses to display PDFs: it parses the file in a background worker, and for each page you selected the tool asks it for a viewport at a scale of dpi ÷ 72, allocates a canvas of that size, paints it white (or leaves it clear for transparent PNG) and lets pdf.js draw the page on top. The `/Rotate` entry is honoured, so a landscape page stored sideways comes out the right way up.

The arithmetic, for an A4 page of 210 × 297 mm, which is 595.28 × 841.89 pt:

| dpi | scale | width | height | pixels |
|---|---|---|---|---|
| 72 | 1 | 595 | 841 | 0.5 MP |
| 150 | 2.083 | 1240 | 1753 | 2.2 MP |
| 300 | 4.167 | 2480 | 3507 | 8.7 MP |

At 150 dpi the height works out as 841.89 × 150 ÷ 72 = 1753.94; a canvas holds whole pixels only, so the fraction is dropped and you get 1753. US Letter divides evenly: 612 × 792 pt becomes 1275 × 1650 px at 150 dpi and 2550 × 3300 at 300. While a 300 dpi A4 page sits on the canvas it occupies about 35 MB of raw RGBA memory (8.7 million pixels × 4 bytes), which is why pages are rendered strictly one after another: draw, encode with `canvas.toBlob`, shrink the canvas to zero to hand its memory back, release pdf.js's page cache, then move on. A 200-page report at 300 dpi never has more than one full-size canvas alive at a time; what accumulates is only the encoded files waiting to be downloaded.

Oversized pages are scaled to fit a 40-megapixel cap per canvas (16.7 MP on iOS) and 16,384 px per side. The reduction is the square root of the overshoot: an A0 poster at 300 dpi would be 139.5 MP, √(40 ÷ 139.5) ≈ 0.535, so it renders at about 161 dpi instead and gets a badge saying so.

On format, measured with this tool at 150 dpi: a dense A4 page of 11 pt text came out at 588 KB as PNG, 557 KB as JPG at quality 0.90, 863 KB at 1.00 and 301 KB at 0.50. For type, then, PNG costs about the same as a decent JPG and is the only one that keeps every letter edge exact. JPEG's 8 × 8 block transform smears faint halos around glyphs, more visibly as quality drops. A page filled with a continuous-tone image flips the result: 236 KB as JPG at 0.90 against 3.1 MB as PNG, more than thirteen times larger for no visible gain. The [image compressor](/tools/image-compressor/) can shrink the results further if an upload form has a size limit.

## Use cases & limitations

Typical reasons to rasterise a PDF: an upload form or chat app that accepts images but not PDFs, a single slide or chart to drop into a presentation, page thumbnails for a website, a 300 dpi scan to feed into OCR, or a signed page to post where a reader shouldn't need a PDF viewer. To go the other way, turning photos or scans back into one PDF, use [JPG to PDF](/tools/jpg-to-pdf/).

Limits worth knowing before you convert:

- **Images are not text.** Nothing in a JPG or PNG can be selected, searched or read aloud. If you only need fewer pages, [Split PDF](/tools/split-pdf/) keeps them as real PDF text.
- **Unembedded fonts are substituted.** Characters stay where the PDF puts them, but a font the file names without including is drawn with one from your system, so a corporate typeface may come out as plain Arial or Times.
- **Very large pages are capped**, as described above, and marked when it happens.
- **What renders is the printed appearance.** Form fields show their saved values, comments and stamps show if they have an appearance, and embedded video, sound and scripts are ignored.
- **One PDF at a time.** Merge several files first if you need one numbered set of images.

## Privacy note

The PDF is read with `File.arrayBuffer()` and handed to a pdf.js worker running inside this tab; pages are drawn on canvases in the same tab; JPG and PNG encoding is the browser's own `toBlob`; and the ZIP is built in memory by fflate. Nothing about the document is sent anywhere. The images also carry none of the PDF's document properties, such as author, title, producer software or creation date, because an encoded canvas contains pixels and nothing else.
