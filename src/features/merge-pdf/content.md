---
name: Merge PDF
title: 'Merge PDF: Combine PDF Files Without Uploading | PrivacyKit'
description: Combine several PDFs into one file in your browser. Put them in order, take only the pages you need from each, and download the merged PDF. Nothing is uploaded.
category: pdf
keywords:
  - merge pdf
  - combine pdf
  - join pdf files
  - pdf merger
  - append pdf
  - combine pdf pages
  - merge pdf offline
icon: files
related:
  - split-pdf
  - sign-pdf
  - jpg-to-pdf
  - pdf-to-jpg
  - image-compressor
  - organize-pdf
  - unlock-pdf
  - fill-pdf-form
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: Do bookmarks, links and form fields survive the merge?
    a: >-
      Page content does: text, images and vector drawings come through
      unchanged, and so do most annotations attached to a page, such as
      comments, highlights, stamps and links to websites. Bookmarks (the
      outline panel) don't, because they belong to the source document rather
      than to any page, and pdf-lib copies pages. A link that jumps to another
      page keeps working when that page is part of the merge and goes dead
      when it isn't. Form fields are copied as they currently look, but the
      form definition lives at document level, so fields may display without
      staying fillable. Fill and flatten a form before merging if its answers
      matter.
  - q: Why was my password-protected PDF left out?
    a: >-
      There are two kinds of protection, and both stop a merge. A file that
      asks for a password before it opens can't be read at all without it, so
      pdf.js stops and the row is flagged **Password-protected**. A file that
      opens freely but carries an owner password (the kind that blocks
      printing or editing) is still encrypted, and pdf-lib, which writes the
      merged file, can't decrypt it; copying its pages would produce scrambled
      content, so that row is flagged **Encrypted**. Either way the file is
      skipped and the rest still merge. Save an unprotected copy from an app
      where you have the password, then add that copy.
  - q: What happens to a digitally signed PDF when it's merged?
    a: >-
      The signature stops validating. A digital signature covers the exact
      bytes of the file as it was when signed, and merging writes a new file
      with every object renumbered, so there's nothing left for the signature
      to check against. The signed page looks the same, because the visible
      signature box is just part of the page, but a PDF reader will report the
      signature as invalid or missing. Rows for signed files carry a **Signed**
      badge as a reminder. Keep the original signed file, and if the combined
      packet needs signing, sign it after merging rather than before.
  - q: How do I take only some pages from a file?
    a: >-
      Type them into that file's **Pages** box. `2-4, 9` takes pages 2, 3, 4
      and 9; `6-` runs from page 6 to the last page; `-3` means pages 1 to 3.
      Pages go in exactly the order you write them, so `7, 1-6` moves page 7
      to the front and `5-1` reverses a five-page file. A page listed twice is
      only included once. An empty box means every page. Anything that can't
      be used, such as a page past the end, shows an error under the box and
      blocks the merge until it's fixed.
  - q: Is there a limit on how many files or pages I can merge?
    a: >-
      The list holds up to 100 files and 400 MB in total. Both caps come from
      memory, not from pdf-lib: each source is read in full when its turn
      comes, the merged document is assembled in the tab, and the finished
      file exists as one block of bytes before the download starts, so a
      400 MB merge can briefly need more than a gigabyte of RAM. Page count on
      its own is rarely the problem. A 2,000-page text report may be only a few
      megabytes; high-resolution scans are what reach the limits.
  - q: Why is the merged file a different size from the originals added up?
    a: >-
      It usually lands within a few percent of the sum. It comes out smaller
      when pdf-lib packs objects into compressed object streams and leaves
      behind things the chosen pages don't use: bookmarks, attachments,
      document metadata and any pages you skipped. It comes out larger when
      several inputs embed the same font or logo, because each file's copy is
      kept separately; pdf-lib doesn't deduplicate resources across files.
      Choosing 2 pages from a file still brings every font and image those 2
      pages use, in full.
  - q: Can I merge PDF files on an iPhone or Android phone?
    a: >-
      Yes. Phones can't drag files into a web page, so tap **Select PDF
      files**: on iPhone and iPad that opens the Files app, and on Android the
      system file picker, and both let you pick several PDFs in one go. Each
      file then gets a row with its first-page thumbnail and page count, and
      **Move up**, **Move down** and **Sort by name** set the order without any
      dragging. The merged PDF lands in your Downloads (Files > Downloads on
      iPhone).
  - q: Are my PDFs sent anywhere?
    a: >-
      No. Each file is read from disk with the browser's File API. pdf.js
      opens it in a Web Worker on this page to count pages and draw the
      thumbnail, and pdf-lib assembles the merged document in the same tab.
      The output is handed to your downloads through a local `blob:` URL. The
      only network requests the tool makes are for its own code and the font and decoder files
      pdf.js uses to draw thumbnails, fetched from this site the first
      time you add a file, and none of them carries any part of your
      documents.
---

## How to use

1. Press **Select PDF files** and choose several PDFs at once, or drag them onto the dashed box on a computer. Press **Add more PDFs** later to append files to the bottom of the list. Once pdf.js has read a file, its row shows a thumbnail of page 1, its page count and its size.
2. Arrange the rows. The list reads top to bottom in the same order the pages will appear in the output. **Sort by name** puts the files in natural file-name order (`part-2` before `part-10`), and pressing it again reverses that. Press **Move up** or **Move down** on a row to shift it one place, or drag it by its thumbnail. **Remove** takes one file out; **Clear all** empties the list.
3. To use only part of a file, type pages or ranges into its **Pages** box, for example `2-4, 9`. Leaving the box blank keeps the whole file. A mistake shows in red under the box straight away.
4. Rename the output in **Output filename** if `merged.pdf` won't do, then press **Merge PDFs**. The download starts as soon as the file is written, and the line under the totals reports how many pages it holds and how big it is.

## How it works

Two libraries split the job. When a file is added, pdf.js opens it in a Web Worker to count its pages, check whether it is encrypted, signed or carries a form, and render page 1 about 52 pixels wide for the thumbnail. The document is then closed again. Only the `File` handle stays in the list, so a long queue of large files costs almost no memory until you press Merge.

Merging is pdf-lib's work. `PDFDocument.create()` starts an empty document, and the list is processed from the top down. Each source is parsed in full, then every chosen page is copied across. A PDF page is a dictionary that points at other objects: content streams holding the drawing operators, fonts, images and annotation dictionaries. Copying a page therefore means copying that dictionary and everything it references, with each object given a new number in the destination file. Attributes a page inherits from its parent node in the page tree, notably `/MediaBox` and `/Rotate`, are written onto the page itself first, so a landscape page stays landscape and a page turned 90° stays turned.

Sizes are never normalised. Page dimensions are measured in points, 1/72 of an inch each, so A4 is 595 × 842 and US Letter is 612 × 792; the two can sit next to each other in the merged file, each keeping its own size. Nothing is resampled or re-encoded either, which means scanned pages keep their original image quality and text stays selectable.

Two housekeeping steps keep the output honest. Before copying, any reference from a chosen page to a page you didn't choose, such as a "see page 9" link, is cut, so the skipped page can't ride along as a hidden object. After copying, any object that nothing in the new document points at is deleted. `save()` then writes the result with compressed object streams and a fresh cross-reference table, and the bytes become a Blob for the download.

A worked example: `cover-letter.pdf` (3 pages), `report.pdf` (12 pages) and `appendix.pdf` (2 pages), listed in that order with every Pages box blank, merge into a 17-page document.

| Pages in the merged file | Copied from |
|---|---|
| 1–3 | cover-letter.pdf, pages 1–3 |
| 4–15 | report.pdf, pages 1–12 |
| 16–17 | appendix.pdf, pages 1–2 |

Typing `1-10` into the report's box drops its last two pages and gives 15 pages, with the appendix now at 14–15. Dragging the appendix above the report instead puts its two pages at 4–5 and pushes the report to 6–17.

## Use cases & limitations

The usual reason is a form or portal that accepts exactly one upload: a job application wanting cover letter, résumé and transcripts together, an insurance claim with its supporting quotes, a rental application with payslips attached, or a thesis whose chapters were exported separately. If some of the pieces are photos of paper rather than PDFs, make them into pages with [JPG to PDF](/tools/jpg-to-pdf/) before adding them here. For the reverse job, pulling a few pages out of one big file, use [Split PDF](/tools/split-pdf/).

Know what doesn't carry over before relying on the result:

- **Bookmarks and outline**: dropped. They belong to the source document, not to its pages.
- **Forms**: field widgets come across showing their current values, but the document-level form definition doesn't, so fields may stop being fillable and any calculation scripts stop running.
- **Digital signatures**: any existing signature becomes invalid, because the bytes it covered no longer exist. Merge first, then add signatures with [Sign PDF](/tools/sign-pdf/) or your usual signing app.
- **Document properties**: the inputs' title, author, page labels, attached files and accessibility tags aren't copied. The new file's properties name pdf-lib as the producer.
- **Encrypted files**: anything with an open password or an owner password is flagged and left out rather than merged badly.

Merging large scans is limited by the tab's memory rather than by page count; the FAQ below has the numbers.

## Privacy note

Combining files is often the last step before they go somewhere official, which is a good moment to keep them on your own machine. Reading, copying and writing all happen in this tab, and the merged PDF goes straight from memory to your downloads folder. Closing or reloading the page discards every byte. As a side effect, the document-level metadata of your inputs, including any author names stored in their properties, is not carried into the merged file.
