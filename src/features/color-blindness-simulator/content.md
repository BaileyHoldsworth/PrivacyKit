---
name: Color Blindness Simulator
title: Color Blindness Simulator for Images and Designs | PrivacyKit
description: Color blindness simulator for images. See a picture as viewers with protanopia, deuteranopia, tritanopia or achromatopsia would, with severity, on your device.
category: images
keywords:
  - color blindness simulator
  - colour blindness simulator
  - colorblind simulator
  - deuteranopia simulator
  - protanopia simulator
  - tritanopia simulator
  - color blind test image
  - cvd simulation
  - achromatopsia simulator
icon: eyeglass
related:
  - color-palette-generator
  - contrast-checker
  - image-color-picker
  - tint-shade-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "What does colour blindness look like?"
    a: >-
      Colour blindness usually looks like a narrower range of colours, not
      black and white. For the common red-green types, reds, oranges,
      yellows and greens slide toward a shared band of olive and mustard,
      while blues stay distinct. In the test card, the red `#E03C31` and the
      olive `#6B8E23` become `#96872A` and `#91822D` under deuteranopia,
      close enough to mistake one for the other.
  - q: "What is the most common type of colour blindness?"
    a: >-
      Deuteranomaly, a weakened green cone, is the most common type of
      colour blindness, affecting about 5% of men. Counting every red-green
      form, roughly 8% of men and 0.5% of women of Northern European
      ancestry are affected, because the genes sit on the X chromosome.
      Blue-yellow (tritan) deficiencies and complete achromatopsia are rare,
      each affecting no more than about 1 in 10,000 people.
  - q: "What is the difference between deuteranopia and deuteranomaly?"
    a: >-
      Deuteranopia means the green-sensitive cones are missing, while
      deuteranomaly means they are present but their sensitivity is shifted
      toward red, so green and red signals overlap. People with the milder
      -omaly form still tell some reds and greens apart, more so in bright
      light and large areas. The severity slider moves between the two: 100%
      is deuteranopia, lower values are increasingly mild deuteranomaly.
  - q: "How accurate is a colour blindness simulator?"
    a: >-
      A colour blindness simulator is an approximation that shows which
      colours collapse together, not an exact picture of anyone's
      experience. The Machado model used here is based on cone physiology
      and was checked against observers, and it is considered reliable for
      the red-green types. Individual eyes vary, screens differ, and the
      brain adapts, so treat the result as a check for confusable colours.
  - q: "How do I make a chart or design colour-blind friendly?"
    a: >-
      A colour-blind friendly design never relies on colour alone, which is
      also what [WCAG success criterion 1.4.1](https://www.w3.org/TR/WCAG22/#use-of-color)
      requires. Add text labels, icons, patterns or position to anything
      coded by colour, keep a clear lightness difference between paired
      colours, and favour blue against orange over red against green. Run
      the finished chart through this simulator to confirm.
  - q: "Are my images uploaded anywhere?"
    a: >-
      Images opened in this simulator are never uploaded. The browser
      decodes the file into a canvas on your device, the matrix maths runs
      in this page's script, and downloads are made with a local object URL.
      Nothing is sent to a server, so the tool also works offline once the
      page has loaded.
---

## How to use

1. Look at the test card that loads with the page, or drop in your own image: a screenshot, chart, map, logo or photo. Pasting from the clipboard works too.
2. Compare **Side by side**, which shows the original beside all four simulations, or switch to **One at a time** and step through them at a larger size.
3. Lower **Severity** to model the milder anomalous forms (protanomaly, deuteranomaly, tritanomaly). Achromatopsia has no partial form here and ignores the slider.
4. Press **Download PNG** under any simulation for a full-resolution copy, ready to drop into a design review or accessibility report.

## How it works

The simulator converts every pixel to linear light, multiplies it by a 3 × 3 matrix for the chosen colour vision deficiency, and converts the result back to sRGB. The matrices come from [Machado, Oliveira and Fernandes (2009)](https://www.inf.ufrgs.br/~oliveira/pubs_files/CVD_Simulation/CVD_Simulation.html), whose model shifts the sensitivity curve of one cone type toward another to reproduce how anomalous cones respond. At 100% severity the shift is complete and the model becomes dichromacy (one cone type missing). The paper publishes matrices at severities 0.1, 0.2 and so on up to 1.0, and the tool blends the two nearest for in-between values.

Here is one pixel of the test card's red, `#E03C31`, which is rgb(224, 60, 49), seen with deuteranopia:

1. Linearise each channel: 224 / 255 = 0.878 becomes ((0.878 + 0.055) / 1.055)^2.4 = 0.7454. Green and blue become 0.0452 and 0.0307.
2. Multiply by the deuteranopia matrix. New red = 0.367322 × 0.7454 + 0.860646 × 0.0452 − 0.227968 × 0.0307 = 0.2738 + 0.0389 − 0.0070 = 0.3057. The other two rows give green 0.2406 and blue 0.0229.
3. Clamp anything outside 0 to 1, then encode back with the sRGB curve: 0.3057 becomes 150, 0.2406 becomes 135, 0.0229 becomes 42.

The red comes out as `#96872A`, a dull olive. Running the card's olive green `#6B8E23` through the same matrix gives `#91822D`, only a few steps away on every channel, which is why red-and-green status dots and chart bars fail for so many viewers. Achromatopsia replaces each pixel with its luminance, the linear red, green and blue weighted 0.2126, 0.7152 and 0.0722 and summed, so the same red becomes the grey `#7A7A7A`.

To keep the page responsive, the preview works on a copy scaled to at most 1,000 pixels on its longest side, processed in slices of about 8 milliseconds with a pause between them. Downloads repeat the work on the full-size image, up to 40 megapixels, using lookup tables for both gamma curves.

## Use cases & limitations

Designers use a simulator before shipping a palette, data visualisation or map key; developers use it to check status colours, form validation states and charts; and teachers use it to check worksheets and slides. Pairs that look close in a simulation need another cue, and the [contrast checker](/tools/contrast-checker/) tells you whether their lightness difference is enough to carry meaning on its own. To build a set of colours that survives the test, start from the [colour palette generator](/tools/color-palette-generator/) and adjust lightness until each pair separates.

Simulation is an approximation. The matrices model an average observer, and real deficiencies vary in severity and in which cones are affected. They assume a standard sRGB display, so a wide-gamut or badly calibrated screen shifts the result. For tritanopia, the older Brettel, Viénot and Mollon (1997) method is often considered more faithful, because Machado's model was developed mainly around the red-green types. And no simulation can show subjective experience: people with colour vision deficiency learn other cues, such as brightness and context, that a still image can't reproduce.
