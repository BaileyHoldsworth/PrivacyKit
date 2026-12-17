---
name: Color Palette Generator
title: 'Color Palette Generator: Harmonies from One Color | PrivacyKit'
description: Color palette generator that builds complementary, analogous, triadic and monochromatic schemes from one colour, checks text contrast and exports CSS, JSON or PNG.
category: math
keywords:
  - color palette generator
  - colour palette generator
  - complementary colors
  - analogous colors
  - triadic color scheme
  - monochromatic palette
  - color scheme generator
  - color harmony
  - palette from hex
  - random color palette
icon: color-swatch
related:
  - color-converter
  - contrast-checker
  - image-color-picker
  - tint-shade-generator
  - color-blindness-simulator
  - css-gradient-generator
  - box-shadow-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What is a complementary colour?"
    a: >-
      A complementary colour sits directly opposite another on the colour
      wheel, 180° of hue away, so blue pairs with orange and green with
      magenta. Complementary pairs give the strongest contrast of hue, which
      is why they suit a call-to-action button against a page in the
      opposite hue. For the base `#3A7CA5`, the OKLCH wheel gives `#9D673A`
      and the HSL wheel gives `#A5633A`, both a warm copper.
  - q: "What is the difference between analogous, triadic and tetradic colours?"
    a: >-
      Analogous colours are neighbours on the wheel (here 30° apart),
      triadic colours are three hues spaced evenly at 120°, and tetradic
      colours are two complementary pairs, four hues in a rectangle 60° and
      180° from the base. Analogous schemes feel calm and unified, triadic
      ones lively, and tetradic ones work best when one hue leads and the
      others appear in small doses.
  - q: "How many colours should a website palette have?"
    a: >-
      A website palette usually needs three to five colours: a dominant
      neutral for backgrounds, a main brand colour and one or two accents,
      plus tints and shades of each. The 60-30-10 rule of thumb gives 60% of
      the surface to the dominant colour, 30% to the secondary and 10% to
      the accent. This generator makes five so there is room to drop one.
  - q: "Why do the OKLCH and HSL wheels give different palettes?"
    a: >-
      OKLCH and HSL disagree because HSL lightness is a formula on the RGB
      numbers, while OKLCH lightness follows how bright a colour looks. Turn
      the HSL hue of `#3355FF` by 180° and you get `#FFDD33`, a yellow that
      looks far lighter and scores only 1.34:1 against white. The OKLCH
      complement, `#8B6B00`, keeps the blue's perceived lightness and scores
      5.00:1.
  - q: "What contrast ratio does text need on a coloured background?"
    a: >-
      Body text needs a contrast ratio of at least 4.5:1 with its background
      to pass WCAG level AA, and large text (24px, or 18.66px bold) needs
      3:1. Each swatch shows the ratio for white and for black text. Some
      mid-tones pass with both: `#3A7CA5` scores 4.56:1 with white and
      4.61:1 with black.
  - q: "How do I use the palette in CSS?"
    a: >-
      The palette goes into CSS as custom properties on `:root`, which the
      CSS export writes for you as `--palette-1` to `--palette-5`. Use them
      anywhere a colour is allowed, for example `background:
      var(--palette-2);`, and rename them to roles such as `--brand` or
      `--accent` once the palette settles. The JSON export carries HEX, RGB,
      HSL, OKLCH and both contrast ratios for design tokens or scripts.
---

## How to use

1. Type a **Base colour** (hex, `rgb()`, `hsl()`, `oklch()` or a name like `teal`) or choose one with the picker. The palette updates as you type.
2. Pick a **Harmony**: complementary, analogous, triadic, split-complementary, tetradic, square or monochromatic. The swatch tagged **Base** holds your colour.
3. Choose the **Colour wheel**. OKLCH keeps every hue at the same perceived lightness; HSL reproduces the classic wheel found in most design apps.
4. Press **Lock** on any swatch you like, then **Randomise unlocked**. Unlocked swatches reroll around a new random base, or around your base when its swatch is locked.
5. Click a HEX, RGB or HSL value to copy it. Export the set as CSS custom properties or JSON, or press **Download PNG strip** for an image to drop into a mood board.

## How it works

A colour palette generator turns the base colour's hue around a colour wheel by fixed angles, then converts each new hue back into an sRGB colour. Which wheel you turn matters. In OKLCH, the polar form of the OKLab space Björn Ottosson published in 2020, a colour is described by lightness L (how bright it looks), chroma C (how colourful) and hue H, an angle from 0° to 360°. Rotating H while holding L and C changes the hue and nothing else the eye notices.

The default base, `#3A7CA5`, converts to L 56.1%, C 0.092 and H 238.7°. Its complement is H 238.7 + 180 = 418.7°, which wraps to 58.7°. Converting L 56.1%, C 0.092, H 58.7° back to sRGB gives `#9D673A`: same lightness and colourfulness, opposite hue. When a rotated colour lands outside what an sRGB screen can show, the tool lowers its chroma step by step until it fits, keeping lightness and hue.

HSL rotates a hue that is calculated from the red, green and blue numbers, and its lightness is simply the average of the largest and smallest channel. For muted colours the two wheels agree closely, but saturated colours show the gap:

| Base `#3355FF`, turned 180° | Result | Looks | Contrast with white |
|---|---|---|---|
| HSL wheel | `#FFDD33` | Bright yellow, far lighter than the base | 1.34:1 |
| OKLCH wheel | `#8B6B00` | Dark gold at the base's lightness | 5.00:1 |

The other harmonies add lighter or darker versions of their main hues (an OKLCH lightness change of 0.16 to 0.20) to fill five slots. Monochromatic keeps one hue and spaces lightness at 30%, 45%, 60%, 75% and 90%, with your colour replacing the nearest step.

Each swatch also shows its contrast with white and black text, using the [WCAG 2.2 contrast formula](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio): linearise each channel, weight them 0.2126, 0.7152 and 0.0722 to get relative luminance, then divide (lighter + 0.05) by (darker + 0.05). For `#3A7CA5` the luminance is 0.1803, so white text scores 1.05 ÷ 0.2303 = 4.56:1.

## Use cases & limitations

A palette generator helps when a brand has one fixed colour and a site needs accents, chart series or illustration colours that sit well beside it, or when a prototype needs a coherent theme in minutes. Paste a colour sampled with the [image colour picker](/tools/image-color-picker/) to build a palette around a photo, and test any text pairing in the [contrast checker](/tools/contrast-checker/).

Colour harmony rules are a starting point, not a guarantee of good taste: two palettes that follow the triadic rule can look completely different depending on lightness and saturation. Context matters more than the wheel, since the same five colours read differently at 10% coverage than at 60%. Everything is computed in sRGB, so palettes for print need converting to CMYK, and very saturated OKLCH results are pulled back inside the sRGB gamut.
