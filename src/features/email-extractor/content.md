---
name: Extract Emails from Text
title: "Extract Emails from Text: Email Address Extractor | PrivacyKit"
description: Extract emails from text, HTML or CSV files, drop duplicates, filter by domain and export a clean list as TXT or CSV. Scanning happens on your own device.
category: text
keywords:
  - extract emails from text
  - email extractor
  - email address extractor
  - extract email addresses from csv
  - pull emails from text
  - find email addresses in text
  - extract emails from html
  - email list cleaner
  - extract urls from text
icon: mail-search
related:
  - remove-duplicate-lines
  - sort-lines
  - text-redactor
  - find-and-replace
  - url-cleaner
  - word-counter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I extract email addresses from text?"
    a: >-
      To extract email addresses from text, paste it into the box above or
      drop a .txt, .csv, .html or .eml file onto the drop area, and the
      addresses appear in the results box as one clean list. Duplicates are
      removed by default. Choose one per line, comma-separated or
      semicolon-separated output, then copy the list or download it as a
      .txt or .csv file.
  - q: "Can I extract emails from an Excel or CSV file?"
    a: >-
      A CSV file can be dropped straight onto the extractor, and every
      address in every column is found. An Excel .xlsx file is a compressed
      binary format, so save it as CSV first (**File > Save As > CSV UTF-8**)
      or copy the cells and paste them into the box. The tool refuses binary
      files with a message rather than showing garbage.
  - q: "What counts as an email address?"
    a: >-
      An email address here is a local part of letters, digits and `. _ % + '
      -`, an @, then a domain of dot-separated labels ending in a label of at
      least two letters. Addresses longer than the limits in
      [RFC 5321](https://www.rfc-editor.org/rfc/rfc5321) (64 characters
      before the @, 254 in total) are skipped, and so are image names such as
      `logo@2x.png`, because `.png` is a file extension, not a domain.
  - q: "Does it find obfuscated addresses like name [at] example [dot] com?"
    a: >-
      Obfuscated addresses written as *name [at] example [dot] com* are not
      detected, because rewriting every "at" and "dot" in ordinary prose
      would produce false matches. Addresses hidden with HTML entities, such
      as `press&#64;example.org` or `&commat;`, are decoded and found, and
      `mailto:` links in page source are picked up like any other address.
  - q: "How do I extract emails from a web page?"
    a: >-
      To get emails from a web page, open its source (Ctrl+U on Windows,
      Cmd+Option+U on a Mac), select all, copy, and paste it here, or
      save the page as HTML and drop the file in. Addresses inserted by
      JavaScript after the page loads are not in the source; for those, copy
      the visible text of the page instead.
  - q: "Are addresses that differ only in capitals treated as duplicates?"
    a: >-
      Addresses that differ only in capitals count as one duplicate, so
      *Tom.OBrien@Example.org* and *tom.obrien@example.org* collapse to the
      first spelling found. Mail servers treat the domain case-insensitively
      and in practice the part before the @ as well. Tick **Convert to
      lowercase** for a uniformly lowercase list.
  - q: "Can I email everyone on the list I extract?"
    a: >-
      Having an address is not the same as having permission to email it.
      Australia's Spam Act 2003 requires consent for commercial email and
      specifically prohibits using harvested address lists to send it, and
      the GDPR and the US CAN-SPAM Act set their own rules. Use the tool for
      lists you are entitled to use, such as your own contacts or event
      sign-ups; this is general information, not legal advice.
---

## How to use

1. Paste text into the box, or drop a file onto the area under it. An exported mailbox thread, a CSV of sign-ups, saved page source and vCard contact files all work.
2. Choose the **Order** (as found, A to Z, or grouped by domain) and the **Output format**: one per line, commas, or semicolons for Outlook's To field.
3. To keep only some organisations, type their domains in **Filter by domain**; switch the second menu to **Left out** to drop them instead, for example to remove your own colleagues.
4. Tick **Also extract URLs** to collect web links in a second list, and **Convert to lowercase** for a tidy list.
5. **Copy** the addresses, or download them as a `.txt` file or a two-column `.csv` (email and domain) that opens in a spreadsheet.

## How it works

The extractor scans your text with one regular expression that recognises the common shape of an email address, then filters the candidates with a few rules. HTML entities are decoded first, so `&#64;` and `&commat;` become @. Each candidate is checked against the length limits of RFC 5321, leading quote marks or dots are trimmed, and matches whose final label is a file type (`png`, `jpg`, `css`, `pdf`) are discarded. The pattern covers the addresses people really use, a practical subset of the full [RFC 5322 syntax](https://www.rfc-editor.org/rfc/rfc5322), which also permits quoted local parts and characters like `!` and `{` that almost never appear in real mailboxes. Letters from any alphabet are accepted, so internationalised addresses such as *josé@correo.example* are found too.

Take the sample. It is a short email header and reply containing eight addresses: *priya.raman@harbourview.example* twice, *Tom.OBrien@Kestrel-Labs.example* written once in capitals and once in lowercase, one hidden in a `mailto:` link as `press&#64;harbourview.example`, plus three more. It also mentions `logo@2x.png` and `logo@3x.png`. The stats report 8 addresses found and 6 in the list: the two repeats collapse, the image names never match, and the entity-encoded address is decoded. **Addresses per domain** then shows 3 at *harbourview.example* and one at each of three other domains. Typing `harbourview.example` into the domain filter narrows the list to those 3.

| Text in the source | Result |
|---|---|
| `Priya Raman <priya.raman@harbourview.example>` | priya.raman@harbourview.example |
| `press&#64;harbourview.example` | press@harbourview.example |
| `marta_silva@mail.co.example.` (end of sentence) | marta_silva@mail.co.example |
| `logo@2x.png` | Skipped, a file name |
| `j.wu [at] unimail [dot] example` | Not detected |

A dropped file is opened locally through the File API and scanned in memory. Anything over about 300,000 characters goes to a background worker, so typing and scrolling stay smooth during a big scan.

## Use cases & limitations

Event organisers pull RSVP addresses out of a long reply chain, administrators collect every contact mentioned in an exported support ticket, and researchers list the addresses in a page of staff profiles. To merge the result with an existing list, paste both into [Remove Duplicate Lines](/tools/remove-duplicate-lines/) to drop the overlap; to share a document with the addresses hidden instead, use the [text redactor](/tools/text-redactor/).

The pattern can only find what is written as an address. Obfuscated forms are missed, an address split across two lines by a hard wrap comes out truncated, and a string that merely looks like an address (a code sample, a Git remote such as `git@github.com`) is listed like any other. Check the list before importing it anywhere.
