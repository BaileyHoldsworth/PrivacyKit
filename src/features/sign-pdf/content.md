---
name: Sign PDF
title: "Sign PDF: Draw, Type or Upload Your Signature | PrivacyKit"
description: Sign a PDF without uploading it. Draw, type or upload your signature, place it and the date on any page, and download the stamped copy from your browser.
category: pdf
keywords:
  - sign pdf
  - add signature to pdf
  - pdf signature
  - e-sign pdf
  - fill and sign
  - electronic signature
  - initial every page
  - date stamp pdf
icon: signature
related:
  - merge-pdf
  - split-pdf
  - jpg-to-pdf
  - pdf-to-jpg
  - hash-generator
  - image-converter
  - watermark-pdf
  - add-page-numbers-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: Is a signature added this way legally binding?
    a: >-
      It is an electronic signature: a picture of your signature placed on the
      page, comparable to signing a printout and scanning it back. Many
      everyday agreements accept that, and plenty of businesses ask for exactly
      this. Some documents need more, such as a wet-ink signature made in front
      of a witness or a certificate-based digital signature, and the rules vary
      by country and by document. Check with whoever asked for the signature,
      or with a lawyer when the stakes are high; this tool can't tell you which
      rule applies to your paperwork.
  - q: What's the difference between this and a digital signature?
    a: >-
      A certificate-based digital signature (the kind Adobe Acrobat lists in its
      Signatures panel) is cryptographic. The signer's private key signs a hash
      of the file's bytes, and any reader can then check who signed and whether
      a single byte changed afterwards. This tool adds no certificate and no
      hash. It draws your signature into the page content, so on its own it
      proves nothing about identity or later edits.
  - q: The PDF already had a digital signature. Why does it now show as invalid?
    a: >-
      A digital signature covers exact byte ranges of the file. pdf-lib writes a
      whole new file when it saves, which moves and re-encodes those bytes, so
      the earlier signature no longer matches and readers flag it as invalid or
      the document as modified. The tool warns you when it detects one. If
      other people have already signed digitally, ask the sender how they want
      further signatures collected before you stamp it.
  - q: Is my signature stored or uploaded anywhere?
    a: >-
      No. The signature is a PNG held in this tab's memory, and the PDF is read,
      previewed and rewritten by JavaScript running in the page; neither is sent
      over the network. Nothing goes into local storage, cookies or IndexedDB,
      so closing or reloading the tab discards the signature. To check, keep
      your browser's network panel open while you sign and download.
  - q: Why does my typed signature look different on another computer?
    a: >-
      The Type tab never downloads a font. It renders your name in a handwriting
      face that's already installed, trying Snell Roundhand (macOS and iOS),
      then Segoe Script (Windows), then the system's generic cursive font. Once
      placed, the signature is an image, so everyone who opens the signed PDF
      sees exactly what you saw on screen.
  - q: Can I put my initials on every page?
    a: >-
      Yes. Draw or type your initials, place them once, select the placed copy
      and press **Copy to every page**. Copies go to the same relative spot on
      each page, which holds up when pages differ in size. New placements reuse
      the height you last gave a stamp, so initials made after a full signature
      come out at a matching height rather than a matching width.
  - q: Why won't it open my password-protected PDF?
    a: >-
      Two kinds of protection get in the way. A file that asks for a password
      to open can't be read without it, and this tool doesn't prompt for one. A
      file that opens freely but restricts editing is still encrypted inside,
      and pdf-lib can't rewrite encrypted content. Either way, save an
      unprotected copy from a PDF reader you're permitted to use, then sign that
      copy.
---

## How to use

1. Drag the PDF into the dashed area at the top of the tool, or click that area to browse for it. Its pages appear in the preview further down.
2. Make your signature in step 1. **Draw** it with a mouse, trackpad, pen or finger (**Undo stroke** takes back the last line), **Type** your name and choose one of three handwriting styles, or **Upload** a PNG or JPG of a signature on paper with **Remove white background** ticked so only the ink survives. Choose black or dark blue ink.
3. If you need a date, check step 2. It starts as today's date; switch the format or overwrite the text with something like "Signed at Fremantle, 17/12/2026".
4. In step 3 pick whether a click places the signature or the date, then click or tap the spot on the page. Drag a placed item to move it, pull its corner handle to resize it, or press × to delete it. From the keyboard, choose a page, press **Add to this page**, then nudge with the arrow keys.
5. To initial every page, select a placed item and press **Copy to every page**.
6. Press **Sign and download PDF**. You get `<name>-signed.pdf`; the file you opened stays as it was.

## How it works

Two libraries share the job: pdf.js reads the document and paints the preview, and pdf-lib rewrites the file at the end. Only pages within about one and a half preview-heights of the scroll position are rasterised, and a canvas is released (width set to 0) once its page is four preview-heights away, so a 300-page contract never holds 300 bitmaps at once.

Every signature becomes a transparent PNG before it goes near a page. Drawn strokes arrive as pointer events and are joined by quadratic curves through the midpoints of neighbouring samples, which smooths the corners mouse sampling leaves behind. For the final image the strokes are redrawn on a 1,600-pixel-wide canvas and cropped to the ink's bounding box. A trimmed signature of 1,100 × 330 pixels placed 150 points wide lands at about 528 dpi (1,100 ÷ 150 × 72), well past the 300 dpi print shops ask for. Uploaded photos get a background knockout first: the 70th percentile of brightness is taken as the paper level, anything within 18 levels of it turns transparent, anything 110 levels darker stays opaque, and the band between fades so pen edges stay soft. Paper photographed at brightness 214 loses every pixel at 196 or brighter, while ink at 60 stays solid.

Positioning is the awkward part. The preview shows a page the way a reader displays it, but PDF drawing happens in user space: origin bottom-left, y pointing up, shifted by wherever the CropBox starts and turned by the page's `/Rotate` value. Each placed item is recorded in displayed points; at save time the pdf.js viewport maps three of its corners back into user space, and the distances and direction between them give the width, height and rotation.

A worked example: a scanned lease page has a MediaBox of 612 × 792 points, a CropBox of `[18 36 594 756]` and `/Rotate 90`, so readers show it as a 720 × 576-point landscape page. Rendered 900 pixels wide, the preview runs at 1.25 pixels per point. You drop a signature whose box starts at pixel (600, 400) and measures 150 × 50 pixels: 120 × 40 points, with its bottom-left corner 480 points from the left edge and 360 from the top. Through the viewport that corner maps to (378, 516) in user space, and the bottom edge runs straight up the unrotated page, so the tool calls `drawImage` with `x: 378, y: 516, width: 120, height: 40, rotate: degrees(90)`. Each PNG is embedded once with `embedPng` and reused for every copy. Dates go in through `drawText` in Helvetica, one of the 14 standard fonts readers supply themselves, so they stay selectable text; characters outside its Western character set fall back to the rendered image.

## Use cases & limitations

Typical jobs: a lease renewal sent as an attachment, a school excursion form, a freelance contract, a supplier's credit application marked "sign and return".

What it is not is a certificate-based digital signature. Signing here stamps a picture of your signature onto the page, the electronic equivalent of signing a printout and scanning it, with nothing cryptographic tying the mark to you or revealing later edits. Many everyday agreements accept electronic signatures, but some documents need a witnessed wet-ink signature or a certified digital signature, depending on where you are and what the document is. Check what applies to yours before relying on it.

Other limits to know before downloading:

- pdf-lib saves a complete new file instead of appending an incremental update. Any digital signature already in the document stops validating, earlier saved revisions collapse into one, and "fast web view" linearisation is dropped. Bookmarks, links, attachments and form fields are kept.
- Form fields stay fillable and are not flattened, so fill them in before signing if the signature should sit beside final values.
- Encrypted files are refused, including ones that open without a password but carry permission restrictions.
- A placed signature becomes part of the page content rather than an annotation, so nobody can drag it off in a reader. Keep the unsigned original in case changes are needed.

To show later that you sent exactly what you signed, note the SHA-256 of the downloaded file with the [hash generator](/tools/hash-generator/) and quote it in your reply. If the document is only a photo or a scan, turn it into a PDF with [JPG to PDF](/tools/jpg-to-pdf/) first.

## Privacy note

The PDF is read with `File.arrayBuffer()`, parsed by pdf.js in a Web Worker, drawn onto canvases in the page, rewritten by pdf-lib, and handed back through a blob URL. No request carries the document or the signature. The signature PNG exists only as bytes in this tab's memory; it is never written to local storage, cookies or IndexedDB, so closing or reloading the tab discards it and you make it again next time.
