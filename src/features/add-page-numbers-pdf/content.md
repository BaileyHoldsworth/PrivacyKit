---
name: Add Page Numbers to PDF
title: 'Add Page Numbers to PDF: Any Corner, Any Format | PrivacyKit'
description: Add page numbers to a PDF in your browser. Choose one of six positions and a style like Page 1 of 9, skip a cover page, set the first number, then save.
category: pdf
keywords:
  - add page numbers to pdf
  - number pdf pages
  - pdf page numbering
  - insert page numbers in pdf
  - page x of y pdf
  - paginate pdf
  - add page numbers to pdf without acrobat
  - pdf page number stamp
icon: list-numbers
related:
  - merge-pdf
  - organize-pdf
  - watermark-pdf
  - split-pdf
  - rotate-pdf
  - pdf-to-text
  - sign-pdf
  - jpg-to-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I add page numbers to a PDF?"
    a: >-
      Adding page numbers to a PDF here takes four choices and one click: open
      the file, pick a position on the six-spot page diagram, pick a format
      such as `Page 1 of 9`, check the preview, then press **Add page
      numbers**. The numbered copy downloads with `-numbered` added to its
      name. Everything else in the document, including links, bookmarks and
      form fields, is left as it was.
  - q: "How do I skip the cover page when numbering a PDF?"
    a: >-
      Skipping the cover page is what **Pages to skip** does: set it to 1 and
      the cover gets no number while page 2 shows the first number. Leave
      **First number** at 1 if the page after the cover should read "1", or
      set it to 2 if the cover should still count. A report with a cover and a
      two-page contents section would use skip 3 and first number 1.
  - q: "Can I add Page 1 of 10 style numbering?"
    a: >-
      Page 1 of 10 numbering is one of the four formats, alongside a bare `1`,
      `Page 1` and `1 / 10`. The total is the last number actually printed, so
      a 12-page file with the cover skipped reads "Page 1 of 11" through "Page
      11 of 11". If you number a document that will be merged with others
      later, number it after merging so the total covers everything.
  - q: "Do the numbers land correctly on landscape and rotated pages?"
    a: >-
      Page numbers land correctly on landscape and rotated pages because each
      page is measured as it appears on screen. A spreadsheet printout stored
      as a portrait page with a 90° rotation still gets its number along the
      visible bottom edge, written the right way up, and an A3 page in an A4
      document is measured from its own edges, not the A4 ones.
  - q: "Why don't the page numbers use my document's font?"
    a: >-
      The page numbers use one of the three built-in PDF fonts (Helvetica,
      Times or Courier) because those are guaranteed to be available in every
      reader without embedding anything. A document's own fonts are usually
      embedded as subsets containing only the characters it already uses, so
      the digits you need may simply not be in the file.
  - q: "Can page numbers be removed after they are added?"
    a: >-
      Page numbers added here can't be removed with a click, because they are
      written into each page's drawing instructions rather than kept as a
      separate layer. Keep the original file: if you need different numbering,
      run the original through again with new settings. Running a numbered
      copy again would print a second set of numbers on top.
  - q: "Is my PDF uploaded to add the page numbers?"
    a: >-
      The PDF is not uploaded. It is parsed by pdf-lib in this tab, the
      preview is drawn by pdf.js in a worker on your device, and the numbered
      copy is assembled in memory before the browser saves it. Nothing about
      the file, its name or its contents is sent over the network.
---

Long reports, court bundles, theses and printed manuals all need page numbers, and this tool adds page numbers to a PDF without retyping or re-exporting the source document. Choose a corner or centre, a style, where numbering starts and how it looks, check the live preview on a real page, then save the numbered copy.

## How to use

1. Load your PDF by dropping it on the dashed area or clicking there to choose it. The preview shows the first page that will carry a number.
2. Pick a **Position**: the six options are laid out like a page, three along the top and three along the bottom. Tick **Swap left and right on even pages** for a document that will be printed double-sided, so numbers sit on the outside edge.
3. Choose a **Format**, then set **First number** and **Pages to skip**. Skipped pages, such as a cover, stay unnumbered.
4. Adjust **Font**, **Size**, **Margin** and **Colour** until the preview looks right. Type another page into the **Page** box above the preview to check a landscape or odd-sized page.
5. Press **Add page numbers** and save the file.

## How it works

Adding page numbers here means drawing a short line of text into each page's content stream with pdf-lib, positioned from the page's visible area and turned to match the page's rotation. The visible area is the CropBox (or the MediaBox when there is none), and the rotation is the page's `/Rotate` value, both defined in [ISO 32000-2](https://www.iso.org/standard/75839.html), the PDF specification.

For every page the tool works in "displayed" coordinates: the page as a reader shows it, origin at the bottom-left. Text width comes from the font's own metrics, so a right-aligned number ends exactly one margin from the edge. The point is then mapped back into the page's own coordinate system, and the text is drawn rotated by the same angle as the page, so it reads upright on screen.

Worked example, for page 3 of a 14-page file with **Bottom right**, **Page 1 of 9** style, Helvetica 11 pt and a 12 mm margin:

| Step | A4 portrait page | A4 stored portrait with `/Rotate 90` |
|---|---|---|
| Displayed size | 595.28 × 841.89 pt | 841.89 × 595.28 pt |
| Text | "Page 3 of 14", 61.94 pt wide | same |
| Margin | 12 mm = 34.02 pt | same |
| Displayed start | x = 595.28 − 34.02 − 61.94 = 499.32, y = 34.02 | x = 841.89 − 34.02 − 61.94 = 745.93, y = 34.02 |
| Written to the PDF at | (499.32, 34.02), angle 0° | (561.26, 745.93), angle 90° |

In the rotated case the page's own x-axis runs up the screen, which is why the displayed bottom margin becomes x = 595.28 − 34.02 in the file. The document is otherwise left alone: pages, links, bookmarks and form fields are untouched, and only a font resource and one small content stream are added to each numbered page.

## Use cases & limitations

Typical jobs are numbering a bundle after you [merge several PDFs](/tools/merge-pdf/), adding "Page x of y" to a contract so missing pages are obvious, putting numbers on outside corners for a printed booklet, or numbering scans that came off a copier without them. If some pages come out sideways, [rotate them](/tools/rotate-pdf/) first.

Know the limits before you rely on it:

- **Arabic numerals only.** Roman numerals for front matter and letter suffixes aren't offered; number the front matter separately if you need that.
- **Numbers sit on top of the page.** If the original already prints something in that corner, choose another position or a larger margin.
- **Encrypted PDFs are refused**, and any digital signature is invalidated by the rewrite.
- **Page labels aren't changed.** A reader's own page box may still show its original labels; the stamped numbers are visible text.

## Privacy note

The file is parsed, previewed, stamped and saved inside this tab. The preview canvas and parsed document are released when you press **Clear** or open another file.
