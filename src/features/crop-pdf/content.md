---
name: Crop PDF
title: 'Crop PDF: Trim Margins on One Page or All Pages | PrivacyKit'
description: Crop PDF pages in your browser. Draw the area to keep or type exact margins, apply to one page, all pages or odd and even pages, then download the copy.
category: pdf
keywords:
  - crop pdf
  - crop pdf pages
  - trim pdf margins
  - remove white margins from pdf
  - cut pdf page
  - crop pdf online
  - crop scanned pdf
  - pdf cropbox
  - crop pdf to content
  - resize pdf page margins
icon: crop-portrait
related:
  - rotate-pdf
  - organize-pdf
  - split-pdf
  - pdf-to-jpg
  - add-page-numbers-pdf
  - image-cropper
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I crop a PDF without Adobe Acrobat?"
    a: >-
      Cropping a PDF without Acrobat works in this page: open the file, drag
      across the preview to mark what to keep (or type the four margins), pick
      which pages to apply it to and press Crop and download. pdf-lib writes a
      new CropBox for each chosen page, which Acrobat, Preview, Chrome, Edge
      and phone readers all honour, so the trimmed edges disappear everywhere
      the file is opened.
  - q: "Does cropping a PDF reduce its file size?"
    a: >-
      Cropping a PDF doesn't reduce its file size, because nothing is removed:
      the page's drawing instructions, fonts and images stay in the file and
      only the visible window changes. A 4 MB scan cropped to a receipt-sized
      area is still about 4 MB. To actually shrink a scanned page, crop it as
      an image instead: render it with PDF to JPG, trim it with Image Cropper,
      and turn it back into a PDF.
  - q: "Is cropped content really removed from the PDF?"
    a: >-
      Cropped content is hidden, not removed, so cropping is not a safe way to
      hide private information. Anyone can reset the CropBox in a PDF editor
      and see the whole page again, and some text-extraction and search tools
      still read words outside the box. Shrinking the MediaBox as well doesn't
      change that. To remove sensitive text for good, use a real redaction
      feature that deletes the content, then check the result by searching for
      the redacted words.
  - q: "What is the difference between a PDF's CropBox and MediaBox?"
    a: >-
      The MediaBox is the full size of the page as created, and the CropBox is
      the part of it a viewer displays and prints; when a page has no CropBox,
      it defaults to the MediaBox. Viewers always respect the CropBox, but some
      prepress tools, imposition software and older editors work from the
      MediaBox. Ticking **Also shrink the MediaBox** sets both to the same
      rectangle so every program agrees on the new size.
  - q: "Can I crop just one page of a PDF?"
    a: >-
      Cropping just one page means choosing **This page only** under Apply to,
      after moving the preview to that page with Next page. The other pages
      are saved untouched. For a scattered set, choose **Pages I list…** and
      type something like `2, 5-7`. To give different pages different crops,
      crop one group, then open the downloaded copy and crop the next group.
  - q: "How are pages of different sizes cropped together?"
    a: >-
      Pages of different sizes are cropped by the same margins measured in
      from each page's own edges, so cutting 15 mm from the left of an A4
      page and of a US Letter page removes exactly 15 mm from both. The status
      line warns when a file mixes sizes. A page too small for the margins
      (where they would leave less than about 6 mm) is skipped and listed
      after saving rather than cropped to nothing.
---

Use this page to crop PDF pages by marking the area to keep on a live preview, either by dragging a box or by typing the four margins, and the tool writes that window into every page you choose. Page content, text and links are left exactly as they were; only what a reader shows changes.

## How to use

1. Choose the file with the box above, or drag it there. Page 1 appears with a crop box over the whole page, and the **Page size** readout shows its dimensions.
2. Drag across the page to draw the area to keep, pull the box's edges and corners, or drag the box to move it. Prefer numbers? Type **Top**, **Bottom**, **Left** and **Right** in millimetres, inches or points. **Trim white margins** fits the box snugly around whatever is printed on the page shown.
3. Under **Apply to**, choose all pages, this page only, odd or even pages, or a list such as `3-7, 12`.
4. Tick **Also shrink the MediaBox** if the file is going to a print shop, then press **Crop and download** for a copy named like `site-plan-cropped.pdf`.

## How it works

Cropping a PDF here means rewriting each chosen page's `/CropBox`, the rectangle that tells a viewer which part of the page's coordinate space to display. The [PDF standard, ISO 32000](https://www.iso.org/standard/75839.html), defines five page boxes, all in points (1/72 inch):

| Box | What it marks | Used by |
|---|---|---|
| MediaBox | The full sheet the page was made on | Everything, as the outer limit |
| CropBox | The visible and printable area | Every viewer and printer driver |
| BleedBox | Artwork that runs past the trim | Commercial printers |
| TrimBox | The finished size after cutting | Imposition and prepress software |
| ArtBox | The meaningful content | Page-layout programs placing the PDF |

Margins are measured on the page as you see it, so the tool maps them back through the page's `/Rotate` value before writing. A worked example: a scanned A4 page has a MediaBox of `[0 0 595.28 841.89]` and `/Rotate 90`, so it displays as a landscape 841.89 × 595.28 pt sheet. Cutting 20 mm from the top (56.69 pt), 15 mm from the bottom (42.52 pt), 25 mm from the left (70.87 pt) and 10 mm from the right (28.35 pt) leaves a displayed window from x = 70.87 to 813.54 and y = 42.52 to 538.59. Turned back through the 90° rotation, those corners become the CropBox `[56.69 70.87 552.76 813.54]`: 742.67 × 496.07 pt on screen, or 262 × 175 mm, which is A4's 297 × 210 mm less the margins.

**Trim white margins** renders the page at about 700 pixels on its long side, finds the outermost pixels darker than near-white (any channel under 235 of 255), and adds a 6-point border around them. Nothing is redrawn when you save; pdf-lib edits the box entries and writes the file again, so bookmarks, links and form fields come through.

## Use cases & limitations

Typical jobs are trimming the black borders a flatbed scanner leaves, cutting one receipt out of a full-page scan, removing wide white margins from slides or papers so they read better on a phone or e-reader, and cutting printer's crop marks off artwork. To turn a sideways page first, use [Rotate PDF](/tools/rotate-pdf/).

What it won't do:

- Cropping hides content rather than deleting it, so it is not redaction and the file size stays the same.
- One set of margins applies per save. Different crops on different pages take more than one pass.
- A page can't be cut into two pages here.
- Links and comments outside the window still exist in the file, even though they can't be seen.

## Privacy note

Plans, scans and statements opened here stay on this device. The preview is drawn by pdf.js in the tab, the new boxes are written by pdf-lib in the tab, and the cropped copy goes straight to your downloads.
