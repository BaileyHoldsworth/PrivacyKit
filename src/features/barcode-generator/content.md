---
name: Barcode Generator
title: 'Barcode Generator: EAN, UPC, Code 128, Data Matrix | PrivacyKit'
description: Make EAN-13, UPC, ITF-14, Code 128, Code 39, Codabar, Data Matrix, PDF417 and Aztec barcodes with check digits worked out for you. PNG or SVG, made locally.
category: images
keywords:
  - barcode generator
  - ean 13 barcode
  - upc barcode generator
  - code 128 generator
  - data matrix generator
  - pdf417 generator
  - check digit calculator
  - free barcode maker
icon: barcode
related:
  - qr-code-generator
  - qr-code-reader
  - image-converter
  - image-resizer
  - color-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: Can I put a barcode from here on a product I sell in shops?
    a: >-
      The bars will scan, but the number has to be yours. Retail EAN-13 and
      UPC-A numbers start with a company prefix licensed from GS1 (GS1
      Australia here, or the GS1 office in your country), and retailers check
      new products against that register. Making up 12 digits gives a
      barcode that scans perfectly and identifies nothing, or someone else's
      product. Once you have a licensed number, this tool will draw it and
      add the check digit.
  - q: How do I work out a check digit by hand?
    a: >-
      Take the digits without the check digit and, starting from the right,
      multiply them by 3, 1, 3, 1 and so on. For `931234500001` that gives a
      weighted sum of 48. The check digit is whatever brings the sum up to
      the next multiple of 10: 50 − 48 = 2, so the full EAN-13 is
      9312345000012. A sum that is already a multiple of 10 gets 0. The same
      rule covers EAN-8, UPC-A and ITF-14.
  - q: What size should I print an EAN-13 barcode?
    a: >-
      GS1's nominal size, called 100% magnification, uses 0.33 mm modules,
      which makes the symbol 37.29 mm wide including its blank margins and
      25.93 mm tall including the digits. Retail scanners are designed for
      80% to 200% of that. Shrinking it below 80%, or trimming the bar height
      to fit a small label, is the most common reason a printed code fails at
      the checkout.
  - q: Should I download PNG or SVG?
    a: >-
      SVG for anything printed or resized. It describes each bar as a shape,
      so a layout or label program can scale it to any size and every bar
      stays crisp and correctly proportioned. PNG is a fixed grid of pixels:
      good for a web page or a label printer that takes images, as long as it
      is placed at its exact pixel size. Stretching a PNG by an odd factor
      makes some bars a pixel wider than others, which scanners read as
      different bar widths.
  - q: Why won't my printed barcode scan?
    a: >-
      Check four things in this order. Margins: the blank space either side
      (the quiet zone) must stay clear, so don't let text or a box edge run up
      to the bars. Colour: scanners read with red light, so red, orange or
      yellow bars disappear; the tool warns about this. Size: below about 80%
      of nominal, bars blur together on cheap printers. Data: retail
      scanners also verify the check digit, so a code typed with a wrong last
      digit is rejected even if it prints sharply.
  - q: Does the barcode data leave my computer?
    a: >-
      No. Encoding is done by bwip-js, a JavaScript port of the Barcode
      Writer in Pure PostScript library, which this page loads from its own
      server the first time it draws. After that the drawing, the check digit
      maths, the PNG and the SVG are all produced in your browser, and the
      tool works with the network switched off.
---

## How to use

1. Pick a **Barcode type**. The retail group takes digits only; Code 128, Code 39 and Codabar are general-purpose linear codes; Data Matrix, PDF417 and Aztec are 2D. Each type loads a sample value so you can see it drawn.
2. Type or paste into **Data to encode**. The barcode redraws as you type. Problems are explained under the box: a letter in an EAN, a lowercase letter in Code 39, a wrong check digit.
3. For EAN, UPC and ITF codes, read the **Check digit** panel. It shows every multiplication, the total and the digit that results, or confirms the one you typed.
4. Set **Scale** (pixels per module) and, for linear codes, **Bar height** in millimetres. Leave **Quiet zone** on unless you will add the blank margin yourself in a layout program.
5. Change the colours if you need to. A note appears when the pair will be hard to scan.
6. Press **Download PNG** or **Download SVG**, or **Copy image** to paste it straight into a document.

## How it works

Every linear barcode is a row of modules: the narrowest bar or space is one module, and wider elements are whole multiples of it. An EAN-13 is exactly 95 modules wide. It has guard bars at the left, middle and right edges, and twelve digits of seven modules each, with the first digit hidden in the pattern used for the left six. That fixed geometry is why the tool's **Scale** works in pixels per module: at scale 4, every bar and gap is a whole number of pixels, and no edge is smeared across a fractional pixel.

The last digit of an EAN-13 is a check digit, there to catch misreads and typing mistakes. Here is the sum for `400638133393`, the sample the tool opens with:

| Digit | 4 | 0 | 0 | 6 | 3 | 8 | 1 | 3 | 3 | 3 | 9 | 3 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Weight | 1 | 3 | 1 | 3 | 1 | 3 | 1 | 3 | 1 | 3 | 1 | 3 |
| Product | 4 | 0 | 0 | 18 | 3 | 24 | 1 | 9 | 3 | 9 | 9 | 9 |

The products add up to 89. The remainder of 89 divided by 10 is 9, and 10 − 9 = 1, so the check digit is 1 and the full number is 4006381333931. A scanner repeats the sum over all 13 digits (the check digit weighted 1) and only accepts the read when the total is a multiple of 10. Swap two neighbouring digits, or misread one, and the total almost always lands somewhere else. EAN-8, UPC-A and ITF-14 use the same rule, always weighting the digit next to the check digit by 3. UPC-E is a compressed UPC-A, so the tool first expands it: UPC-E `0 123456` stands for UPC-A `01234500006`, whose check digit is 5.

Drawing is done by bwip-js, which translates Terry Burton's Barcode Writer in Pure PostScript into JavaScript. Only the eleven encoders this page offers are bundled. The same encoder draws twice: onto a canvas for the preview and PNG, and into SVG paths for the vector download. The 2D codes are not a row of bars at all. Data Matrix and Aztec are grids of square modules, and PDF417 is a stack of short linear rows. Instead of a check digit they carry Reed-Solomon error correction, extra codewords from which a damaged symbol can be rebuilt.

## Use cases & limitations

Which type fits the job:

| Type | Holds | Typical use |
|---|---|---|
| EAN-13, UPC-A | 13 or 12 digits | Retail products at the checkout |
| EAN-8, UPC-E | 8 digits | Small packs with no room for a full code |
| ITF-14 | 14 digits | Cartons and outer cases in a warehouse |
| Code 128 | ASCII text | Shipping labels, asset tags, order numbers |
| Code 39 | Capitals, digits, 7 symbols | Older industrial, defence and library systems |
| Codabar | Digits, 6 symbols | Libraries, blood banks, courier slips |
| Data Matrix | Up to 1,556 bytes | Tiny marks on parts, medicine packs |
| PDF417 | Up to 1,110 bytes | Boarding passes, driver licences, freight |
| Aztec | Up to 1,914 bytes | Tickets read from phone screens |

For a URL, Wi-Fi details or a contact card, a QR code is the better choice because every phone camera reads one; the [QR code generator](/tools/qr-code-generator/) makes those, and the [QR code reader](/tools/qr-code-reader/) checks what one contains.

Print-size tips: give EAN and UPC codes their full height, because cutting the bars short (a common trick for fitting a small label) makes them harder to read at an angle. Keep at least 10 modules of blank margin each side of Code 128 and Code 39. For print, the SVG is the safer download. If you must use the PNG, choose the scale from your printer's resolution: at 300 dpi one pixel is 0.085 mm, so scale 4 gives 0.34 mm modules, almost exactly EAN-13's nominal 0.33 mm.

Limits: GS1-128 application identifiers, EAN add-on digits and composite codes are not offered. Text outside ASCII in the 2D codes is stored as UTF-8 behind an ECI 26 marker, the standard flag for that encoding; current phone and imaging readers honour it, but some older hardware scanners print the marker or show stray symbols instead. Very large 2D payloads can take a noticeable fraction of a second to draw.

## Privacy note

The values you encode, whether stock numbers, ticket IDs or anything else, never leave your device. The encoder runs as ordinary JavaScript in this tab, the PNG comes from the canvas and the SVG is built as a text string in memory; downloads are handed to the browser through local `blob:` URLs.
