---
name: Unlock PDF
title: 'Unlock PDF: Remove a PDF Password You Know | PrivacyKit'
description: Unlock a PDF in your browser. Enter the password you were given and download an unencrypted copy that keeps its text, links and bookmarks. No cracking.
category: pdf
keywords:
  - unlock pdf
  - remove pdf password
  - pdf password remover
  - decrypt pdf
  - remove password from pdf
  - unlock pdf for printing
  - remove pdf restrictions
  - unsecure pdf
  - remove owner password pdf
  - pdf unlocker
icon: lock-open
related:
  - merge-pdf
  - split-pdf
  - organize-pdf
  - pdf-metadata-remover
  - pdf-to-text
  - sign-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I unlock a PDF without the password?"
    a: >-
      Unlocking a PDF that asks for a password at opening isn't possible here
      without that password, because the password is the source of the
      decryption key. For AES-256 files the key is derived through rounds of
      SHA-256, SHA-384 and SHA-512, so the only way in is guessing, and this
      tool never guesses. Ask the sender, or check the email the file came
      with: banks and utilities often use a date of birth or the last digits of
      an account number. A file that opens without a password and only blocks
      printing or copying needs no password at all.
  - q: "Why does my PDF open without a password but block printing or copying?"
    a: >-
      A PDF that opens freely but blocks printing has an owner password (also
      called a permissions password) and an empty user password. The file is
      genuinely encrypted, but because the open password is blank, every reader
      can derive the key. The `/P` number in the encryption dictionary then
      lists what the author allowed, and well-behaved readers grey out the rest.
      Those flags are a request, not cryptography, which is why this tool can
      write a copy without them once the file is open.
  - q: "Is it legal to remove a password from a PDF?"
    a: >-
      Removing a password from a PDF is normally fine when the document is
      yours or was sent to you with the password for your own use, such as a
      bank statement or payslip. It can be a problem when the protection is
      there to enforce someone else's rights, for example a purchased ebook or
      a report licensed for viewing only. Laws on circumventing access controls
      differ by country, so when the file belongs to someone else, ask them for
      an unprotected copy instead.
  - q: "Will the unlocked PDF keep its text, links and form fields?"
    a: >-
      An unlocked copy keeps the pages exactly as drawn: text stays selectable
      and searchable, fonts and images are copied without re-encoding, and
      links, bookmarks, attachments and AcroForm fields are carried across by
      pdf.js. The report under the button counts what came through. Digital
      signatures stop validating, because the signed bytes no longer exist, and
      a form built only in XFA (Adobe LiveCycle Designer) can't be rebuilt.
  - q: "Why is my PDF password rejected when I know it's right?"
    a: >-
      A PDF password is case-sensitive and compared exactly, so Caps Lock, a
      trailing space or a date typed as 1/7/1984 instead of 01071984 all fail.
      Older RC4 and AES-128 files only use the first 32 characters and encode
      them as PDFDocEncoding, so some non-Latin characters can't match;
      AES-256 files take up to 127 bytes of UTF-8. Either the open password or
      the owner password works here, because both lead to the same key.
  - q: "Is it safe to type a PDF password into this page?"
    a: >-
      Typing a PDF password here keeps it inside the tab: the password and the
      file go to pdf.js running in a Web Worker on this page, and the rebuilt
      copy is handed to your downloads through a local `blob:` URL. Nothing is
      uploaded, logged or stored by the tool, and pressing Clear or closing
      the tab discards both. If the browser offers to remember the password,
      that offer comes from its own password manager and can be declined.
---

Use this page to unlock PDF files you already hold the password for: type it once, and the tool writes a copy with the encryption taken out, so the file opens, prints and copies without asking again. It does not recover, guess or crack passwords. If the file asks for one and you don't have it, the only route is the person who set it.

## How to use

1. Drop the PDF on the box above, or click it to browse. The **Protection** readout says whether the file has an open password, a permissions password only, or nothing at all, and names its cipher, such as AES-256.
2. If it asks for a password, type it into **PDF password**. Tick **Show password** to check what you typed. Files protected by a permissions password skip this step; the list below the box shows which actions the author blocked.
3. Press **Unlock and download** (or **Remove restrictions and download**). A wrong password is refused with a message and nothing downloads, so you can simply try again.
4. Read the report: pages, links, bookmarks and form fields are counted in the new file against the original. **Download again** saves another copy without redoing the work.

## How it works

Unlocking works by letting pdf.js decrypt the file with your password and then copying every decrypted page into a new PDF that has no encryption dictionary. The [PDF standard, ISO 32000](https://www.iso.org/standard/75839.html), encrypts each string and stream in the file with a key derived from the user (open) password. When only an owner password is set, the user password is empty, so any reader can derive the key and the restrictions rest on the `/P` permission bits alone.

| Encryption dictionary | Cipher | First appeared |
|---|---|---|
| `/V 1 /R 2` | RC4, 40-bit | PDF 1.1 |
| `/V 2 /R 3` | RC4, up to 128-bit | PDF 1.4 (Acrobat 5) |
| `/V 4 /R 4`, `/AESV2` filter | AES-128 | PDF 1.6 (Acrobat 7) |
| `/V 5 /R 6`, `/AESV3` filter | AES-256 | PDF 2.0 (Acrobat X) |

pdf-lib reads that dictionary, which needs no password, for the Protection readout. pdf.js then opens the file in its worker, and its page extractor builds a fresh document from the decrypted objects: content streams, fonts, images, annotations, the outline, the AcroForm and the tag tree. pdf.js would re-apply the original encryption if every page came from one file, so a one-point blank page from a second, unencrypted document rides along and is deleted again with pdf-lib, which also restores the title and author.

A worked example: `strata-minutes.pdf` has 9 pages and an encryption dictionary reading `/V 4 /R 4 /P -2072` with an `/AESV2` filter and a blank user password. As a 32-bit pattern, -2072 has bits 3, 5 and 12 clear, so the list shows printing, copying and full-quality printing as blocked. pdf.js derives the 128-bit key by hashing the padded blank password with the file's `/O` string, `/P` and first file ID through MD5, then 50 more MD5 rounds. The result, `strata-minutes-unlocked.pdf`, holds the same 9 pages with no `/Encrypt` entry.

## Use cases & limitations

Statements, payslips and insurance letters often arrive locked with a date of birth or account number, which is tedious to retype and stops the file going into [Merge PDF](/tools/merge-pdf/) or [Split PDF](/tools/split-pdf/). A permissions password can also block printing a form you are meant to print.

Limits to know before relying on the copy:

- Certificate-encrypted files (Adobe public-key security) have no password to enter and are refused.
- Digital signatures become invalid. Keep the signed original if its signature matters.
- XFA-only forms can't be rebuilt. Hybrid forms keep their AcroForm fields.
- Document-level JavaScript, the original save history and the file's XMP metadata are not carried over. Run [PDF Metadata Remover](/tools/pdf-metadata-remover/) on the result if you want the title and author gone too.

## Privacy note

Passwords for statements and payslips are usually personal details in their own right. Here the password never leaves the tab, is not saved, and is cleared along with the file when you press Clear or close the page.
