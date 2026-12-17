---
name: Fill PDF Form
title: 'Fill PDF Form Online: Type Into Fillable Fields | PrivacyKit'
description: Fill a PDF form in your browser. Text boxes, tick boxes, options and drop-downs become normal inputs; preview the page, flatten if needed and download.
category: pdf
keywords:
  - fill pdf form
  - fill out pdf online
  - fillable pdf
  - pdf form filler
  - fill in pdf form
  - complete pdf form online
  - flatten pdf form
  - fill pdf without acrobat
  - type into pdf form
  - acroform filler
icon: forms
related:
  - sign-pdf
  - unlock-pdf
  - merge-pdf
  - organize-pdf
  - pdf-metadata-remover
  - pdf-to-text
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I fill out a PDF form without Adobe Acrobat?"
    a: >-
      Filling out a PDF form without Acrobat takes any modern browser: open
      the file on this page, type into the inputs listed under Form fields,
      and press Fill and download. pdf-lib writes each answer into the field
      and draws its appearance, so the result shows the same answers in
      Acrobat, Preview, Chrome, Edge and phone readers. Forms built in XFA
      are the exception; only Acrobat and Adobe Reader can fill those.
  - q: "Why can't I type into my PDF form?"
    a: >-
      A PDF form that won't take typing usually has no interactive fields at
      all: the boxes and lines are printed on the page, often because the form
      was scanned or exported from Word as a flat document. The Fillable
      fields count reads 0 for those. Sign PDF can still place typed text,
      such as a name or a date, anywhere on a page. A form that shows "Please
      wait" is an XFA form, which non-Adobe readers can't fill.
  - q: "What does flattening a PDF form do?"
    a: >-
      Flattening a PDF form turns each filled field into ordinary page
      content. pdf-lib draws every field's appearance stream into its page and
      then deletes the widget annotations and the AcroForm entries, so the
      answers can no longer be edited, and readers that ignore form fields
      (some printers and older phone apps) still show them. Leave it off when
      someone else needs to complete or correct the form after you.
  - q: "Can I fill a PDF form in Chinese, Greek or Polish?"
    a: >-
      Answers in Chinese, Greek, Cyrillic or Polish can't be filled here,
      because pdf-lib draws filled values in Helvetica, one of the 14 standard
      PDF fonts, using the WinAnsi encoding. That covers Western European
      letters such as é, ñ, ü and ß but not ł, Ω or 中. A field holding an
      unsupported character shows an inline message naming it, and nothing is
      saved until it is removed.
  - q: "Will calculated totals and date pickers in the form still work?"
    a: >-
      Calculated totals, date pickers and format checks don't run here,
      because they are JavaScript actions stored in the form and this tool
      never executes a PDF's scripts. Values you type are saved as typed, so
      fill a total field yourself rather than expecting it to add up. If the
      form stays unflattened, Acrobat runs its calculations again the next
      time someone edits a field.
  - q: "Is the information I type into the form uploaded?"
    a: >-
      The information typed into the form stays in this tab. The PDF is read
      from disk with the File API, pdf-lib fills it in the page's own
      JavaScript, pdf.js draws the preview in a Web Worker, and the finished
      file goes to your downloads through a local `blob:` URL. No answer, file
      name or page image is sent to a server, which matters for tax, medical
      and rental forms full of personal details.
---

This page lets you fill PDF form fields without Acrobat: open the file, and every interactive field appears as an ordinary web input with the page drawn beside it. Answers are written into the real form fields, so the downloaded PDF stays fillable unless you choose to flatten it.

## How to use

1. Drop a PDF form onto the box above. The **Fillable fields** count says how many fields were found; a note explains what to do when the answer is 0.
2. Work down **Form fields**, grouped by page in reading order. Each label comes from the field's tooltip where the author set one, with the internal field name under it in small type. Focusing a field turns the preview to its page and outlines where it sits.
3. Press **Show my answers in the preview** (small files update by themselves) to check the page. **Reset to original** puts back the values saved in the file.
4. Tick **Flatten the form after filling** if the answers should become permanent, then press **Fill and download**. The copy is named like `rental-application-filled.pdf`.

## How it works

Filling runs through pdf-lib, which reads the document's AcroForm dictionary, lists every field with its type and flags, and writes your answers back as each field's `/V` value with a freshly drawn appearance stream. The field types come from the [PDF specification, ISO 32000](https://www.iso.org/standard/75839.html):

| PDF field | Flag | Shown here as |
|---|---|---|
| `/Tx` text | none | Single-line text box (with `/MaxLen` as a limit) |
| `/Tx` text | Multiline, bit 13 | Text area |
| `/Btn` button | none | Tick box |
| `/Btn` button | Radio, bit 16 | Option buttons, plus "No answer" |
| `/Ch` choice | Combo, bit 18 | Drop-down; with Edit (bit 19) a text box with suggestions |
| `/Ch` choice | no Combo | List box; MultiSelect (bit 22) allows several |
| `/Sig` signature | | Left alone (see below) |

Only fields you change are rewritten. Untouched answers keep the appearance their author drew, which matters for forms with custom fonts.

A worked example: a council permit form has a text field `permit.applicantName` with the tooltip "Applicant name" and a radio group `vehicleType` whose three widgets export `/Car`, `/Ute` and `/Trailer`. Typing Rangi Parata sets the text field's `/V` to `(Rangi Parata)` and replaces its `/AP /N` stream with one that draws the name in Helvetica inside the widget rectangle. Choosing Ute sets the group's `/V` to `/Ute` and each widget's `/AS` state: `/Ute` on the middle widget, `/Off` on the other two. With Flatten ticked, each appearance becomes a form XObject painted onto page 1 and the widgets and fields are removed, so the name stays visible but nobody can change it.

## Use cases & limitations

Typical forms are tax declarations, rental and job applications, school consent slips, insurance claims and government paperwork distributed as fillable PDFs. If the form arrives password-protected, make an unprotected copy with [Unlock PDF](/tools/unlock-pdf/) first. When the form needs a handwritten-style signature as well, fill it here and then stamp it with [Sign PDF](/tools/sign-pdf/).

Honest limits:

- Filled values are drawn in Helvetica, so only Western European characters can be typed.
- The form's JavaScript (totals, date formats, validation) never runs.
- XFA forms can't be filled. Hybrid forms are filled through their AcroForm fields and the XFA copy is dropped.
- Saving rewrites the file, so any digital signature already applied stops validating.
- Rich-text fields lose their styling and keep the plain text.

## Privacy note

Forms collect exactly the details worth protecting: tax file numbers, dates of birth, addresses and medical history. Every answer typed here lives only in this tab's memory and is gone once you clear the tool or leave.
