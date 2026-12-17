---
name: Extract Images from PDF
title: 'Extract Images from PDF: Save Every Picture as PNG | PrivacyKit'
description: Extract images from a PDF in your browser. Each embedded photo, scan and logo is listed with its page and pixel size; save one PNG or all of them as a ZIP.
category: pdf
keywords:
  - extract images from pdf
  - pdf image extractor
  - save images from pdf
  - get pictures out of pdf
  - export images from pdf
  - download images from pdf
  - extract photos from pdf
  - pdf images to png
  - pull images out of pdf
icon: library-photo
related:
  - pdf-to-jpg
  - pdf-to-text
  - image-compressor
  - image-converter
  - image-to-text
  - unlock-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I extract images from a PDF without Acrobat?"
    a: >-
      Extracting images from a PDF without Acrobat takes one step here: open
      the file and the tool scans every page, listing each embedded picture
      with a Download PNG button and a Download all (ZIP) button for the lot.
      pdf.js does the decoding inside the tab, so it handles the same JPEG,
      JPEG 2000, JBIG2 and CCITT fax images that Firefox's built-in PDF
      viewer can display.
  - q: "Why are some pictures in my PDF not extracted?"
    a: >-
      Pictures that aren't extracted are usually not images inside the PDF.
      Charts, diagrams, icons and illustrations exported from Word, Excel,
      PowerPoint or Illustrator are normally vector paths, and text is glyphs
      from a font, so neither has pixels to save. One-colour stencil masks are
      skipped and counted in the status line, images smaller than the Show
      filter are hidden, and anything over 50 megapixels is skipped to protect
      the tab's memory. PDF to JPG captures whole pages, vectors included.
  - q: "Are extracted images the original quality?"
    a: >-
      Extracted images keep their original pixel dimensions, which is often
      far more detail than the size they are drawn at on the page: a photo
      shown 5 cm wide may be stored at 2400 × 1600 pixels. The PNG is a
      lossless copy of the decoded pixels, so nothing is lost on the way out,
      but it is not the original file's bytes; a JPEG stored in the PDF is
      decoded and saved as PNG, and CMYK images are converted to RGB.
  - q: "Why is the extracted PNG bigger than the whole PDF?"
    a: >-
      An extracted PNG can be bigger than the PDF because photos are usually
      stored inside PDFs as JPEG, a lossy format that is typically 5 to 10
      times smaller than the same pixels saved losslessly. Turning those
      pixels back into a PNG keeps every one of them exactly, at the cost of
      size. To shrink the results, run them through Image Compressor or save
      them as JPEG with Image Converter.
  - q: "Can I extract images from a scanned PDF?"
    a: >-
      A scanned PDF usually holds one image per page, so extracting images
      from it gives you the scans themselves at the scanner's resolution,
      often 2480 × 3508 pixels for an A4 page at 300 dpi. Any text in them is
      still just pixels; to turn it into editable text, pass the PNG to Image
      to Text, which runs OCR in the browser.
  - q: "Is the PDF uploaded when I extract images from it?"
    a: >-
      The PDF isn't uploaded. It is read from disk with the File API and
      decoded by pdf.js in a Web Worker on this page; each image is drawn to an
      in-memory canvas, saved as a PNG blob and hashed with the browser's
      built-in SHA-256 to spot repeats. Downloads come from local `blob:`
      URLs, and clearing the tool or closing the tab discards every image.
---

To extract images from PDF files without sending them anywhere, open the document here: every picture embedded in its pages is found, repeated copies are merged, and each one is offered as a lossless PNG, one at a time or bundled in a ZIP.

## How to use

1. Pick the PDF with the dashed box: drag it in, or click and browse. Scanning starts straight away and the bar fills page by page; **Stop scanning** keeps whatever has been found so far.
2. Each card shows the image's pixel size, the page or pages it appears on, and the PNG's file size. A logo printed on every page is listed once, with all its pages.
3. Use **Show** to hide small images such as bullets, icons and spacer pixels. The default hides anything under 32 pixels on its longer side.
4. Press **Download PNG** on a card, or **Download all (ZIP)** to save every image currently shown.

## How it works

Extraction walks each page's operator list in pdf.js, the decoded sequence of drawing commands, and keeps only the commands that paint an image. Those are `paintImageXObject` for a named image drawn with the `Do` operator, its repeat variant, and inline images written between `BI` and `EI` in the content stream. pdf.js decodes the compression (DCT for JPEG, Flate, JPX for JPEG 2000, JBIG2, CCITT) and the colour space (CMYK, ICC-based, indexed palettes) into RGB pixels, merging any soft mask in as an alpha channel. Each result is drawn onto a canvas at its native size, saved as PNG and hashed with SHA-256; a hash seen before means a repeat.

| On the page | Extracted? | Why |
|---|---|---|
| Photo, screenshot, scanned page | Yes | Stored as an image object |
| Logo repeated on every page | Once, with each page listed | Identical pixels, identical hash |
| PNG with transparency | Yes, alpha kept | The soft mask becomes the alpha channel |
| Text, in any font | No | Glyphs from an embedded font |
| Chart or diagram from Office or Illustrator | No | Vector paths, not pixels |
| One-colour stencil mask | No, counted | A shape filled with the current colour |

A worked example: a 3-page brochure has a 480 × 300 JPEG banner at the top of every page, a 320 × 200 transparent PNG logo on page 2, the same logo drawn at half size on page 3, and a 12 × 12 bullet on page 3. pdf.js reports seven image paints. The banner hashes the same on all three pages and is listed once as "Pages 1, 2, 3". The smaller logo on page 3 still stores 320 × 200 pixels, so it matches page 2's and reads "Pages 2, 3". The bullet is hidden by the 32-pixel filter. Result: 3 unique images, 3 repeats skipped, 2 cards shown.

## Use cases & limitations

People use this to rescue product photos from a supplier catalogue, get the pictures out of a report whose source files are lost, collect the scans from a scanned contract, or check what images a document really contains before sharing it. That last one matters: an image is extracted whole even if the page clips or covers part of it, so a photo cropped on the page can reveal more here than it did on screen.

Limits:

- Output is PNG of the decoded pixels, not the original JPEG bytes, so files are larger and CMYK becomes RGB.
- Vector art and text can't be extracted as images. [PDF to JPG](/tools/pdf-to-jpg/) renders whole pages, vectors included.
- Images over 50 megapixels and one-colour stencil masks are skipped.
- A password-protected file needs [Unlock PDF](/tools/unlock-pdf/) first.

## Privacy note

Brochures and catalogues are rarely secret, but scanned IDs, signed contracts and medical images are. All decoding, encoding and hashing happens in this tab, and nothing leaves the device.
