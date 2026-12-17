---
name: Extract Colors from Image
title: "Extract Colors from Image: Palette in HEX & RGB | PrivacyKit"
description: Extract colors from an image as a palette of 3 to 12 swatches by median cut or k-means, with HEX, RGB and HSL codes and CSS or JSON export. Runs in your browser.
category: images
keywords:
  - extract colors from image
  - color palette from image
  - image color palette generator
  - get colors from image
  - palette extractor
  - dominant colors in image
  - photo color palette
  - hex codes from image
  - colour palette from photo
  - median cut palette
icon: color-swatch
related:
  - image-color-picker
  - color-converter
  - contrast-checker
  - image-cropper
  - svg-to-png
  - image-watermark
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I extract colors from an image?"
    a: >-
      To extract colours from an image here, drop the picture on the box or
      paste a screenshot, then set **Colours** to how many you want, from 3 to
      12. The palette appears at once as swatches with their HEX, RGB and HSL
      values, plus a bar showing how much of the picture each colour covers.
      Changing the count or the method recalculates it in well under a
      second.
  - q: "How do I get the HEX codes of the main colours in a photo?"
    a: >-
      The HEX code of each main colour is printed on its swatch; select the
      swatch to copy it, or use **Copy** beside the HEX, RGB or HSL line. For
      the whole set at once, the **Export** box holds every code as CSS
      variables, SCSS variables, JSON or a plain list, ready to copy or
      download as a file named after your image.
  - q: "What is the difference between median cut and k-means?"
    a: >-
      Median cut splits the image's colours into boxes by repeatedly halving
      the most spread-out box at its median, so it is fast and favours large areas.
      K-means then moves each colour to the true average of the pixels
      nearest to it, measured in the perceptual OKLab space, which gives
      slightly truer shades on photos full of gradients. On flat graphics such
      as logos the two usually agree exactly.
  - q: "Why is a colour I can see missing from the palette?"
    a: >-
      A colour goes missing when it covers too little of the picture to win a
      group of its own, so it is averaged into a larger neighbour. A small red
      logo on a big blue sky is the classic case. Raise **Colours** towards 12,
      crop the image to the area you care about, or read that one spot with
      the [image colour picker](/tools/image-color-picker/).
  - q: "How many colours should a palette from an image have?"
    a: >-
      A palette from an image usually works best with 5 or 6 colours for a
      brand or a slide theme: one or two dominant tones, a neutral, and one or
      two accents. Three is enough for a minimal scheme, while 10 to 12 suits
      illustration work or checking every distinct ink in a graphic. The bar
      above the swatches shows whether the extra colours carry real weight or
      only a few per cent each.
  - q: "Can I export the colour palette as CSS variables?"
    a: >-
      Yes, CSS custom properties are the default export: a `:root` block with
      `--palette-1`, `--palette-2` and so on, each followed by a comment
      giving its share of the image. Switch **Export** to SCSS for `$palette-1`
      style variables, to JSON for an array with HEX, RGB, HSL and share, or to
      a plain list of HEX codes.
  - q: "Does the palette extractor give the same colours every time?"
    a: >-
      Yes, the palette extractor is fully deterministic: it uses no random
      starting points, so the same image, count and method always return the
      same colours. K-means here is seeded from the median-cut result rather
      than from random pixels, which is the usual source of run-to-run
      variation in other palette tools.
---

Extract colors from image files, screenshots and artwork as a ready-to-use palette, measured on your own device and copied in the format your stylesheet needs.

## How to use

1. Drop an image on the box, choose one from your files, or paste a screenshot with <kbd>Ctrl</kbd>+<kbd>V</kbd>. A built-in beach scene is analysed until you do.
2. Set **Colours** between 3 and 12.
3. Leave **Method** on median cut, or pick k-means for photos with soft gradients.
4. Choose an **Order**: largest share first, by hue, or dark to light.
5. Select a swatch to copy its HEX code, or copy the whole palette from **Export** as CSS, SCSS, JSON or plain text.

## How it works

The extractor builds a palette by sampling the image down to at most 256 pixels on its longest side, discarding pixels that are mostly transparent, and grouping the rest into the requested number of colours with a variant of Paul Heckbert's median-cut algorithm.

Median cut starts with every pixel in one box. It picks the box whose colours are most spread out, measured as the total of squared distances from the box's average on red, green and blue, then sorts that box on its most spread-out channel and cuts it at the median. Scoring by spread rather than by raw range stops a handful of blended edge pixels from stealing a split. The cutting repeats until there are as many boxes as colours requested, and each box's colour is the average of its pixels.

Worked example with eight pixels and a request for 4 colours: (250, 40, 30), (240, 60, 40), (30, 90, 200), (20, 110, 220), (240, 220, 60), (250, 230, 40), (40, 160, 70) and (60, 150, 90). Red is the most spread-out channel (values from 20 to 250), so the first cut is on red, leaving four cool pixels and four warm ones. The warm box now has a total squared spread of 31,450, most of it in green; the cool box has 21,450, most of it in blue. The warm box splits on green into reds averaging (245, 50, 35), #F53223, and yellows averaging (245, 225, 50), #F5E132. The cool box then splits on blue into greens at (50, 155, 80), #329B50, and blues at (25, 100, 210), #1964D2. Each covers 25%.

K-means continues from there. It converts every pixel to [OKLab](https://bottosson.github.io/posts/oklab/), a colour space where equal distances look roughly equally different, uses the median-cut colours as starting centres, and then alternates two steps up to 16 times: assign each pixel to its nearest centre, and move each centre to the mean of its pixels. The reported colour is the plain sRGB average of the final group, so a flat area comes back exactly as drawn.

| | Median cut | K-means (here) |
|---|---|---|
| Colour space | sRGB channels | OKLab |
| Starting point | All pixels in one box | Median-cut result |
| Passes | One split per colour | Up to 16 |
| Best for | Logos, flat art, speed | Photos, gradients |

## Use cases & limitations

Designers pull a scheme from a mood-board photo, developers match a site theme to a hero image, and marketers check which brand colours dominate a competitor's banner. Once you have a pair of colours, the [contrast checker](/tools/contrast-checker/) tells you whether text set in one is readable on the other.

Limitations: the palette describes averages, so a colour that fills under a few per cent of the frame may never get its own swatch. Antialiased edges and JPEG artefacts create in-between shades that can shift an average slightly. Colours are read in sRGB, so a wide-gamut Display P3 photo is clipped to sRGB first. An animated GIF is analysed from its first frame only.

## Privacy note

The image is decoded and sampled on a canvas inside this tab, and all the arithmetic runs in this page's own script. The picture and its palette never leave your device.
