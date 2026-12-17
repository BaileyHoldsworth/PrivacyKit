---
title: How QR Codes Work, and QR Code Scams
description: "Inside a QR code: finder and timing patterns, versions, error correction and masks, why dense codes fail to scan, and how to check a code before you open its link."
tools:
  - qr-code-generator
  - qr-code-reader
  - url-cleaner
relatedGuides:
  - url-tracking-parameters
  - wcag-contrast-ratio
updated: 2026-12-17
---

A QR code stores text as a square grid of dark and light modules: three large finder patterns let a camera locate and straighten the square, timing and alignment patterns map out the grid, and the remaining modules carry your data in 8-bit codewords, protected by Reed-Solomon error correction so a scanner can still read a symbol with roughly 7%, 15%, 25% or 30% of it damaged, depending on the level chosen. The code is nothing more than text, usually a web address, so the danger in a QR scam lies in where that address leads, and reading the decoded link before opening it is the main defence.

## Anatomy of a QR symbol

Denso Wave developed the QR code in 1994 to track car parts, and it is now specified in ISO/IEC 18004, whose current edition dates from 2024. Every symbol is built from the same parts:

- **Finder patterns.** The three big squares in the corners are 7 × 7 modules: a dark ring, a light ring and a dark 3 × 3 centre. A line through the middle at any angle crosses dark, light, dark, light, dark in the ratio 1:1:3:1:1, a signature a decoder can spot quickly. The empty fourth corner tells it which way up the code is, and a one-module light separator keeps each finder apart from the data.
- **Timing patterns.** A strip of alternating dark and light modules runs between the finders along row 6 and column 6, giving the decoder the exact module pitch.
- **Alignment patterns.** Smaller 5 × 5 targets appear from version 2 upward (one in version 2, six in version 7, 46 in version 40) and let the decoder correct for perspective and curved surfaces.
- **Format information.** Fifteen bits beside the finders, stored twice, record the error correction level (2 bits) and the mask (3 bits), followed by 10 bits of BCH error correction, all XORed with `101010000010010` so the field is never blank.
- **Version information.** From version 7, two 18-bit blocks near the corners record the version number.
- **Quiet zone.** A light margin four modules wide must surround the symbol; it is part of the code even though nothing is printed there.

## Versions, modes and error correction

Size is set by the version, from 1 to 40, and each version adds four modules per side: version *V* measures 17 + 4*V* modules, so version 1 is 21 × 21 and version 40 is 177 × 177.

How much fits depends on the encoding mode as well as the version. Numeric mode packs three digits into 10 bits. Alphanumeric mode covers 0 to 9, upper-case A to Z, space and `$%*+-./:`, at two characters per 11 bits. Byte mode spends 8 bits per byte and carries anything else, including lower-case letters and UTF-8 text. A fourth mode packs Kanji into 13 bits each.

The error correction level decides how much of the symbol is spent on recovery: L restores about 7% of codewords, M 15%, Q 25% and H 30%. Denso Wave notes that M is the level chosen most often. Byte capacities from the ISO tables:

| Version | Modules | L | M | Q | H |
| --- | --- | --- | --- | --- | --- |
| 1 | 21 × 21 | 17 | 14 | 11 | 7 |
| 2 | 25 × 25 | 32 | 26 | 20 | 14 |
| 10 | 57 × 57 | 271 | 213 | 151 | 119 |
| 25 | 117 × 117 | 1,273 | 997 | 715 | 535 |
| 40 | 177 × 177 | 2,953 | 2,331 | 1,663 | 1,273 |

The largest symbol of all, version 40 at level L, holds 7,089 digits in numeric mode or 4,296 characters in alphanumeric mode.

## Encoding one URL, step by step

Take `https://privacykit.dev`, 22 characters. The lower-case letters rule out alphanumeric mode, so the encoder uses byte mode: a 4-bit mode indicator, an 8-bit character count, then 22 × 8 = 176 bits of data, 188 bits in all, which rounds up to 24 codewords. Version 1 tops out at 19 data codewords even at level L, so it is too small. Version 2 at level M has 44 codewords in total, 28 for data and 16 for Reed-Solomon error correction, and 24 fit, giving a 25 × 25 symbol. The `qrcode` library that the [QR code generator](/tools/qr-code-generator/) bundles reaches the same answer.

Now write it as `HTTPS://PRIVACYKIT.DEV`. Every character is in the alphanumeric set, so the cost becomes 4 + 9 + 11 × 11 = 134 bits, or 17 codewords, which fits version 1 at level L in a 21 × 21 grid. Scheme and host names are case-insensitive under RFC 3986, so this is the same address; paths usually are case-sensitive, so the trick only suits bare domains.

Tracking parameters work the other way. A 104-character link carrying three `utm_` tags needs version 6 (41 × 41) at level M. Stripped back to its 44-character core with the [URL cleaner](/tools/url-cleaner/), it needs version 4 (33 × 33), a symbol with about 35% fewer modules that is easier to scan at any print size.

## Masking

Placed data can still form long blank runs or accidental finder-like shapes that confuse a scanner, so the encoder XORs the data area with each of eight mask patterns in turn. Mask 0, for example, flips every module where row plus column is even. Each candidate is scored with four penalty rules covering runs of one colour, 2 × 2 blocks, patterns resembling a finder and the overall balance of dark against light, and the lowest score wins. Its number goes into the format information so the decoder can undo it. For `https://privacykit.dev` at level M the library chose mask 6.

## Why dense codes fail to scan

Print size is usually fixed, so a higher version means smaller modules. On a sticker 25 mm wide, counting the quiet zone, a version 2 code gets 0.76 mm per module, version 10 gets 0.38 mm and version 40 just 0.14 mm, which leaves a phone camera very little to resolve unless it is held close and steady. The usual culprits, in rough order:

- **Too much data.** Long URLs and tracking tags push the version up. Shorten the link before generating.
- **No quiet zone.** Artwork or a border pressed against the code hides the finder patterns' edges.
- **Weak contrast.** Pale modules on a pale background give the camera little to threshold. The luminance arithmetic in the [contrast ratio guide](/guides/wcag-contrast-ratio/) is a quick way to compare candidate brand colours.
- **Oversized logos.** A logo covers modules and spends error correction before the code has met a scratch, glare or blur.
- **Surface problems.** Glossy laminate, curved bottles and screen moiré distort the grid.

## How quishing works

QR phishing, or quishing, works because a code hides its destination until someone scans it. In January 2022 the FBI warned that criminals were tampering with both physical and digital QR codes, and in December 2023 the US Federal Trade Commission described scam codes stuck over the real ones on parking meters and sent in texts and emails with an invented reason to scan. The destination is typically a payment page or a login form that copies a real brand. Codes in email have an extra advantage for attackers: they can move the victim from a work computer, where links are often filtered, to a personal phone that may have no such protection.

Here is how a doctored parking sticker might read, using the reserved `.example` names. The operator's genuine site is `parkright.example`. The sticker decodes to:

```
https://parkright.example.zone-4471.example/pay?m=88
```

The host is everything between `//` and the next `/`. Read it from the right: the domain actually registered here is `zone-4471.example`, and `parkright.example` is merely a prefix the attacker chose. A second trick uses `@`:

```
https://parkright.example@pay-zone.example/meter/88
```

Everything before the `@` is a user name, and the browser connects to `pay-zone.example`.

## Checking a code before you open it

- **Inspect the physical code.** A sticker over printed signage, a slightly raised edge or a code that does not match the surrounding design are all reasons to stop.
- **Read the decoded text first.** Most phone cameras show the domain in a banner before opening anything. For a code in an email or screenshot, drop the image into the [QR code reader](/tools/qr-code-reader/), which decodes it in your browser and shows the full text without visiting the link.
- **Apply the right-to-left rule** to the host, and treat any `@` before the host as a red flag.
- **Distrust link shorteners.** A shortened link hides its real destination, and neither the reader nor the URL cleaner follows redirects to reveal it.
- **Never pay or sign in through a code you did not expect.** Type the address you already know, or contact the company through a channel you trust, as the FBI and FTC both advise.

Codes you create carry the same responsibility. A static code from the generator contains your URL directly, while many "dynamic" QR services encode a short redirect on their own server, which can log every scan and stops working if the service lapses.

## Sources

- [ISO/IEC 18004:2024, QR code bar code symbology specification](https://www.iso.org/standard/83389.html)
- [Denso Wave: QR code versions and modules](https://www.qrcode.com/en/about/version.html)
- [Denso Wave: QR code error correction feature](https://www.qrcode.com/en/about/error_correction.html)
- [FBI IC3 public service announcement: Cybercriminals Tampering with QR Codes to Steal Victim Funds](https://www.ic3.gov/PSA/2022/PSA220118)
- [FTC consumer alert: Scammers hide harmful links in QR codes to steal your information](https://consumer.ftc.gov/consumer-alerts/2023/12/scammers-hide-harmful-links-qr-codes-steal-your-information)
- [RFC 3986: Uniform Resource Identifier (URI) Generic Syntax](https://www.rfc-editor.org/rfc/rfc3986)
