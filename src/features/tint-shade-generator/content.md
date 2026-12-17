---
name: Tint and Shade Generator
title: 'Tint and Shade Generator: Color Scale 50–950 | PrivacyKit'
description: Tint and shade generator that mixes a colour with white and black in sRGB or OKLCH, builds a Tailwind-style 50–950 color scale and exports CSS variables.
category: math
keywords:
  - tint and shade generator
  - color scale generator
  - tints and shades
  - color shades generator
  - tailwind color generator
  - tailwind palette generator
  - lighten color
  - darken color
  - color-mix
  - oklch scale
icon: brightness-half
related:
  - color-palette-generator
  - color-converter
  - contrast-checker
  - css-gradient-generator
  - color-blindness-simulator
  - px-to-rem-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What is the difference between a tint and a shade?"
    a: >-
      A tint is a colour mixed with white, which makes it lighter and paler,
      and a shade is a colour mixed with black, which makes it darker. A
      tone, the third member of the family, is a colour mixed with grey. A
      50% tint of the vermilion `#E4572E` is a soft coral (`#F2AB97` when
      mixed in sRGB), and a 50% shade is a deep rust brown.
  - q: "How do I lighten or darken a colour in CSS?"
    a: >-
      CSS lightens and darkens a colour with `color-mix()`, for example
      `color-mix(in oklch, #e4572e, white 30%)` for a 30% tint or `black
      30%` for a 30% shade. It works in Chrome and Edge 111, Safari 16.2 and
      Firefox 113 onwards. Sass users have `mix()`, which mixes in sRGB.
      For older browsers, copy the finished hex values from this tool
      instead.
  - q: "Should I mix colours in sRGB or OKLCH?"
    a: >-
      OKLCH is the better choice for a design system, because it keeps the
      hue fixed and spaces lightness evenly to the eye, while sRGB matches
      what Sass `mix()` and Bootstrap's `tint-color()` produce. The gap is
      clearest with blue: a 70% sRGB tint of `#2563EB` drifts 3.6° toward
      violet, and the OKLCH tint keeps the original hue to the degree. Pick
      sRGB when you must match colours a Sass build already made.
  - q: "How are Tailwind's 50 to 950 colour scales made?"
    a: >-
      Tailwind's default palettes are hand-tuned by its designers, and from
      version 4 they are written in OKLCH, with step 50 near white, 500 the
      mid-tone and 950 near black. This tool approximates that structure: it
      follows a lightness curve modelled on those palettes, bends it so your
      colour lands exactly on one step, and tapers chroma toward both ends.
      The result is a starting point to adjust by eye, not a copy of a
      Tailwind colour.
  - q: "Which step of a colour scale should I use for text?"
    a: >-
      Text on white usually needs step 700 or darker of a scale like this
      one, because body text must reach a 4.5:1 contrast ratio. For the
      default vermilion scale, step 700 (`#AD2F00`) scores 6.60:1, while
      the 500 base scores 3.68:1 and only passes for large text. Check the exact pair in the contrast checker before relying on
      it.
  - q: "Why do the darkest OKLCH shades look almost black?"
    a: >-
      OKLCH shades lower lightness in equal perceptual steps all the way to
      zero, so an 80% or 90% shade has only a fifth or a tenth of the
      original lightness and reads as near black. Mixing in sRGB keeps a
      little more visible colour in deep shades, because sRGB numbers
      already lean dark. For usable dark variants, stay between 10% and 60%,
      or use the 800 to 950 steps of the scale.
---

## How to use

1. Enter a **Colour** in any CSS format (hex, `rgb()`, `hsl()`, `oklch()` or a name such as `tomato`), or open the picker.
2. Choose **Mix in**: OKLCH keeps the hue steady and spaces lightness evenly, sRGB reproduces Sass `mix()`.
3. Drag **Steps** to set how many tints and shades you get. Nine gives 10% increments; nineteen gives 5%.
4. Click any swatch to copy its hex code. Your own colour has a dark outline in every row.
5. Under **Color scale, 50 to 950**, name the colour and, if you want it at a particular step, pick one under **Your colour sits at**. Auto places it at the step whose lightness matches it best.
6. Choose an **Export** format (CSS variables, a Tailwind v4 `@theme` block or a Tailwind v3 config) and press **Copy** or **Download**.

## How it works

A tint and shade generator mixes the colour with white or black in a fixed proportion, and the colour space used for the mixing decides how each step looks. In sRGB the mix is a straight average of the red, green and blue numbers. The 50% tint of `#E4572E`, which is rgb(228, 87, 46), moves each channel halfway to 255: (228 + 255) ÷ 2 = 241.5, (87 + 255) ÷ 2 = 171 and (46 + 255) ÷ 2 = 150.5, which round to `#F2AB97`.

In OKLCH the same colour is lightness 0.637, chroma 0.184 and hue 36.5°. White has lightness 1 and no chroma or hue, so a 50% tint moves lightness halfway to 1 (0.819), halves the chroma (0.092) and leaves the hue alone, giving `#F9AF9A`. That is the same calculation as the CSS `color-mix(in oklch, #e4572e, white 50%)`. Shades work the same way toward black, with lightness heading to 0.

| 70% tint of `#2563EB` | Result | Hue in OKLCH |
|---|---|---|
| Original colour | `#2563EB` | 262.9° |
| Mixed in sRGB | `#BED0F9` | 266.5°, nudged toward violet |
| Mixed in OKLCH | `#BCD3FE` | 262.9°, unchanged |

The 50 to 950 color scale is always built in OKLCH. Each step has a target lightness, from 0.971 at step 50 to 0.282 at step 950, modelled on the lightness of Tailwind CSS v4's default palette. Your colour is placed at the step whose target is closest (`#E4572E`, at 0.637, lands on 500, whose target is 0.623), and the curve on each side is stretched to pass through it. For step 300 the stretch is (0.808 − 0.623) ÷ (0.971 − 0.623) = 0.532 of the way from the base to the top, so lightness becomes 0.637 + 0.532 × (0.971 − 0.637) = 0.815. Chroma follows a reference curve that peaks around 600 and fades toward both ends; at step 300 it is 46% of the base's, 0.085. Step 300 comes out as `#F3B09C`. Any step that would fall outside the sRGB gamut loses chroma until it fits, keeping its lightness and hue.

## Use cases & limitations

Designers reach for tints and shades to get hover and pressed states for a button, light backgrounds for alerts and badges, and borders that relate to a brand colour instead of a neutral grey. Front-end developers use the scale to turn one brand hex into a full set of Tailwind-style tokens in a few seconds. For colours that harmonise with your scale instead of repeating it, try the [colour palette generator](/tools/color-palette-generator/), and confirm text pairings in the [contrast checker](/tools/contrast-checker/).

A generated scale is a starting point. Tailwind's own palettes are tuned by hand and shift hue a little between steps (blues lean slightly cyan as they lighten), which a fixed-hue formula can't reproduce. Very saturated colours lose chroma in the middle steps where sRGB can't hold them, so neighbouring steps can look closer together than their lightness suggests. Everything is computed for sRGB screens; Display P3 colours are clipped first.
