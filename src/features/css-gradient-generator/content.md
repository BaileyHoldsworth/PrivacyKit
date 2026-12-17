---
name: CSS Gradient Generator
title: 'CSS Gradient Generator: Linear, Radial & Conic | PrivacyKit'
description: CSS gradient generator for linear, radial and conic backgrounds. Drag colour stops, set the angle, preview live and copy clean CSS, all built in your browser.
category: math
keywords:
  - css gradient generator
  - gradient generator
  - linear gradient css
  - radial gradient generator
  - conic gradient
  - background gradient css
  - gradient maker
  - css background generator
  - color gradient
  - oklab gradient
icon: color-filter
related:
  - color-converter
  - contrast-checker
  - image-color-picker
  - box-shadow-generator
  - color-palette-generator
  - tint-shade-generator
  - px-to-rem-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I make a gradient background in CSS?"
    a: >-
      A CSS gradient background is an image, so it goes in `background` or
      `background-image`, for example `background: linear-gradient(90deg,
      #1f4e8c 0%, #f6c28b 100%);`. The function takes an optional direction
      and then two or more colour stops. Build one above, press Copy, and
      paste the declaration into the rule for the element you want to fill.
  - q: "What is the difference between linear, radial and conic gradients?"
    a: >-
      A linear gradient changes colour along a straight line at an angle, a
      radial gradient spreads outward from a centre point as a circle or
      ellipse, and a conic gradient sweeps around a centre point like the
      hands of a clock. Conic gradients are the ones to use for pie charts
      and colour wheels; radial ones suit spotlights and soft vignettes.
  - q: "Which way does 0deg point in a CSS linear gradient?"
    a: >-
      In a CSS linear gradient, 0deg points to the top of the box and angles
      turn clockwise, so 90deg runs left to right, 180deg (the default) runs
      top to bottom and 270deg runs right to left. This is the opposite of
      the maths convention, where 0° points right and angles turn
      anticlockwise, which catches out people porting gradients from design
      software.
  - q: "How do I make hard colour stops or stripes with a gradient?"
    a: >-
      A hard colour stop happens when two stops sit at the same position, so
      `#d9d0bf 6%, #f2efe8 6%` switches colour instantly instead of
      blending. Add a second pair a few percent later and tick Repeating to
      turn the pattern into stripes, as the Pinstripe preset does with stops
      at 0%, 6%, 6% and 8%.
  - q: "Why does my CSS gradient look grey in the middle?"
    a: >-
      A gradient between two strong complementary colours turns grey because
      browsers mix colours channel by channel in sRGB by default, and
      halfway from blue `#0000ff` to yellow `#ffff00` every channel lands
      on 127.5, which is plain grey. Switch Blend colours in to OKLab and
      the midpoint becomes a soft sky blue (`#6cabc7`), because OKLab mixes
      lightness and hue separately.
  - q: "Do conic gradients and OKLab blending work in every browser?"
    a: >-
      Conic gradients work in every current browser: Chrome and Edge since
      version 69, Safari since 12.1 and Firefox since 83. Colour
      interpolation with `in oklab` or `in oklch` is newer, arriving in
      Chrome 111, Safari 16.2 and Firefox 127. Leave the fallback ticked and
      the output adds a plain sRGB gradient and a solid colour that older
      browsers use instead.
  - q: "Can a gradient fade to transparent?"
    a: >-
      A gradient can fade to transparent by lowering the opacity of a stop,
      which the tool writes as `rgba()`. Modern browsers blend in
      premultiplied alpha, so a fade from blue to a transparent stop stays
      blue all the way out instead of picking up the dark fringe that the
      `transparent` keyword (transparent black) used to cause in old
      browsers.
---

## How to use

1. Pick **Linear**, **Radial** or **Conic** at the top, or start from one of the presets further down.
2. Edit the **Colour stops** bar. Click an empty part of the bar to add a stop with the colour already showing there, and drag a stop sideways to move it. Keyboard users can tab to a stop and use the arrow keys, Home, End and Delete.
3. Change the selected stop in **Selected stop**: type any CSS colour (hex, `rgb()`, `hsl()`, `oklch()` or a name such as `coral`), use the picker, set an exact position, or lower its opacity.
4. Set the **Angle** for linear and conic gradients, or the shape, size and centre for radial ones. **Blend colours in** switches the interpolation space, and **Repeating** tiles the pattern.
5. Press **Copy** on the CSS box. **Random gradient** rolls two or three harmonious colours if you want a starting point.

## How it works

A CSS gradient is an image the browser paints from a list of colour stops placed along a gradient line, mixing the colour of every pixel from the two stops either side of it. The output follows the [CSS Images Module Level 4](https://www.w3.org/TR/css-images-4/) syntax, which defines the line for each type: a straight ray for linear, the distance from the centre for radial, and the angle around the centre for conic.

Here is the arithmetic for the default Harbour dusk gradient, `linear-gradient(120deg, #1f4e8c 0%, #c86b98 55%, #f6c28b 100%)`, on a 600 × 300 px box. The line has to reach the far corners, so its length is |600 × sin 120°| + |300 × cos 120°| = 519.6 + 150 = 669.6 px. A pixel 25% along it sits 167.4 px from the start, between the 0% and 55% stops, at t = 25 ÷ 55 = 0.4545 of the way. Mixing each channel: red 31 + (200 − 31) × 0.4545 = 107.8, green 78 + (107 − 78) × 0.4545 = 91.2, blue 140 + (152 − 140) × 0.4545 = 145.5. Rounded, that pixel is `#6c5b91`, a dusky violet.

That channel-by-channel mixing is the sRGB default. Choosing OKLab converts both stops into a space built so that equal numeric steps look like equal steps, mixes there, and converts back. Blue to yellow shows the difference best:

| Midpoint of `#0000ff` to `#ffff00` | Result | What you see |
|---|---|---|
| sRGB (default) | `#808080` | Flat mid grey, OKLab chroma 0 |
| OKLab | `#6cabc7` | Soft sky blue, lighter and still coloured |
| OKLCH | outside sRGB, mapped to a teal | Full saturation, hue turned halfway round |

The solid fallback is the average of 101 colours sampled evenly across the stop bar. It paints first, so a browser that can't draw the gradient still shows a colour close to it.

## Use cases & limitations

Front-end developers use a generator like this for hero sections, buttons, card backgrounds and skeleton loaders, and designers use it to move a gradient out of Figma or Sketch without retyping every stop. For a colour taken from a photo, the [image colour picker](/tools/image-color-picker/) gives the hex code, and the [contrast checker](/tools/contrast-checker/) tells you whether text on the lightest and darkest parts of your gradient stays readable.

Wide, gentle gradients can show visible bands on 8-bit screens, because a 1,000 px blend between two close colours has only a few dozen distinct values to spread across it; a little more colour difference or a subtle noise texture hides them. The tool builds a single gradient layer, so stacked multi-layer backgrounds and mesh-style blends still need hand editing. Colours are handled in sRGB, so Display P3 values typed into a stop are clipped to the nearest sRGB colour.
