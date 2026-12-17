---
title: Is It Safe to Upload PDFs to Online Tools?
description: What upload-based PDF services say they keep, what a PDF carries beyond its visible pages, and how to confirm in DevTools that a browser-only tool never uploads it.
tools:
  - merge-pdf
  - split-pdf
  - sign-pdf
  - pdf-metadata-remover
relatedGuides:
  - pdf-hidden-metadata
  - electronic-vs-digital-signatures
  - exif-data-privacy
updated: 2026-12-17
---

For a menu or a public brochure, yes: the big services encrypt uploads in transit and publish deletion policies, some as short as one or two hours. For an ID, a payslip, a contract or a medical letter, you are trusting a promise you cannot check, and the upload carries everything in the file, not only the pages you can see. A tool that processes the PDF inside your browser avoids the upload entirely, and the browser's own DevTools will show you within a minute whether a given tool really does.

## What three services publish about retention

Smallpdf, iLovePDF and Sejda are widely used PDF sites, and all three publish their file handling. Read side by side, the policies are reasonable, and they differ in ways that matter.

**Smallpdf's** Privacy Notice (last updated 29 July 2025) says it processes "the User Files and metadata (such as file size, file name, and file type)". For signed-in users it states "we delete User Files within one hour unless you save them to your file storage", and saved files you later delete are "generally" removed within 14 days. Without an account, it will "generally aim to delete User Files within a reasonable period of time after the last time they were opened", and that period restarts each time the file is reopened. It also states: "By default, the documents you process using our services are accessible to anyone with a unique sharable URL." Users can switch that off. Uploaded files are processed on Hetzner servers in the EU, and files sent to its AI features are not used to train models.

**iLovePDF's** Security & Privacy page says the original and the result are "deleted automatically within 2 hours", or immediately with the **Delete now** button, on servers in the European Economic Area by default. It keeps "a record of the activity (tool used, file name)" but not the content. Signed documents are the exception: they and their audit trail are kept for five years.

**Sejda's** Privacy Policy says uploaded and output files "will be permanently deleted after upload or processing respectively" and that "no backups are made of these files", without giving a fixed time. Files you share through a public link are copied and kept for seven days.

| Service | Stated deletion | Kept longer | Recorded about the file |
|---|---|---|---|
| Smallpdf | 1 hour when signed in; "a reasonable period" otherwise | Files saved to storage; e-sign records | File name, size and type |
| iLovePDF | Within 2 hours, or on request | Signed documents and audit trail, 5 years | Tool used and file name |
| Sejda | After processing; no time stated | Public share links, 7 days | Not stated in the policy |

None of this is careless. What a policy cannot give you is verification. Deletion happens on machines you will never see, file names sit in logs after the content is gone, and the hour or two of storage is exactly when a breach, a legal demand or a leaked share link would matter. A retention window also describes only the copy on disk, not what was processed or extracted while it was there.

## Everything in the file goes with it

An upload sends the whole file, and a PDF can hold far more than its pages:

- document metadata (author, software, dates, sometimes an edit history),
- form field values, including fields that are hidden or scrolled out of view,
- attachments, visible only in a reader's side panel,
- switched-off layers, comments with reviewer names, and signer certificates,
- earlier revisions left behind by incremental saves.

A worked example makes it concrete. `rental-application.pdf` is a one-page, 6,964-byte tenancy form. Excerpts from two standard inspection tools:

```
$ pdfinfo rental-application.pdf
Author:          Mei Tanaka
Creator:         Pages
Producer:        macOS Version 15.6 (Build 24G84) Quartz PDFContext
Form:            AcroForm

$ exiftool -CreateDate rental-application.pdf
Create Date                     : 2026:11:20 20:15:00+11:00

$ pdfdetach -list rental-application.pdf
1 embedded files
1: bank-statement-oct.csv
```

The four form fields hold a full name, a date of birth (`14/02/1991`), a driver licence number (`0471 552 918`) and a weekly income. The attached CSV, which never appears on the page, lists two salary credits of $3,240.00 with the employer's name. The metadata adds the exact macOS build that produced the file and a UTC+11:00 offset, which in November matches daylight saving time in New South Wales, Victoria, Tasmania and the ACT.

Merge that with a payslip on an upload site and all of it travels. To measure what the request looks like, the file was posted with `curl -F` to a local test server: the request body was 7,181 bytes, the 6,964-byte file plus 217 bytes of multipart framing. Browsers frame uploads slightly differently, but the pattern holds: an upload is a request roughly the size of your file. That is what to look for.

## What changes when the browser does the work

A browser-only tool sends you code, not the other way round. The page reads your file with the File API into the tab's memory, a JavaScript library such as pdf-lib or pdf.js parses and rewrites it there, and the result comes back as a `blob:` URL, which points at memory inside the browser rather than at any server. The [Merge PDF](/tools/merge-pdf/) tool works this way, as do the other PDF tools on this site.

That moves the question from "will they delete it?" to "does this code send anything?", and the second question has a checkable answer. The network panel lists every request the page makes, whichever script makes it, so it covers the tool's own code and anything else loaded on the page.

There are honest limits. Everything has to fit in the tab's memory, so very large files can fail. Jobs that need heavy engines, such as OCR or converting Word files, are mostly done on servers. And an encrypted PDF has to be unlocked before a browser library can rewrite it.

## Checking a tool in DevTools

These steps are for Chrome and Edge; Firefox and Safari have equivalent panels.

1. Open the tool's page, then DevTools (F12, or Cmd+Option+I on a Mac), and choose the **Network** tab. Tick **Preserve log** and clear the list.
2. Run the job on a test PDF whose size you know, say 2.4 MB.
3. Look at what appeared. Filter by **Fetch/XHR**, or type `method:POST` into the filter box, and click each request: the **Headers** tab shows its `content-length` and the **Payload** tab shows form data, often including your file name. An upload is a POST or PUT of about 2.4 MB. A browser-only tool sends nothing close to that size: script or WebAssembly files fetched by GET are code arriving, small analytics or ad requests can be opened and read the same way, and the download itself never touches the network.
4. For a stronger test, after that first run (so the tool's code has loaded), pick **Offline** from the throttling drop-down and run the job again. An upload tool fails. A browser-only tool finishes.

Check the **All** view too, because WebSocket traffic does not show under Fetch/XHR.

## Matching the tool to the document

A useful habit is to sort documents before choosing a tool. Anything already public, or that you would happily email to a stranger, can go to any reputable service. Identity documents, financial records, legal papers, health information and anything belonging to a client are better handled in the browser or in desktop software.

When you do upload, reduce what goes with the file: remove attachments and metadata first with the [PDF Metadata Remover](/tools/pdf-metadata-remover/), give the file a neutral name since names are logged, use the delete button when the job is done, and turn off share links. [What hidden metadata a PDF carries](/guides/pdf-hidden-metadata/) covers why removing metadata needs a full rewrite rather than a quick edit.

Signing deserves its own thought. [Sign PDF](/tools/sign-pdf/) places a drawn or typed signature image on the page without uploading anything, which suits everyday forms. It is not a certificate-based digital signature, and [electronic vs digital signatures](/guides/electronic-vs-digital-signatures/) explains when that difference matters.

## Sources

- [Smallpdf Privacy Notice (last updated 29 July 2025)](https://smallpdf.com/privacy)
- [iLovePDF: Security & Privacy](https://www.ilovepdf.com/help/security)
- [Sejda Privacy Policy](https://www.sejda.com/privacy)
- [W3C File API, including blob URLs](https://www.w3.org/TR/FileAPI/)
- [Chrome DevTools: Network features reference](https://developer.chrome.com/docs/devtools/network/reference)
- [ISO 32000-1:2008, the PDF 1.7 specification (Adobe's free copy)](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf)
