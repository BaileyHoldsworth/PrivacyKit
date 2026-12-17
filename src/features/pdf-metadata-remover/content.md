---
name: PDF Metadata Remover
title: 'PDF Metadata Remover: Strip Author, XMP & History | PrivacyKit'
description: See and remove the hidden metadata in a PDF (author, software, dates, XMP edit history, attachments, photo EXIF), then verify the result. Runs in your browser.
category: pdf
keywords:
  - remove pdf metadata
  - pdf metadata remover
  - strip pdf metadata
  - remove author from pdf
  - pdf xmp remover
  - clean pdf properties
  - pdf document properties
  - anonymise pdf
icon: eraser
related:
  - exif-remover
  - exif-viewer
  - merge-pdf
  - split-pdf
  - sign-pdf
  - jpg-to-pdf
  - unlock-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: I deleted the author in my PDF reader's properties. Why does it still show up?
    a: >-
      Usually for one of two reasons. First, a PDF can store the author twice:
      once in the Info dictionary that File > Properties edits, and again as
      `dc:creator` inside the XMP packet, which some apps leave alone. Second,
      many editors save changes as an incremental update, appending the new
      version to the end of the file while every earlier version, old author
      included, stays in the bytes above it. This tool removes both copies and
      rewrites the file from scratch, so only one revision survives.
  - q: Will the cleaned PDF look any different?
    a: >-
      No. Page content streams, fonts and images are copied across untouched,
      so text stays selectable and pages render identically. The only image
      change is optional and lossless: metadata segments are cut out of
      embedded JPEGs while the compressed pixel data is kept byte for byte.
      What can change is everything that depended on the exact old bytes or
      the XMP: digital signatures stop validating and a PDF/A conformance
      claim disappears.
  - q: Can a cleaned PDF still identify me?
    a: >-
      Yes, through what is on the pages. A name in a header or footer, tracked
      changes that were flattened into the text, a scanned signature, a
      letterhead logo or a photo of your street all survive, because they are
      content rather than metadata. Redaction is a separate job: a black box
      drawn over text in most editors leaves the text underneath, still
      copyable. Read through the pages before you share them.
  - q: What's the difference between this and printing to PDF?
    a: >-
      Print to PDF throws the document structure away and draws a new file,
      which loses links, bookmarks, form fields and often selectable text, and
      the new file gets its own Producer and Creator stamps (for example
      "macOS Quartz PDFContext" or "Microsoft: Print To PDF") plus fresh
      dates. This tool keeps the document as it is and deletes only the
      metadata, then shows you what is left.
  - q: Does it work on password-protected PDFs?
    a: >-
      No. If a file is encrypted, either with a password to open it or a
      permissions password that blocks printing or copying, every string and
      stream inside is enciphered, and pdf-lib can't decrypt it. The tool says
      so and stops rather than writing a broken file. Open the PDF in an app
      where you have the password, save an unprotected copy, and clean that.
  - q: Is my PDF uploaded anywhere while it's cleaned?
    a: >-
      No. The file is read with the browser's File API and parsed by pdf-lib
      inside this tab; the cleaned copy is built in memory and handed to your
      downloads through a local `blob:` URL. The only network requests are for
      the tool's own code: pdf-lib, and pdf.js for the second verification
      pass, both fetched from this site. Neither request carries any part of
      the document, and the page keeps working offline once loaded.
---

## How to use

1. Drop a PDF on the dashed box, or click it (or press Enter while it has focus) to pick one. The file is parsed straight away and four lists fill in: document properties, the XMP packet, attachments, and other traces.
2. Read what the file is carrying. Dates are decoded into plain form, the XMP edit history is listed one save per line, and **Show the raw XMP packet** opens the exact XML so nothing is summarised away.
3. Under **What to remove**, keep or untick the optional items: attachments, comment author names, and EXIF inside embedded photos. Choose whether the creation and modification dates are deleted or set to 1 January 2000.
4. Press **Remove metadata**. The new file is checked twice, and the **Verification** list marks each check Clean, Kept (you chose to keep it) or Remains.
5. Press **Download cleaned PDF**. It is saved with `-clean` added to the original name; your original file is not changed.

## How it works

Take a date as it is stored in a real Info dictionary: `D:20260311091530+10'00'`. Decoded, that is 11 March 2026 at 09:15:30, ten hours ahead of UTC. In March, Sydney and Melbourne are on daylight saving at UTC+11 while Brisbane stays on UTC+10, so this single field narrows the author to Queensland (or a short list of other places on the same offset) and gives the minute they were at their desk. Metadata leaks like that are why the tool shows every field before touching anything.

A PDF keeps document-level metadata in two places. The **Info dictionary**, referenced from the file trailer, holds up to nine standard keys (Title, Author, Subject, Keywords, Creator, Producer, CreationDate, ModDate, Trapped) plus any custom keys an app invents, such as `Company` or `SourceModified`. The **XMP packet** is an XML stream linked from the document catalog's `/Metadata` entry. Adobe apps fill it with `dc:creator`, `xmp:CreatorTool`, `pdf:Producer`, a permanent `xmpMM:DocumentID`, and an `xmpMM:History` sequence logging each save with its time and software. Pages, images and fonts can carry XMP packets of their own.

Cleaning is done with pdf-lib, and is deliberately structural rather than a text search:

- The Info dictionary is unlinked from the trailer (or replaced by one holding only the two neutral dates). pdf-lib is told not to stamp its own Producer or dates, which it does by default.
- Every `/Metadata` link is deleted from every dictionary in the file, along with `/PieceInfo` (private data some design apps embed, occasionally an entire editable copy of the artwork) and `/LastModified` stamps.
- Optional: the `EmbeddedFiles` name tree, PDF/A-3 associated files and paperclip annotations are dropped; author names (`/T`) and timestamps are deleted from comments, with form fields left alone because their `/T` is a field name; and inside each embedded JPEG the APP1 (EXIF, XMP), APP13 (IPTC) and comment segments are cut while the colour-profile segments and compressed scan data stay.
- The trailer's `/ID`, a file identifier that normally survives every save, gets 16 fresh random bytes.
- Finally, every object that nothing points to any more is deleted. Without this step the old Info dictionary and XMP streams would still be written out, because pdf-lib saves every object it has parsed, reachable or not. Older revisions disappear in the same pass: the file is serialised once, with a single cross-reference table.

Verification parses the output from its bytes again and repeats the whole inspection, then asks pdf.js, a separate parser from a different project, for the properties, XMP and attachments it can see. Both have to come back empty for the **Verified clean** badge.

## Use cases & limitations

Typical moments: a contract draft going to the other side, a tender or grant application, a manuscript for blind peer review, a CV sent to a recruiter, or a report published on a website. In each, the Author field, the company name in a custom key or a history entry naming an internal server path tells the reader more than you meant to. Scanned packets built from phone photos are another: a PDF assembled from camera JPEGs can keep every photo's EXIF, GPS position included. For loose photos rather than PDFs, use the [EXIF remover](/tools/exif-remover/); if the PDF needs combining or trimming, do that first with [Merge PDF](/tools/merge-pdf/) or [Split PDF](/tools/split-pdf/), then clean the result last.

Limitations worth knowing:

- **Page content is not metadata.** Names, logos, signatures and photos drawn on the page remain; so does text hidden under a drawn box.
- **Signatures break.** A digital signature covers the exact original bytes, so it becomes invalid. Clean first, then sign, for example with [Sign PDF](/tools/sign-pdf/).
- **PDF/A loses its label.** The conformance claim lives in XMP, so archive validators will stop treating the file as PDF/A.
- **Encrypted files are refused**, and images compressed in formats other than plain JPEG (JPEG 2000, or a JPEG wrapped in a second filter) are not checked for embedded metadata.
- **Large files** are held in memory several times over while they are rewritten, which is why the limit is 200 MB.

## Privacy note

Nothing in this tool needs a server. Parsing, removal, rewriting and both verification passes happen in this browser tab, and the original bytes are dropped from memory when you clear the tool or leave the page. The file identifier written into the cleaned copy comes from the browser's cryptographic random number generator, so it cannot be traced back to the original document's identifier.
