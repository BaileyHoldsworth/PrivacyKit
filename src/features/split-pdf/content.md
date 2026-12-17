---
name: Split PDF
title: 'Split PDF: Extract Pages or Split by Range | PrivacyKit'
description: Split a PDF into separate files or pull out chosen pages in your browser. Pick pages from thumbnails or type ranges like 1-3, 5, 9-; several parts save as one ZIP.
category: pdf
keywords:
  - split pdf
  - extract pdf pages
  - pdf splitter
  - separate pdf pages
  - split pdf by range
  - remove pages from pdf
  - pdf page extractor
  - cut pdf
icon: file-scissors
related:
  - merge-pdf
  - pdf-to-jpg
  - jpg-to-pdf
  - sign-pdf
  - exif-remover
  - organize-pdf
  - rotate-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: Why do my split files add up to more than the original PDF?
    a: >-
      Fonts and images are stored once in a PDF and referenced by every page
      that uses them. A part has to be readable on its own, so each output file
      gets a full copy of whatever its pages reference. Split a 2.4 MB, 24-page
      document whose pages all share a 180 KB logo and 260 KB of embedded fonts
      into three parts and each part carries that 440 KB again, about 3.3 MB in
      total. Split it into 24 single pages and the total climbs to roughly
      12.5 MB. Within one part, a resource used by several pages is still copied
      only once.
  - q: Can I split a password-protected PDF?
    a: >-
      No. A PDF that asks for a password to open is refused with a message
      saying so. Some files open freely but are still encrypted to enforce
      restrictions such as "no editing"; those are refused too, because pdf-lib
      can't rewrite encrypted content, and a part written without the key would
      be unreadable. If you know the password, unlock the file in your PDF
      reader first, or use its Print to PDF option where printing is allowed,
      then split the unencrypted copy.
  - q: Do bookmarks, links and form fields survive a split?
    a: >-
      Bookmarks don't. The outline lives at document level rather than on any
      page, and only page objects are copied. A link that points straight at
      another page keeps working when that page is in the same part, and links
      to pages you left out are removed. Links routed through named
      destinations, common in LaTeX and Word exports, stop working because the
      table of names is document-level too. Form fields keep their visible
      values, but the form dictionary that makes them editable isn't copied
      either, so they may stop behaving as fields. A digital signature is no longer valid in any
      part, because it covered the exact bytes of the original file.
  - q: How do I split a PDF into equal chunks, such as every 4 pages?
    a: >-
      Choose **Every N pages** and type 4. A 25-page file becomes seven PDFs:
      six of four pages and a seventh holding page 25 alone, because the last
      file takes whatever is left. The summary line lists every chunk before you
      press Split, and the file names are zero-padded (`pages-01-04`,
      `pages-05-08`…) so they sort correctly in any file manager.
  - q: Can I change the page order while extracting?
    a: >-
      Yes. In extract mode the output follows the order you type, so `9, 1-3`
      puts page 9 first, and `12-10` writes pages 12, 11 and 10 in that order.
      Clicking a thumbnail adds the page in number order while your list is
      ascending, and appends it to the end once you've typed a custom order.
      Duplicates are dropped, so each page appears once.
  - q: How do I delete pages from a PDF with this?
    a: >-
      Extract everything except the pages you want gone. To drop page 5 from a
      12-page file, press **Select all**, then click thumbnail 5 (the field
      now reads `1-4, 6-12`) and split. In "every page" and "every N pages" modes,
      clicking a thumbnail leaves that page out of the output in the same way.
  - q: Is the PDF uploaded anywhere?
    a: >-
      No request carries it. The file is read with the browser's File API,
      pdf.js draws the thumbnails in a Web Worker on your device, pdf-lib
      writes each part in the page itself, and fflate builds the ZIP in memory
      before the browser saves it. Disconnect from the network after the page
      loads and a split still completes.
---

## How to use

1. Drop one PDF onto the box, or click it to choose a file. The name, page count and size appear, and the grid fills with numbered thumbnails. Only pages scrolled into view are drawn, so a 300-page file opens as quickly as a 3-page one.
2. Under **How to split**, pick one of four outputs: the selected pages as one PDF, one PDF per comma-separated range, one PDF per page, or a new PDF every N pages.
3. Choose pages by clicking thumbnails (Space toggles the focused one, Shift+click adds a run) or by typing into **Pages**, for example `1-3, 5, 9-`. In split-by-ranges mode, clicking a page cuts a new file at that point instead, and clicking the first page of a file joins it back onto the previous one.
4. Read the line above the button. It states what will be written before anything happens, such as "3 files: pages 1–3, 4–10, 11–24".
5. Press **Split PDF**. A single result downloads as a PDF named like `report-pages-1-3.pdf`; several results arrive together in one ZIP, and each part is also listed with its own download button.

## How it works

Under the hood, a PDF is a web of numbered objects. The catalog points to a page tree, each page is a dictionary, and that dictionary refers to a content stream (the drawing instructions) and a resources dictionary naming the fonts, images and colour spaces the instructions use. Splitting means building new, smaller graphs that contain only some of the pages.

Two libraries share the work. pdf.js opens a copy of the file inside a Web Worker and renders each visible page to a canvas about 128 CSS pixels wide, which is turned into a small JPEG for the thumbnail; the canvas is then emptied so its memory is released straight away. pdf-lib parses the same bytes into objects, pausing every 1,500 objects so the page stays responsive while a large file loads.

For each output, the tool creates an empty document and copies the chosen page dictionaries into it one at a time, following every reference they contain: content streams, fonts, images, annotations. Settings such as `MediaBox` and `Rotate` that the original page takes from higher up in the page tree are written onto the copy itself, so a landscape page stored as A4 portrait with a 90° rotation still opens sideways, and a US Letter page keeps its 612 × 792 point size beside A4 pages at 595 × 842. One copier serves a whole part, which is why a font shared by pages 4 to 10 lands in that part once rather than seven times.

Following references blindly has a trap. A table of contents whose links point to pages 30 to 60 would pull all of those pages into the part as invisible objects, along with their images. Before saving, the tool re-aims each link that points straight at a page to that page's copy when it is in the part, removes such links when it isn't, then walks the new document from its catalog and deletes every object nothing points to. pdf-lib then serialises the result with compressed object streams.

Worked example: `tender-2026.pdf` has 24 pages and weighs 2.4 MB. Every page carries the same 180 KB logo, the text uses 260 KB of embedded font subsets, and each page's own content averages 82 KB. Typing `1-3, 4-10, 11-` in range mode produces three files of roughly 0.69 MB, 1.01 MB and 1.59 MB. Each part needs the logo and fonts, so the shared 440 KB is stored three times and the parts total about 3.3 MB, some 37% more than the original. The ZIP stores them without recompression because their streams are already deflated, and the status line reports the original and combined sizes so the growth is visible.

## Use cases & limitations

People typically reach for this to send one section of a longer document: the signed pages of a contract, a single chapter of a scanned manual, or one statement out of a year-long bundle. Fixed chunks suit upload portals that cap page counts, and extracting everything except one page is the quickest way to delete a blank or wrongly scanned sheet. To stitch parts back together afterwards, use [Merge PDF](/tools/merge-pdf/); to turn individual pages into images, use [PDF to JPG](/tools/pdf-to-jpg/).

Several things don't come along, because they live at document level rather than on pages:

- **Bookmarks and page labels.** The outline is gone, and a part that started at page "iv" numbers from 1.
- **Form behaviour.** Filled-in values stay visible, but fields may no longer be editable.
- **Signatures.** Any existing digital signature becomes invalid; re-sign the part with [Sign PDF](/tools/sign-pdf/) if needed.
- **Accessibility tags, document-level attachments and document JavaScript** are not carried over.

Splitting never shrinks the content itself: scanned pages stay as images, and shared fonts are duplicated across parts as described above. Encrypted files are refused rather than half-written, and files over 200 MB are declined because the original, its parsed form and every part are held in memory together.

## Privacy note

Reading, rendering, rewriting and zipping all happen in this tab. The parts don't inherit the original's document properties: the title, author, creating application and XMP metadata stay behind, and pdf-lib records itself as the producer with the time of the split. Metadata embedded inside individual images on a page does travel with the page. For photos you plan to share, the [EXIF remover](/tools/exif-remover/) clears that layer. Thumbnails exist only as temporary blob URLs, and pressing **Clear** revokes them and releases the document.
