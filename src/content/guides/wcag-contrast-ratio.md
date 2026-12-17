---
title: WCAG Contrast Ratios Explained
description: How WCAG turns two colours into a contrast ratio, the AA and AAA minimums for text and interface parts, a fully worked example, and what WCAG 3 may change.
tools:
  - contrast-checker
  - color-converter
relatedGuides:
  - how-qr-codes-work
updated: 2026-12-17
---

A WCAG contrast ratio compares the relative luminance of two colours as (L1 + 0.05) / (L2 + 0.05), where L1 is the lighter of the pair, giving a figure from 1:1 (identical colours) to 21:1 (black on white). Under WCAG 2.2, Level AA requires at least 4.5:1 for normal text and 3:1 for large text and for the visible parts of interface controls; Level AAA raises text to 7:1, or 4.5:1 when it is large.

It is also the accessibility rule websites break most often. WebAIM's 2026 survey of the top million home pages found text below the AA thresholds on 83.9% of them, at an average of 34 instances per page. Most of those failures are a grey or brand colour one shade too light, which is easy to fix once you can do the arithmetic.

## Why luminance, not hue

WCAG measures light, not colour. People with colour vision deficiencies perceive hue differently, and contrast sensitivity drops with age, so the guideline uses the one property both groups can rely on: how much light each colour gives off. The thresholds come from vision research rather than taste. The W3C's Understanding document explains that 20/40 acuity, typical at around age 80, comes with a contrast sensitivity loss of roughly 1.5, so a baseline of 3:1 becomes 3 × 1.5 = 4.5:1. The AAA figure of 7:1 applies the same reasoning to roughly 20/80 vision.

One consequence surprises people: two colours can look vividly different and still fail badly. Red `#C62828` text on green `#2E7D32` is unmistakable to most viewers, yet the pair scores 1.10:1, because both colours give off almost the same amount of light. To someone with red-green colour blindness the text all but disappears.

## Relative luminance in three steps

Relative luminance (L) is a colour's brightness on a scale from 0 for black to 1 for white, after the gamma curve built into sRGB has been undone. For a hex colour:

1. Divide each 8-bit channel (0 to 255) by 255.
2. Linearise each value: at or below 0.04045, divide by 12.92; above it, compute ((v + 0.055) / 1.055) raised to the power 2.4.
3. Weight and sum: L = 0.2126 R + 0.7152 G + 0.0722 B.

The weights mirror the eye's sensitivity, so green counts more than three times as much as red and almost ten times as much as blue. Older copies of the formula use 0.03928 as the cut-off in step 2. The W3C switched to the sRGB standard's 0.04045 in May 2021 and notes that it has no practical effect, and for 8-bit colour it has none at all: 10/255 is 0.0392 and 11/255 is 0.0431, so no channel value falls between the two cut-offs.

The ratio then puts the lighter luminance on top: (L1 + 0.05) / (L2 + 0.05). The 0.05 terms stand in for ambient light reflecting off the screen, which is why black on white stops at 1.05 / 0.05 = 21 instead of running to infinity.

## Worked example: forest green on cream

Take forest green `#1F7A4D` as body text on a cream page, `#F4F1EA`. Here are both colours through the three steps, rounded to four places:

| Step | Green `#1F7A4D` (R, G, B) | Cream `#F4F1EA` (R, G, B) |
| --- | --- | --- |
| 8-bit channels | 31, 122, 77 | 244, 241, 234 |
| Divided by 255 | 0.1216, 0.4784, 0.3020 | 0.9569, 0.9451, 0.9176 |
| Linearised | 0.0137, 0.1946, 0.0742 | 0.9047, 0.8796, 0.8228 |
| Weighted | 0.0029, 0.1392, 0.0054 | 0.1923, 0.6291, 0.0594 |
| Luminance (sum) | 0.1475 | 0.8808 |

The contrast ratio is (0.8808 + 0.05) / (0.1475 + 0.05) = 0.9308 / 0.1975, which comes to **4.71:1**. Notice where the green's luminance comes from: 0.1392 of its 0.1475, about 94%, is the green channel alone.

At 4.71:1 the pair passes AA for body text and for large text, and passes AAA for large text, but misses the AAA body-text bar of 7:1. To reach 7:1, rearrange the formula for the darkest colour allowed: L2 = 0.9308 / 7 − 0.05 = 0.0830. Darkening the green to `#165C39` brings its luminance to 0.0812 and the ratio to 0.9308 / 0.1312, which is **7.09:1**, while it still reads as the same green.

A second, quicker case shows a failure. A burnt orange, `#D9480F`, as link text on white has luminance 0.1942, so the ratio is 1.05 / 0.2442 = **4.30:1**. That fails AA for normal text but clears 3:1, so the same orange is acceptable for a 24px heading, an icon or a text field's border on white. WCAG says not to round: 4.499:1 is a fail, not a rounded-up 4.5.

## The thresholds in WCAG 2.2

| Success criterion | Level | Applies to | Minimum ratio |
| --- | --- | --- | --- |
| 1.4.3 Contrast (Minimum) | AA | Normal text and images of text | 4.5:1 |
| 1.4.3 Contrast (Minimum) | AA | Large text | 3:1 |
| 1.4.6 Contrast (Enhanced) | AAA | Normal text and images of text | 7:1 |
| 1.4.6 Contrast (Enhanced) | AAA | Large text | 4.5:1 |
| 1.4.11 Non-text Contrast | AA | Visual cues that identify controls and their states, plus graphics needed to understand content | 3:1 against adjacent colours |

"Large" means at least 18 point, or 14 point bold. CSS fixes a point at 4/3 of a pixel, so that is 24px for regular weight and about 18.7px for bold. Text inside a disabled control, purely decorative text, incidental text in a photo and logotypes are exempt. Placeholder text in a form field is not, and it is one of the most common places a pale grey slips through.

Success criterion 1.4.11 covers what you need to see in order to find and operate a control: the border of a text input against the page, the outline of a checkbox, the state change when a toggle switches on, and the focus indicator. It does not demand a visible boundary around every button. A text-only button is identified by its label, which falls under 1.4.3 instead.

## Checking real designs, not swatches

A design system rarely has just two colours, so contrast failures hide in pairings nobody tested. A few habits catch most of them:

- **Test every pairing you ship.** Muted text on a card background, link colour on a highlighted table row and white text on a hover state are separate pairs, each with its own ratio.
- **Measure the worst point of an image or gradient.** Text laid over a photo needs to pass against the lightest area behind dark text, or the darkest behind light text.
- **Flatten transparency first.** A 60% black on cream is a specific solid colour, and that colour is what reaches the eye. The [contrast checker](/tools/contrast-checker/) flattens alpha before measuring and names the result.
- **Fix lightness, keep hue.** Moving a colour's lightness while holding hue and chroma, as in the green example, preserves the brand. Converting to OKLCH in the [colour converter](/tools/color-converter/) makes that a one-number change.
- **Check dark mode separately.** It is a different set of pairs, and light text on a dark ground can read differently from the same two colours reversed, which is the gap the WCAG 3 work below is trying to close.

## What WCAG 3 may change

WCAG 3.0 is a Working Draft, not a standard, and laws and procurement rules that cite WCAG, such as the US Section 508 standards and Europe's EN 301 549, still point to WCAG 2.x. Early WCAG 3 drafts trialled a method called APCA, the Accessible Perceptual Contrast Algorithm, which differs from the WCAG 2 ratio in three ways. It is polarity-aware, so dark text on a light background scores differently from the reverse. It reports lightness contrast as an Lc value rather than a ratio. And it ties the required score to font size and weight, since thin small text needs more contrast than a heavy headline.

Polarity is easy to see with our example pair. Using APCA version 0.0.98G-4g, green `#1F7A4D` text on cream scores Lc 67.8, while cream text on a green background scores Lc −72.3. WCAG 2 gives 4.71:1 for both, because its formula is symmetrical. For scale, black on white is Lc 106.0.

That is where the certainty ends. The working group removed APCA from the July 2023 draft, and the Working Draft of 10 September 2026 still lists the text contrast requirement as "[contrast measure to be determined]", with an editor's note that the algorithm is yet to be decided and an assumption that it will include a size and weight factor. Treat APCA as an informative second opinion, which is how the contrast checker presents it beside the WCAG 2 ratio, and keep 4.5:1, 3:1 and 7:1 as the numbers you are tested against today.

## Sources

- [Web Content Accessibility Guidelines (WCAG) 2.2, W3C Recommendation](https://www.w3.org/TR/WCAG22/)
- [Understanding Success Criterion 1.4.3: Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- [Understanding Success Criterion 1.4.11: Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- [W3C Accessibility Guidelines (WCAG) 3.0, Working Draft](https://www.w3.org/TR/wcag-3.0/)
- [WebAIM Million: 2026 report on the accessibility of the top 1,000,000 home pages](https://webaim.org/projects/million/)
