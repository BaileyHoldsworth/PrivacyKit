---
name: Split Image into Grid
title: "Split Image into Grid: Instagram Grid Maker | PrivacyKit"
description: Split an image into a grid of up to 10 × 10 tiles or fixed-size pieces, numbered in posting order, and save them as a ZIP. An Instagram grid maker that runs offline.
category: images
keywords:
  - split image into grid
  - instagram grid maker
  - image splitter
  - split photo into 9
  - cut image into pieces
  - split image into tiles
  - instagram panorama splitter
  - image slicer
  - divide image into equal parts
  - grid maker for instagram
icon: layout-grid
related:
  - combine-images
  - image-cropper
  - image-resizer
  - rotate-image
  - image-watermark
  - image-compressor
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I split an image into a grid?"
    a: >-
      To split an image into a grid, open it here, set **Rows** and
      **Columns** (1 to 10 each) or pick a preset, check the cut lines drawn
      over the preview, and press **Download tiles as ZIP**. Each tile is a
      separate file named with its number, row and column, such as
      skyline-04-row2-col3.jpg, so the set sorts correctly in any folder.
  - q: "How do I make an Instagram grid from one photo?"
    a: >-
      An Instagram grid comes from choosing the **Instagram grid, 3 × 3**
      preset, which also switches **File order** to Instagram posting order.
      The tiles are then numbered from the bottom-right corner backwards, so
      you post file 01 first and file 09 last, and the finished picture lines
      up across your profile. Post all nine in a row, with nothing in
      between, or the pattern shifts by one place.
  - q: "In what order do I post Instagram grid tiles?"
    a: >-
      Instagram grid tiles are posted bottom-right first and top-left last,
      because each new post appears at the top left of the profile and pushes
      older ones along. For a 3 × 3 grid that means row 3 from right to left,
      then row 2, then row 1. With **Instagram order** selected the
      file numbers already follow that sequence, so you simply upload them
      from 01 upwards.
  - q: "What size should an image be for a 3 × 3 Instagram grid?"
    a: >-
      A 3 × 3 Instagram grid works best from an image at a 3:4 ratio overall,
      such as 3240 × 4320, which splits into nine 1080 × 1440 tiles. At the
      time of writing, Instagram's profile grid shows posts as 3:4 portrait
      thumbnails. For the older square grid, a 3240 × 3240 image gives nine
      1080 × 1080 tiles. Crop to the ratio first with the
      [image cropper](/tools/image-cropper/) so nothing is trimmed unevenly.
  - q: "How do I split a panorama for an Instagram carousel?"
    a: >-
      A panorama carousel uses the **Panorama carousel, 1 × 3** preset, which
      cuts the picture into three side-by-side slides in reading order, since
      a carousel is one post that swipes left to right. Instagram slides can
      be up to 4:5, so a 3240 × 1350 panorama gives three 1080 × 1350 slides
      that join seamlessly as you swipe.
  - q: "Does splitting an image reduce its quality?"
    a: >-
      Splitting itself does not reduce quality: every tile is a straight copy
      of the original pixels, with no scaling or smoothing. Quality changes
      only through the save format. PNG tiles are lossless; JPEG and WebP
      tiles are re-encoded at the quality you set, 0.92 by default.
  - q: "Why are some tiles one pixel larger than others?"
    a: >-
      Tiles differ by one pixel when the image width or height does not
      divide exactly by the number of columns or rows. Cut positions are
      rounded to whole pixels, so a 1000 px width in 3 columns becomes 333,
      334 and 333 px, and the note under the preview says so. Crop the image
      to a multiple of the grid first if every tile must be identical.
---

Split image into grid tiles for a puzzle-style Instagram feed, a carousel panorama, a printable poster made of A4 sheets, or a set of equal sprites, and get them back as one numbered ZIP.

## How to use

1. Open the picture: drag it in, browse for it, or paste a screenshot.
2. Choose a **Preset**, or set **Rows** and **Columns** yourself. For fixed pieces, switch **Split by** to **Tile size in pixels** and enter a width and height.
3. Pick a **File order**: **Reading order**, or **Instagram order** for a profile grid.
4. Check the numbered cut lines on the preview and the **Tile size** readout.
5. Choose a format and press **Download tiles as ZIP**.

## How it works

The splitter cuts an image by working out whole-pixel cut lines, at equal fractions of the width and height or every N pixels, and copying each rectangle of original pixels into its own canvas before encoding it as a separate file.

For a grid of c columns, column i starts at round(i × width ÷ c). Each tile is drawn with the nine-argument form of `drawImage`, which copies a source rectangle to a destination of the same size, with smoothing off, so not one pixel is resampled. The photo is decoded with its EXIF orientation applied, and the tiles are packed into a ZIP with the fflate library, stored without extra compression since image files are already compressed.

Worked example: a 3240 × 4320 photo of a city skyline, the 3 × 3 preset, Instagram order. Columns are cut at 0, 1080, 2160 and 3240, and rows at 0, 1440, 2880 and 4320, giving nine 1080 × 1440 tiles. File 01 is the bottom-right tile, starting at x 2160, y 2880, and is named skyline-01-row3-col3.jpg; file 09 is the top-left one, skyline-09-row1-col1.jpg. File numbers sit on the grid like this:

| | Column 1 | Column 2 | Column 3 |
|---|---|---|---|
| Row 1 | 09 | 08 | 07 |
| Row 2 | 06 | 05 | 04 |
| Row 3 | 03 | 02 | 01 |

In reading order the same grid runs 01 to 09 from the top left, row by row.

## Use cases & limitations

Besides Instagram feeds and carousels, people split posters into pages that a home printer can handle, cut sprite sheets or icon sheets into single images, and break a tall infographic into slides. To go back the other way and join pictures, use the tool to [combine images](/tools/combine-images/).

Limitations: grids go up to 10 × 10, and tile-size mode up to 400 tiles, to keep the ZIP manageable on a phone. Tiles are rectangles only, with no overlap, bleed margin or gutter between them. Instagram's grid shape and its cropping of thumbnails are decided by Instagram and have changed before, so check one tile in the app's preview before posting all nine. Animated GIFs are split from their first frame, and GIF, BMP and AVIF sources produce PNG tiles.

## Privacy note

The image is decoded, cut and zipped inside this tab, so the photo and its tiles stay on your device, and the page keeps working offline once loaded. Because each tile is a freshly encoded canvas, GPS and camera EXIF data from the original are not copied into the tiles.
