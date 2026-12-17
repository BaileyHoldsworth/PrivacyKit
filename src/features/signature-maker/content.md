---
name: Signature Maker
title: 'Signature Maker: Draw or Type a Signature Online | PrivacyKit'
description: 'Signature maker: draw your signature online with a mouse, stylus or finger, or type it in a script font, then save a transparent PNG or SVG. Made in your browser.'
category: images
keywords:
  - signature maker
  - draw signature online
  - signature generator
  - online signature
  - create my signature
  - electronic signature maker
  - transparent signature png
  - signature svg
  - handwritten signature generator
  - type signature online
icon: writing
related:
  - sign-pdf
  - jpg-to-pdf
  - merge-pdf
  - image-resizer
  - image-cropper
  - image-converter
  - transparent-background-maker
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: 'How do I create my signature online?'
    a: >-
      You can create a signature online by drawing it in the box at the top
      of this page with a mouse, trackpad, stylus or finger, or by switching
      to **Type your name** and picking one of six handwriting styles. Press
      **Download PNG** for a transparent image that drops into Word, Google
      Docs, a PDF editor or an email footer. Nothing needs installing, and
      the signature is never uploaded.
  - q: 'Is a drawn electronic signature legally binding?'
    a: >-
      A drawn electronic signature is legally recognised for most everyday
      contracts in Australia (Electronic Transactions Act 1999), the United
      States (the ESIGN Act of 2000), the UK and the EU (the eIDAS
      Regulation). What makes a signature binding is evidence that you meant
      to sign and that the other party accepts electronic signing, not the
      picture itself. Wills, some property transfers and documents that need
      a witness are common exceptions, so check the rules for your document;
      this is general information rather than legal advice.
  - q: 'How do I make a signature with a transparent background?'
    a: >-
      A transparent background is what this signature maker saves by
      default. The PNG holds only the ink: every pixel outside the strokes
      has an alpha value of 0, so the signature sits cleanly on a white form,
      a coloured letterhead or a scanned page. The SVG is transparent too,
      since it contains nothing but the stroke paths. Leave **Trim empty
      space** ticked and the file is cropped to the signature plus a narrow
      margin.
  - q: 'What is the difference between an electronic signature and a digital signature?'
    a: >-
      An electronic signature is any electronic mark that shows you intend
      to sign, such as a drawn image, a typed name or a ticked box. A digital
      signature is a cryptographic seal made with a private key and a
      certificate, which proves who signed and that the file has not changed
      since. This tool makes the first kind. For contracts that demand a
      certificate-based digital signature, use the signing feature of a
      platform that issues one.
  - q: 'Should I save my signature as PNG or SVG?'
    a: >-
      PNG is the safer choice for documents: Word, Google Docs, Apple Pages,
      PDF editors and email signature settings all accept it, and the High
      (2×) setting stays sharp when printed at normal signature size. SVG
      suits design tools such as Figma, Illustrator or Inkscape, because a
      drawn signature is saved as vector paths you can scale and recolour
      without blurring. A typed signature's SVG holds a 4× picture of the
      name instead, since the handwriting font stays on your device.
  - q: 'Why does my typed signature look different on another computer?'
    a: >-
      A typed signature uses handwriting fonts already installed on your own
      device, and each operating system ships different ones: Snell
      Roundhand and Savoye on a Mac, Segoe Script and Segoe Print on
      Windows. A style whose fonts are missing falls back to the browser's
      cursive face, and the label under each sample says which font is in
      use. Once downloaded, the PNG is fixed pixels and looks identical
      everywhere.
  - q: 'Is it safe to make my signature on a website?'
    a: >-
      A signature made on this page stays on your device: the strokes are
      points in the tab's memory, drawn on a canvas and encoded by your own
      browser, with no upload and no saved copy, so closing the tab erases
      them. The file you download deserves care, though. A signature image
      can be pasted by anyone who has it, so keep it out of shared folders
      and public web pages.
---

This signature maker turns a few strokes of a mouse, stylus or finger, or just your typed name, into a clean signature image with a transparent background, ready for a PDF, a Word document or an email footer.

## How to use

1. Sign in the white box. A trackpad, phone screen or stylus gives a smoother result than a mouse; **Undo stroke** takes back the last line and **Clear** starts over.
2. Prefer not to draw? Press **Type your name**, enter it, and pick from the six handwriting samples.
3. Choose black, blue or a custom pen colour. For drawings, set **Pen width** and decide whether the line should thicken and thin with pressure or speed.
4. Keep **Trim empty space** ticked to crop the file tightly, and pick a PNG resolution: High (2×) suits most documents, Print (4×) suits large printouts.
5. Press **Download PNG**, **Download SVG** or **Copy image**, then place the file wherever it needs to go.

## How it works

A drawn signature is recorded as a list of pointer samples in a fixed 1000 × 500 unit frame, smoothed into quadratic curves, and each sample gets its own line width from pen pressure or, for a mouse or finger, from how fast you were moving. Each sampled point becomes the control point of a curve running between the midpoints on either side of it. Samples at (100, 300), (140, 260) and (190, 280) give a curve from (120, 280) through (140, 260) to (165, 270), so the sharp corner a mouse leaves at (140, 260) becomes a rounded turn.

Line width starts from **Pen width** × 2 units. A stylus multiplies that by 0.3 + 1.4 × pressure. A mouse or finger uses 1.6 ÷ (1 + speed), with speed in screen pixels per millisecond, kept between 0.45 and 1.45, so slow, careful letters come out heavier and quick flourishes taper. Each new width is 70% of the previous one plus 30% of the target, so the line swells gradually rather than in steps. At the default pen width of 3 (6 units):

| Input | Reading | Factor | Width |
|---|---|---|---|
| Mouse or finger, slow | 0.1 px/ms | 1.45 | 8.7 units |
| Mouse or finger, steady | 0.6 px/ms | 1.00 | 6.0 units |
| Mouse or finger, fast | 2.2 px/ms | 0.50 | 3.0 units |
| Stylus, light | pressure 0.2 | 0.58 | 3.5 units |
| Stylus, firm | pressure 0.9 | 1.56 | 9.4 units |

Trimming takes the outermost samples, adds half the line width and a 12-unit margin, and scales by the resolution. A signature whose ink spans x 182 to 736 and y 141 to 352 becomes a 578 × 235 unit box, saved at High (2×) as a 1156 × 470 pixel PNG. The SVG writes the same curves as `<path>` elements, grouping runs of equal width.

## Use cases & limitations

People reach for this to sign a lease or invoice with [Sign PDF](/tools/sign-pdf/), add a sign-off to an email footer, put a signature on a letter template in Word or Google Docs, or hand a designer a vector file for a card.

A picture of a signature proves nothing about who made it, which is why high-stakes agreements use certificate-based digital signatures or a signing platform with an audit trail. Mouse signatures tend to look shaky; a finger on a phone or a stylus on a tablet gives the most natural line. Typed styles depend on the fonts your device has, and some browsers report no pen pressure at all, in which case speed sets the width instead.

## Privacy note

The strokes live only in this tab's memory and are drawn and encoded locally. Nothing is uploaded or stored, so reloading the page clears the pad.
