---
name: Rearrange PDF Pages
title: 'Rearrange PDF Pages: Reorder, Delete or Rotate | PrivacyKit'
description: Rearrange PDF pages in your browser. Drag thumbnails into a new order, delete pages from the PDF, rotate or duplicate them, undo slips, then save a new file.
category: pdf
keywords:
  - rearrange pdf pages
  - reorder pdf pages
  - delete pages from pdf
  - remove pages from pdf
  - organize pdf
  - move pages in pdf
  - pdf page organizer
  - change page order in pdf
  - duplicate pdf page
  - sort pdf pages
icon: layout-grid
related:
  - split-pdf
  - merge-pdf
  - rotate-pdf
  - add-page-numbers-pdf
  - pdf-to-jpg
  - pdf-metadata-remover
  - crop-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I rearrange pages in a PDF?"
    a: >-
      Rearranging pages in a PDF here works by dragging thumbnails or by
      selecting pages and pressing **Move earlier** or **Move later**. Open the
      file, put the pages in the order you want, then press **Save new PDF**;
      the result downloads with `-organised` added to its name. The position
      number under each thumbnail is where that page will sit in the new file,
      and "from p. 7" shows where it came from.
  - q: "How do I delete pages from a PDF?"
    a: >-
      Deleting pages from a PDF takes a selection and one button: click the
      pages you don't want (Shift+click selects a run), press **Delete** or the
      Delete key, then save. The new file is built only from the pages you
      kept, and objects nothing refers to any more are swept out before
      saving, so the deleted pages' text and images are not hiding inside it.
      **Undo** brings pages back until you save.
  - q: "Can I move several PDF pages at once?"
    a: >-
      Several PDF pages can be moved at once: select them all, then drag any
      one of them, or press **Move earlier** or **Move later** repeatedly. The
      selection travels as a group and keeps its internal order, which makes
      it easy to shift an appendix of six pages ahead of the conclusion
      without moving each page separately. Alt plus an arrow key does the same
      from the keyboard.
  - q: "Can I undo a change while organising a PDF?"
    a: >-
      Every change can be undone, one step at a time, up to the last 100
      actions. The Undo button names the action it will reverse ("Undo
      delete", "Undo move"), and Ctrl+Z or Cmd+Z does the same. **Start over**
      returns to the original order with nothing deleted or turned, and is
      itself undoable.
  - q: "Do links and bookmarks survive rearranging a PDF?"
    a: >-
      Links between pages that you keep survive rearranging and follow the
      page to its new position; links pointing at a deleted page are removed
      so they don't lead nowhere. Bookmarks, form-field behaviour and document
      properties such as title and author don't carry over, because they
      belong to the old document rather than to any page, and the new file is
      assembled from pages alone.
  - q: "Why does the reorganised PDF have a different file size?"
    a: >-
      The reorganised PDF changes size because it holds only what its pages
      use. Deleting a page that carried a large photo removes that photo, and
      leftovers from earlier edits that the original still stored are dropped.
      A duplicated page adds very little, typically under a kilobyte, because
      the copy reuses the first one's content and images instead of storing
      them twice.
  - q: "Is the PDF uploaded when I rearrange its pages?"
    a: >-
      The PDF is not uploaded. pdf.js draws the thumbnails in a worker inside
      this tab, pdf-lib builds the new file on the same page, and the download
      comes straight out of memory. Nothing about the document is transmitted,
      which you can confirm in your browser's network panel.
---

A scan that came out in the wrong order, a contract with a blank page in the middle, or a report whose appendix belongs at the front: this tool lets you rearrange PDF pages, delete the ones you don't need, rotate or duplicate others, and save the result as a new file. Changes are previewed as thumbnails and nothing is final until you save.

## How to use

1. Bring in your PDF by clicking the dashed area or dragging the file over it. Every page appears as a numbered thumbnail.
2. Select pages by clicking them; Shift+click selects a run, and **Select all** or **Select none** reset the choice.
3. Use the toolbar on the selection: **Move earlier**, **Move later**, **Rotate left**, **Rotate right**, **Duplicate** or **Delete**. With a mouse you can also drag a page, or a whole selection, to a new spot.
4. Made a mistake? **Undo** reverses the last action, and **Start over** restores the original.
5. Press **Save new PDF** to download the rearranged file.

## How it works

Rearranging PDF pages here builds a brand-new document: pdf-lib copies each page you kept out of the original, in your new order, into an empty PDF, along with the fonts, images and annotations that page refers to.

While you work, nothing is rewritten. The tool keeps a list of entries, each pointing at a page of the original plus a number of quarter turns, and every move, deletion or copy edits only that list. Each change first stores the previous list, which is how **Undo** can step back. Saving walks the list once. A page that appears twice is copied the first time; the second entry gets a new page object sharing the same content stream and resources. Rotation is added to whatever `/Rotate` value the page already had.

A worked example: a 12-page `site-visit.pdf` where page 12 is the cover, pages 3 and 9 are blank, page 5 is a form you need twice and page 7 is a sideways photo already stored with `/Rotate 90`.

| Action | Effect on the list |
|---|---|
| Delete pages 3 and 9 | 1, 2, 4, 5, 6, 7, 8, 10, 11, 12 |
| Move page 12 to the front | 12, 1, 2, 4, 5, 6, 7, 8, 10, 11 |
| Duplicate page 5 | 12, 1, 2, 4, 5, 5, 6, 7, 8, 10, 11 |
| Rotate page 7 right | page 7 written with `/Rotate 180` (90 + 90) |

The saved file has 11 pages. Before writing, links to pages 3 and 9 are removed and every object the new document can't reach from its catalog is deleted, so the blank pages leave nothing behind.

## Use cases & limitations

Common jobs: putting a scanned stack back in order, removing blank or duplicate scans, deleting pages with personal details before sharing, moving a signature page to the end, or repeating a form page. To combine pages from several files, [merge them](/tools/merge-pdf/) first; to pull a few pages into a separate file, [Split PDF](/tools/split-pdf/) is quicker.

Limits:

- **One PDF at a time.** Inserting pages from another file means merging first.
- **Document-level features are dropped**: bookmarks, form logic, page labels and document properties.
- **Dragging needs a mouse.** On touch screens, select pages and use **Move earlier** and **Move later**.
- **Encrypted files are refused**, and digital signatures don't survive.

## Privacy note

Thumbnails, edits and the new file all stay in this tab's memory. **Clear** revokes the thumbnail images and drops both parsed copies of the document.
