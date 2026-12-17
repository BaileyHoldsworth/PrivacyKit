---
name: Watermark PDF
title: 'Watermark PDF: Add Text Like DRAFT or CONFIDENTIAL | PrivacyKit'
description: Watermark a PDF in your browser with text such as DRAFT or CONFIDENTIAL. Diagonal or straight, centred or tiled, with your own opacity, colour and page range.
category: pdf
keywords:
  - watermark pdf
  - add watermark to pdf
  - pdf watermark
  - confidential watermark pdf
  - draft watermark pdf
  - stamp text on pdf
  - transparent watermark pdf
  - tiled watermark pdf
  - add text watermark to pdf online
icon: rubber-stamp
related:
  - add-page-numbers-pdf
  - sign-pdf
  - merge-pdf
  - rotate-pdf
  - pdf-to-jpg
  - pdf-metadata-remover
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I add a watermark to a PDF?"
    a: >-
      Adding a watermark to a PDF here takes one file and a few settings: open
      the PDF, type the text (it starts as CONFIDENTIAL), pick diagonal or
      horizontal, a placement, size, colour and opacity, and watch the preview
      update on a real page. Press **Add watermark** and the copy downloads
      with `-watermarked` added to its name. Leave **Pages** blank to mark
      every page, or list pages such as `1, 4-6`.
  - q: "Can a PDF watermark be removed?"
    a: >-
      A text watermark can be removed by someone with a PDF editor and some
      patience, because it is drawn into the page like any other text. It
      deters casual copying and makes a leaked draft easy to identify, but it
      is not protection. For a mark that can't be lifted out cleanly, add the
      watermark, convert the pages to images with [PDF to JPG](/tools/pdf-to-jpg/),
      then rebuild a PDF from those images; the text is then no longer
      selectable either.
  - q: "What opacity should a watermark be?"
    a: >-
      A watermark opacity of 15–30% suits most text documents: visible at a
      glance, yet light enough that the words underneath stay readable when
      printed. The default here is 30%. Dark colours and large sizes need less
      (10–20%); a pale grey can go to 40% or more. Tiled watermarks cover more
      of the page, so they usually look best a step lighter than a single
      centred mark.
  - q: "Should the watermark go over or behind the page content?"
    a: >-
      Over the content is the safer default, because it shows on every kind of
      page. Behind the content keeps the document's own text and lines fully
      crisp on top, which looks cleaner on documents created digitally, but a
      scanned page is a single opaque picture and hides anything placed under
      it. The preview shows exactly which you'll get, page by page.
  - q: "Why can't the watermark use emoji or non-Latin characters?"
    a: >-
      The watermark is limited to Western European characters because it uses
      the PDF format's built-in fonts (Helvetica, Times and Courier), which
      every reader can display without anything being embedded. Those fonts
      cover the Windows-1252 character set: English and most Western European
      letters, digits, and symbols such as © and €. Other characters are
      flagged before you can save.
  - q: "Does the watermark sit correctly on rotated and landscape pages?"
    a: >-
      The watermark sits correctly on rotated and landscape pages because each
      page is laid out as it appears on screen. A landscape scan stored
      sideways with a 90° rotation still gets its diagonal running from the
      lower left of the visible page, and a page smaller than the rest gets
      text shrunk to fit when **Shrink the text** is ticked.
  - q: "Is my PDF uploaded to add the watermark?"
    a: >-
      The PDF is not uploaded. pdf-lib reads and rewrites it in this tab, pdf.js
      draws the preview in a worker on your device, and the finished file goes
      straight to your downloads. That makes it safe to watermark contracts,
      payslips or drafts you'd rather not hand to a website.
---

Sending a draft, a quote or an internal report outside the building is the usual moment to watermark a PDF, so that every page says DRAFT, CONFIDENTIAL or a recipient's name. This tool stamps your text across the pages you pick, at the angle, size, colour and transparency you choose, with a preview on a real page before anything is saved.

## How to use

1. Start with the document: tap or click the upload area at the top, or drop the PDF on it. Its first page appears in the preview.
2. Type the **Watermark text**. Short words read best at large sizes; a name and date ("Copy for J. Okafor, 3 March") works well tiled.
3. Choose **Diagonal** or **Horizontal**, then a **Placement**: centre, top, bottom, or tiled (repeated in offset rows across the whole page).
4. Set **Font**, **Size**, **Colour** and **Opacity**. Tick **Put it behind the page content** for digitally created documents if you want the original text to stay on top.
5. Leave **Pages** blank for every page or list some, check other pages with the preview's **Page** box, then press **Add watermark**.

## How it works

Watermarking a PDF here means drawing your text into each selected page's content stream with pdf-lib, through a graphics state that sets its transparency, rotated relative to the page as a reader displays it. Text is drawn with one of the standard fonts every PDF reader carries, so nothing has to be embedded and the file grows by only a few kilobytes.

Placement is worked out in the page's displayed coordinates. The font's own metrics give the text's width and cap height, the rotated text's bounding box is checked against 90% of the page, and the start point is chosen so the middle of the text lands on the middle of the page. Finally the point is mapped through the page's `/Rotate` value into the coordinates stored in the file.

Worked example: "CONFIDENTIAL" in Helvetica Bold at 60 pt is 446.64 pt wide with a cap height of 43.08 pt. Turned 45°, it needs a box 346.28 pt wide and tall, well inside 90% of an A4 page (535.75 × 757.70 pt), so it stays at 60 pt. To centre it on (297.64, 420.95), the baseline starts at (154.96, 247.80). The same settings with 72 pt on an A5 page (419.53 × 595.28 pt) would need 415.54 pt but only 377.58 pt is available, so that page gets 65.42 pt type, 0.9086 of the size, while full-size pages keep 72 pt.

| Setting | What ends up in the PDF |
|---|---|
| Opacity 30% | an ExtGState with `/ca 0.3` applied to the text |
| Diagonal on a page with `/Rotate 90` | text matrix turned 135°, so it reads at 45° on screen |
| Tiled | the text repeated in offset rows, spaced 1.5 em apart along each row |
| Behind the content | the watermark's stream moved to the start of the page's `/Contents` array |

## Use cases & limitations

Common reasons: marking drafts so nobody mistakes them for the final version, putting a client's name on every page of a proposal so a leaked copy can be traced, stamping SAMPLE across a template, or labelling a scanned record as a COPY. Combine it with [page numbers](/tools/add-page-numbers-pdf/) for a bundle, or [sign the document](/tools/sign-pdf/) after watermarking.

Things it does not do:

- **Text only.** Logo or image watermarks aren't supported.
- **Western European characters only**, as explained in the FAQ.
- **Not tamper-proof.** Anyone with an editor can delete drawn text; it deters and identifies rather than protects.
- **Encrypted files are refused**, and existing digital signatures are invalidated by the rewrite.

## Privacy note

Your PDF, the watermark text and the preview all stay inside this tab. Pressing **Clear** releases the parsed document and the preview images.
