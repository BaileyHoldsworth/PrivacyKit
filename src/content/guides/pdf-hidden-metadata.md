---
title: What Hidden Metadata a PDF Carries
description: "Info dictionary vs XMP, incremental saves that keep the old author, attachments and black-box redactions: what a PDF hides and how to strip it properly."
tools:
  - pdf-metadata-remover
  - exif-remover
relatedGuides:
  - are-online-pdf-tools-safe
  - exif-data-privacy
  - electronic-vs-digital-signatures
updated: 2026-12-17
---

To remove metadata from a PDF you have to clear two separate stores, the Info dictionary and the XMP packet, and then rewrite the whole file so the old values are not left behind in an earlier revision. Deleting the Author in a reader's properties dialog, or running a tool that saves incrementally, usually hides the data without removing it. Attachments, comments and badly redacted text sit in yet another layer, and each needs its own check.

## Two stores for the same facts

The older store is the document information dictionary, referenced from the file's trailer. ISO 32000-1 defines nine standard keys: Title, Author, Subject, Keywords, Creator (the app that made the original document), Producer (the library that wrote the PDF), CreationDate, ModDate and Trapped. Apps may add custom keys of their own, and plenty do: `Company`, `SourceModified` and internal document numbers turn up often.

The newer store, added in PDF 1.4, is an XMP packet: a block of XML in a metadata stream, linked from the document catalog's `/Metadata` entry. It repeats much of the same information under different names (`dc:creator` for the author, `xmp:CreatorTool` for the app) and adds fields the Info dictionary never had, such as a permanent `xmpMM:DocumentID` and an `xmpMM:History` list that Adobe software extends on each save. Pages, images and fonts can carry XMP packets of their own.

The two stores are independent. A tool that empties one leaves the other alone, so a file can show no author in one app and a full name in another. PDF 2.0 deprecates every Info key except the two dates in favour of XMP, but the dictionary is still present in nearly every PDF written today.

## How an incremental save keeps the old author

Section 7.5.6 of the PDF specification lets a file be updated "incrementally without rewriting the entire file": changes "shall be appended to the end of the file, leaving its original contents intact." Each update adds fresh copies of the changed objects, a cross-reference section pointing at them, a trailer with a `/Prev` link to the previous one, and its own `%%EOF` marker. A reader follows the newest trailer and never displays the superseded objects, but they are all still in the bytes.

Digital signatures depend on this, and many editors use it for everyday saves because it is fast. For metadata removal it is a trap.

## A worked example with exiftool

ExifTool is an excellent metadata tool, and its documentation is candid that it writes PDFs this way: the edits are "fast and reversible", and "old information is never actually deleted from the file." Here is what that looks like.

The test file, `tender-response.pdf`, is 2,138 bytes. Its Info dictionary names `Priya Raman` as Author and `Raman Civil Pty Ltd` in a custom Company key, and its XMP packet repeats the name as `dc:creator`. Strip it with the command most tutorials recommend:

```
$ exiftool -all:all= tender-response.pdf
Warning: [minor] ExifTool PDF edits are reversible. Deleted tags may be recovered!
    1 image files updated
```

Afterwards `pdfinfo` reports no Title, no Author and `Metadata Stream: no`. Yet the file grew from 2,138 to 2,395 bytes, and the 257 new bytes at the end are an incremental update:

```
%BeginExifToolUpdate
2 0 obj
<<
/Type /Catalog
/Pages 1 0 R
>>
endobj
xref
0 1
0000000006 65535 f
2 1
0000002159 00000 n
6 2
0000000007 00001 f
0000000000 00001 f
trailer
<<
/Size 8
/Root 2 0 R
/Prev 1901
>>
%EndExifToolUpdate 2138
startxref
2208
%%EOF
```

The replacement catalog has no `/Metadata` link, the new trailer has no `/Info` entry, and objects 6 and 7 (the old Info dictionary and XMP stream) are marked free. Readers therefore see nothing. Everything above byte 2,138 is untouched:

```
$ grep -a -c '%%EOF' tender-response.pdf
2
$ grep -a -o 'Priya Raman' tender-response.pdf | wc -l
       2
```

Both copies of the name, the Company value and the whole XMP packet are still in the file. Running `exiftool -PDF-update:all=` removes the update and returns a file that `cmp` confirms is byte-for-byte identical to the original. ExifTool's documentation suggests a follow-up rewrite with `qpdf --linearize` for exactly this reason. Rewriting the stripped file from scratch instead, by copying its one page into a new document, produced a 903-byte file with a single `%%EOF` and no trace of the name.

## Attachments, thumbnails, layers and comments

Metadata in the narrow sense is only part of what rides along:

- **Embedded files.** Attachments live in an `EmbeddedFiles` name tree or in paperclip annotations: the source spreadsheet, an earlier draft, a scanned ID. Most readers show them only in a side panel.
- **Thumbnails.** A page may carry a `/Thumb` image (section 12.3.4 of the specification). Few current writers embed one, but older files do, and editing the page does not necessarily regenerate it, so a thumbnail can still show the page as it was.
- **Hidden layers.** Optional content that is switched off does not render, but its drawing instructions remain. CAD exports and design files are the usual source.
- **Comments and form data.** Annotations store the reviewer's name in `/T` along with a timestamp, and form fields keep their values even when the field is hidden or sits off the visible page.
- **Photos.** A PDF assembled from phone pictures can keep each JPEG's EXIF block, GPS position included. Running loose photos through the [EXIF remover](/tools/exif-remover/) before they go into a PDF avoids that, and [the EXIF guide](/guides/exif-data-privacy/) covers what those fields reveal.

A raw text search misses most of this. Form values are often stored as UTF-16 hex, so the name `Mei Tanaka` appears in the bytes as `<FEFF004D00650069002000540061006E0061006B0061>`, and attachments and object streams are usually Flate-compressed. Searching the file for your name can prove that something is there; it can never prove that nothing is. Use a parser.

## Why black boxes are not redaction

A rectangle drawn over text is a second drawing instruction painted on top of the first. The text underneath is untouched, so copy and paste, a screen reader or any text extractor reads straight through the box. Public examples are easy to find:

- **TSA, 2009.** The Transportation Security Administration posted a screening procedures manual with sensitive passages covered by black boxes. As the Associated Press reported in December 2009, "the text was still embedded in the document and could be uncovered."
- **Facebook, 2018.** Defectively redacted filings in the Six4Three lawsuit showed, once the blacked-out passages were copied out, that Facebook had considered charging companies for access to user data.
- **Paul Manafort, 2019.** A defence filing in federal court in Washington in January 2019 had black bars that could be pasted into a new document, revealing the allegation that Manafort had shared polling data with Konstantin Kilimnik.

Proper redaction deletes the content under the box (text operators, image pixels, matching text in bookmarks or the hidden OCR layer of a scan) and then writes a new file, so no earlier revision still holds it. The failure is not limited to hurried legal teams. A 2021 study by Supriya Adhatarao and Cédric Lauradoux examined 39,664 PDFs published by 75 security agencies in 47 countries and found only seven agencies that sanitised even some of their files before publishing.

## Inspecting and cleaning a file

Start with tools that parse the structure rather than search the bytes:

| Check | Command (Poppler or ExifTool) | What it shows |
|---|---|---|
| Info dictionary | `pdfinfo file.pdf` | Title, Author, Creator, Producer, dates, and `Metadata Stream: yes/no` |
| XMP packet | `pdfinfo -meta file.pdf` | The raw XML |
| Both, labelled | `exiftool -a -G1 file.pdf` | Every field with its group (`PDF`, `XMP-dc`, `XMP-xmpMM`) |
| Attachments | `pdfdetach -list file.pdf` | Embedded file names |
| Revisions | `grep -a -c '%%EOF' file.pdf` | More than one usually means incremental updates, although a linearised (web-optimised) file has two by design |

To clean a file without installing anything, the [PDF Metadata Remover](/tools/pdf-metadata-remover/) runs in the browser tab. It shows every field first, deletes the Info dictionary and every `/Metadata` stream, optionally drops attachments, comment author names and photo EXIF, gives the file a fresh random `/ID`, and writes the whole document once so no earlier revision survives. It then re-parses the output with a second, independent parser before calling it clean.

Order matters. Finish editing, merging and splitting first, then redact with a tool that deletes the underlying content, then strip metadata, and sign last: a digital signature covers the exact bytes of the file, so any later cleaning breaks it, as explained in [electronic vs digital signatures](/guides/electronic-vs-digital-signatures/). And read the pages themselves before you send anything. A name in a footer is content, not metadata, and no metadata tool will touch it.

## Sources

- [ISO 32000-1:2008, Document management: Portable document format (Adobe's free copy)](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf), sections 7.5.6, 12.3.4, 14.3.2 and 14.3.3
- [Library of Congress: PDF 2.0, ISO 32000-2 format description](https://www.loc.gov/preservation/digital/formats/fdd/fdd000474.shtml)
- [ExifTool documentation: PDF tags and incremental updates](https://exiftool.org/TagNames/PDF.html)
- [Adhatarao and Lauradoux, "Exploitation and Sanitization of Hidden Data in PDF Files" (arXiv:2103.02707, 2021)](https://arxiv.org/abs/2103.02707)
- [Columbia Journalism Review: the Manafort filing and earlier redaction failures (January 2019)](https://www.cjr.org/analysis/manafort-mueller-redacted-document-ukraine.php)
- [Associated Press via NBC News: TSA document posted in error (December 2009)](https://www.nbcnews.com/id/wbna34335299)
