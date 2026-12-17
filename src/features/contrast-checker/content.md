---
name: Contrast Checker
title: Color Contrast Checker for WCAG AA and AAA | PrivacyKit
description: Test text and background colours against WCAG 2 AA and AAA contrast ratios, preview the pair live, and get the nearest passing shade. APCA shown as a draft.
category: math
keywords:
  - contrast checker
  - color contrast checker
  - colour contrast
  - wcag contrast ratio
  - accessibility contrast
  - aa contrast
  - aaa contrast
  - apca
  - text contrast
icon: contrast
related:
  - color-converter
  - qr-code-generator
  - favicon-generator
  - image-converter
  - color-blindness-simulator
  - tint-shade-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: What contrast ratio do WCAG AA and AAA require?
    a: >-
      Level AA asks for at least 4.5:1 between normal text and its background,
      and 3:1 for large text. Level AAA raises those to 7:1 and 4.5:1. A
      separate AA rule (success criterion 1.4.11) asks for 3:1 between
      interface parts such as input borders, icons and focus indicators and
      the colours next to them. Logos, decorative text and disabled controls
      are exempt.
  - q: "Why does #777777 fail on white when it looks readable?"
    a: >-
      It measures 4.478:1, a hair under the 4.5:1 AA line, and WCAG gives no
      allowance for rounding up. The grey one step darker, `#767676`, scores
      4.54:1 and passes, which is why it turns up in so many design systems as
      the lightest body-text grey for white pages. Whether text "looks
      readable" depends on your screen and eyes; the ratio is the fixed bar
      auditors test against.
  - q: What counts as large text?
    a: >-
      WCAG defines it as at least 18 point regular or 14 point bold. On the
      web that converts to 24px regular or about 18.66px bold, since one CSS
      point is 1.333px. Text at 20px regular is still "normal" for contrast
      purposes and needs the full 4.5:1, even though it looks fairly big.
  - q: What is APCA and should I design to it?
    a: >-
      APCA (Accessible Perceptual Contrast Algorithm) is the contrast method
      proposed for the WCAG 3 working draft. It scores lightness contrast as
      Lc, roughly 0 to 106 for dark text on light and down to about −108 for
      the reverse, and unlike the WCAG 2 ratio it treats light-on-dark
      differently from dark-on-light. Its reference code describes Lc 60 as
      loosely comparable to 4.5:1. Since WCAG 3 isn't finished, no audit,
      law or procurement rule requires APCA yet; meet the WCAG 2 ratio and
      treat Lc as a second opinion, especially for dark themes.
  - q: How does the checker handle semi-transparent colours?
    a: >-
      It flattens them the way a browser paints them. A see-through background
      is blended onto white first, then see-through text is blended onto that
      result, channel by channel, as top × alpha + bottom × (1 − alpha). So
      `rgb(0 0 0 / 60%)` on white is measured as `#666666`, which gives
      5.74:1. A note under the preview shows the flattened colours whenever
      transparency is involved.
  - q: Can I check text that sits on a photo or gradient?
    a: >-
      Not in one go, because there is no single background colour. Sample the
      lightest and the darkest spot behind the letters (most image editors and
      browser devtools have an eyedropper) and test the text against both. If
      either fails, add a solid or semi-opaque panel behind the text and test
      against that instead.
  - q: Do my colours leave the browser?
    a: >-
      No. Parsing uses your browser's own CSS engine on a hidden element and a
      1×1 canvas, and every ratio, Lc value and suggestion is computed by
      script in the page. Nothing is sent anywhere, so the checker also works
      offline once loaded.
---

## How to use

1. Enter the **Text colour** and the **Background colour**. Hex with or without the `#`, `rgb()`, `hsl()`, `oklch()`, named colours such as `slategray`, and values with transparency all work, and the swatch button beside each field opens your system colour picker.
2. Read the ratio in the **Result** panel and the five Pass or Fail badges under it. Everything recalculates as you type.
3. Look at the **Preview**, which sets real text at 16px, 24px and 18.66px bold, plus an outlined control, in exactly your two colours.
4. When a badge you need reads Fail, choose a **Target** under *Suggest a passing colour*. You get the closest text colour and the closest background that clear it; press **Use** to try one or **Copy** to take its hex.
5. Press **Swap** to flip the pair (handy for testing a dark-mode version), and **Copy summary** to paste the verdict into a ticket or design review.

## How it works

WCAG 2 compares *relative luminance*: how much light a colour gives off, weighted the way the eye responds, so green counts for far more than blue. Each 8-bit channel is divided by 255 and then linearised to undo the sRGB gamma curve. Values up to 0.04045 are divided by 12.92; larger ones become ((v + 0.055) / 1.055)^2.4. Luminance is 0.2126 R + 0.7152 G + 0.0722 B on the linear values, and the ratio is (lighter + 0.05) / (darker + 0.05). Those 0.05 terms model screen glare, which is why black on white stops at 21:1 instead of running to infinity.

Take `#777777` on white. 119 / 255 = 0.4667, which linearises to 0.1845, and since all three channels match, so does the luminance. White's luminance is 1, so the ratio is 1.05 / 0.2345 = **4.478**, displayed as 4.48:1. It misses the 4.5:1 bar for normal text and fails. The neighbouring `#767676` (118 / 255) linearises to 0.1812 and reaches 4.54:1, a pass. One unit per channel is the whole difference.

The display rounds to two decimals with one exception. A ratio just below a threshold is cut down rather than rounded up, so 4.497 reads 4.49 and you never see a pass-looking 4.50 beside a Fail badge.

Transparent colours are flattened before measuring: a see-through background goes onto white, then see-through text goes onto that, each channel computed as top × alpha + bottom × (1 − alpha). The note under the preview names the flattened colours whenever this happens.

Suggestions work in OKLCH, a colour space designed so equal steps of its lightness, L, look like equal steps to the eye. The colour being changed is converted to OKLCH and its L is walked up and down in 0.1-point steps with hue and chroma held, until the ratio clears your target; whichever direction needs the smaller move wins. When a step would leave the sRGB gamut, chroma is trimmed until the colour fits, so the hue survives. Terracotta `#E07A5F` on a cream `#FDF6EC` scores 2.75:1. For 4.5:1 the nearest text colour is `#B6543B`, L 68.8% down to 56.4%, still plainly the same rusty orange, at 4.53:1.

The second figure, **APCA Lc**, comes from the Accessible Perceptual Contrast Algorithm (version 0.0.98G-4g), proposed for the WCAG 3 draft. It uses a plain 2.4 power curve, a soft clamp near black, and separate exponents for each polarity, so the order of the two colours matters: `#777777` text on white scores Lc 71.1, while white text on `#777777` scores −76.6. It sits beside the ratio for comparison only, because no published standard requires it.

## Use cases & limitations

Designers use a checker like this while choosing the text shades in a palette, developers when an audit or linter flags a failing pair, and anyone building a dark theme when muted grey on near-black needs a sanity check. The UI components badge covers the 3:1 rule for borders, icons and focus rings, which tends to get forgotten once the text passes. To turn a passing colour into another format, the [color converter](/tools/color-converter/) accepts anything this page does. Dark-on-light contrast matters for scanners too, so test the pair before styling a [QR code](/tools/qr-code-generator/).

There are real limits. The ratio measures luminance only, so it says nothing about thin weights or tiny sizes, which can be a struggle at 7:1. Text over a photo or gradient has no single background, so test its lightest and darkest points separately. Every colour is resolved through sRGB, which means a Display P3 value is clipped before it is measured. And the preview is drawn on your own screen, whose brightness and calibration change what you see without changing the numbers.
