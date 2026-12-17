---
name: Rotate PDF
title: 'Rotate PDF: Turn One Page or Every Page and Save | PrivacyKit'
description: Rotate PDF pages left, right or 180° in your browser. Turn every page or one sideways scan, check the thumbnails, then save the fixed copy. Nothing is uploaded.
category: pdf
keywords:
  - rotate pdf
  - rotate pdf pages
  - rotate pdf and save
  - turn pdf sideways
  - rotate one page in pdf
  - fix upside down pdf
  - rotate pdf 90 degrees
  - rotate scanned pdf
  - pdf rotator
  - flip pdf page
icon: rotate-clockwise
related:
  - organize-pdf
  - merge-pdf
  - split-pdf
  - add-page-numbers-pdf
  - pdf-to-jpg
  - sign-pdf
  - jpg-to-pdf
  - pdf-metadata-remover
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I rotate a PDF and save it permanently?"
    a: >-
      Rotating a PDF permanently means changing the `/Rotate` value stored in
      each page, which is what the **Save rotated PDF** button writes. Open the
      file, turn the pages with the buttons, then save; the downloaded copy
      (named like `lease-rotated.pdf`) opens the right way up in every reader.
      The rotate button in Preview, Edge or Chrome's viewer often only changes
      the view on screen, which is why a file can look fixed and still open
      sideways for the next person.
  - q: "Can I rotate just one page of a PDF?"
    a: >-
      Rotating a single page is what the buttons under each thumbnail are for:
      each one turns only its own page 90° left or right, so one sideways scan
      in a 40-page contract can be fixed without touching the other 39. To turn
      a scattered set at once, choose **Pages I list…**, type something like
      `3, 7-9`, and use the bulk buttons. Odd or even pages, and pages that are
      currently landscape or portrait, can be picked the same way.
  - q: "Does rotating a PDF reduce its quality?"
    a: >-
      Rotating a PDF here doesn't touch quality at all, because nothing is
      redrawn. Text stays selectable, vector drawings stay sharp and embedded
      images keep every pixel; only one number per page changes. The file size
      can shift by a few kilobytes because pdf-lib rewrites the file's
      cross-reference table and compresses its object list, but the page
      content streams are copied byte for byte.
  - q: "Why does my PDF still open sideways after I rotated it in a viewer?"
    a: >-
      A PDF opens sideways again when the viewer you rotated it in only changed
      its own display and never saved a new `/Rotate` value. Many readers treat
      rotation as a view setting, like zoom. Open the original here, turn the
      pages, and save: the angle is written into the page dictionaries, so
      Acrobat, Preview, browsers and phone apps all show the same orientation.
  - q: "Will bookmarks, links and form fields still work after rotating?"
    a: >-
      Bookmarks, links and form fields all keep working after a rotation,
      because this tool edits the original document in place instead of
      copying pages into a new one. Outlines, page labels, attachments and
      document properties come through untouched. A digital signature is the
      exception: it covers the exact bytes of the signed file, so any rewrite,
      even a rotation, makes readers report it as invalid.
  - q: "Can I rotate a password-protected PDF?"
    a: >-
      A password-protected PDF can't be rotated here. Files that need a
      password to open are refused, and so are files that open freely but are
      encrypted to restrict editing, because pdf-lib can't write encrypted
      content back out. Unlock the file in a reader where you know the
      password, or use its Print to PDF option where printing is allowed, then
      rotate the unprotected copy.
  - q: "Is the PDF uploaded to a server when I rotate it?"
    a: >-
      The PDF is not uploaded anywhere. The browser reads it into memory,
      pdf.js draws the thumbnails in a Web Worker inside this tab, and pdf-lib
      rewrites the page dictionaries on the page itself before the download
      starts. You can disconnect from the network once the page has loaded and
      rotate as many files as you like.
---

A scanned page that arrives sideways, or a landscape table bound into a portrait report, is the usual reason to rotate PDF pages, and this tool turns any page by 90° or 180° and saves the result as a new file that opens correctly everywhere. Thumbnails show each page as it will look, and pages you don't touch are left exactly as they were.

## How to use

1. Click the dashed area and pick your PDF, or drag the file there from your desktop. Its name, page count and a thumbnail grid appear; only thumbnails scrolled into view are drawn, so long files open quickly.
2. Turn single pages with the two buttons under each thumbnail, or click the thumbnail itself for a quarter turn clockwise. Keyboard users can Tab to one page's buttons and move along the grid with the arrow keys.
3. For many pages at once, pick a group under **Rotate which pages** (all, odd, even, currently landscape, currently portrait, or a list such as `2-4, 9`) and press **Rotate left 90°**, **Rotate right 90°** or **Rotate 180°**.
4. Turned pages are outlined and labelled with their change, and **Pages turned** counts them. **Undo all turns** puts everything back.
5. Press **Save rotated PDF**. The copy downloads as the original name plus `-rotated`.

## How it works

Rotation in a PDF is a single number: every page dictionary may carry a `/Rotate` entry, a multiple of 90 that tells a reader how many degrees clockwise to turn the page when showing or printing it, as defined in [ISO 32000-2](https://www.iso.org/standard/75839.html). The drawing instructions themselves are never altered, which is why rotation is lossless.

The tool reads the file twice in parallel. pdf.js renders thumbnails in a worker, and pdf-lib parses the document structure on the page. For each page it records the angle already stored, including one inherited from a parent node in the page tree (some generators set `/Rotate` once for a whole section). Your turns are kept as a separate offset. On save, the new value is the stored angle plus your offset, folded back into the range 0 to 270:

| Stored `/Rotate` | You press | Written `/Rotate` | Result on screen |
|---|---|---|---|
| 0 | Rotate right 90° | 90 | Top edge now on the right |
| 90 | Rotate left 90° | 0 | Back to the page's natural orientation |
| 270 | Rotate right 90° | 0 | Quarter turn clockwise from how it showed |
| 180 | Rotate 180° | 0 | Upside-down scan fixed |
| −90 | nothing | −90, left as stored | Unchanged (shows like 270) |

Worked example: `survey-2027.pdf` has 18 pages. Page 11 is an A3 site plan the scanner stored as A3 portrait with `/Rotate 90`, so it already shows landscape, but upside down. Pressing **Rotate 180°** on it alone gives 90 + 180 = 270, which is written to page 11 only. The other 17 page dictionaries are not modified, and the outline, form and metadata stay in place because the document is edited in place and saved with compressed object streams.

## Use cases & limitations

Typical jobs: straightening a phone scan where every other page came in upside down (choose **Even pages** and **Rotate 180°**), turning a landscape spreadsheet printout so it reads on screen, or fixing a single sideways appendix before you [merge it](/tools/merge-pdf/) with other files or [sign the document](/tools/sign-pdf/).

Limits worth knowing:

- **Only quarter turns.** A page scanned at a slight angle (say 3°) can't be deskewed this way; that needs image processing.
- **Encrypted files are refused**, whether they need a password to open or only restrict editing.
- **Signatures stop validating** once a signed file is rewritten.
- **Files up to 200 MB.** The whole document is held in memory while it is parsed and saved.

## Privacy note

Thumbnails, parsing and saving all happen in this tab, and nothing about the document is transmitted. Pressing **Clear** revokes the thumbnail images and releases both parsed copies from memory.
