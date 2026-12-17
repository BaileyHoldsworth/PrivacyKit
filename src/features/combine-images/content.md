---
name: Combine Images
title: "Combine Images: Merge Photos Side by Side or Grid | PrivacyKit"
description: Combine images side by side, stacked or in a grid, with matched heights, spacing and a background colour. Merge up to 30 photos into one PNG or JPEG in your browser.
category: images
keywords:
  - combine images
  - merge photos side by side
  - combine photos
  - merge images
  - put two pictures side by side
  - join images
  - stitch images together
  - combine images vertically
  - photo grid maker
  - combine two images into one
  - image collage
icon: layout-collage
related:
  - image-resizer
  - image-cropper
  - rotate-image
  - image-compressor
  - image-watermark
  - image-converter
  - image-splitter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I combine two images side by side?"
    a: >-
      To combine two images side by side, drop both on the box, leave
      **Layout** on **Side by side (horizontal)**, and press **Download
      combined image**. By default both are scaled to the height of the
      shorter one, so a 4032 × 3024 photo next to a 1080 × 1080 square becomes
      1440 × 1080 beside 1080 × 1080, a 2520 × 1080 result. Swap them with
      **Move up**, **Move down** or the drag handle.
  - q: "How do I combine images vertically?"
    a: >-
      Combining images vertically means choosing **Stacked (vertical)** under
      **Layout**. The first image in the list goes on top. **Make sizes
      match** then works on widths instead of heights, so a stack of
      screenshots from different devices lines up edge to edge, and
      **Alignment** changes to left, centre or right for images you keep at
      their own width.
  - q: "How do I make a photo grid from several pictures?"
    a: >-
      A photo grid comes from choosing **Grid** under **Layout** and setting
      **Columns**, from 1 to 10. Images fill the grid row by row in list
      order, so six photos in 3 columns make two rows of three. Each column is
      as wide as its widest image and each row as tall as its tallest, and a
      photo smaller than its cell is placed by **Alignment**.
  - q: "How do I make all the images the same height?"
    a: >-
      Equal heights are the default for side-by-side layouts: **Shortest
      height, no enlarging** shrinks every image to the shortest one's height and
      never enlarges anything. **Tallest height** scales the others
      up instead, which keeps the largest photo sharp but softens the small
      ones. **Keep original sizes** leaves every image untouched and uses
      **Alignment** to place shorter ones against the top, centre or bottom.
  - q: "What is the maximum size of a combined image?"
    a: >-
      A combined image can be up to 16,384 pixels on each side and 100
      megapixels in total here, the practical ceiling for a browser canvas.
      If your layout would be larger, the whole result is scaled down to fit
      and the note under the size readout says by how much. **Longest side**
      can also cap it at 4096, 2048 or 1080 pixels, a size most social apps
      accept without recompressing heavily.
  - q: "Can I add space or a border between the images?"
    a: >-
      Yes, **Spacing** puts 0 to 200 pixels of the background colour between
      neighbouring images, and **Spacing around the outside too** adds the
      same margin round the edge, which reads as a frame. Pick the colour with
      **Background**, or choose **Transparent** to save a PNG whose gaps show
      whatever sits behind it.
  - q: "Does combining images lower their quality?"
    a: >-
      Combining images costs quality only where an image is resized or the
      result is saved as JPEG. With **Keep original sizes** and PNG, every
      pixel is copied unchanged. Matching heights resamples with the
      browser's high-quality filter, and **Shortest height, no enlarging** only ever shrinks,
      which loses detail but never adds blur from enlargement.
---

Combine images into one picture in a few seconds: two screenshots side by side for a comparison, a before-and-after pair, or a dozen photos in a grid.

## How to use

1. Add the pictures by dragging them in, browsing for them, or pasting them one at a time. Up to 30 can be joined.
2. Arrange them under **Order** with the drag handle, **Move up** and **Move down**, or **Reverse order**. With the handle focused, the arrow keys move a row too.
3. Pick a **Layout**, and for a grid the number of **Columns**.
4. Choose how sizes match, the **Alignment**, the **Spacing** and the **Background**, and cap the **Longest side** if the result is for social media.
5. Watch the size readout, choose PNG or JPEG, and press **Download combined image**.

## How it works

The tool combines images by scaling each one to a shared height (side by side) or width (stacked and grid), placing them in order on a single `<canvas>` with the chosen gaps, and encoding that canvas as one file.

Layout happens at full resolution first. For a horizontal strip the target height is the shortest or tallest image's height, every image is scaled to it, and the x positions are running totals of the widths plus the spacing. A grid takes the widest image in each column and the tallest in each row as cell sizes. Edges are rounded to whole pixels where neighbours meet, so no hairline of background shows between two images that should touch. Only then is the limit applied: if the result is wider or taller than 16,384 pixels, over 100 megapixels, or over your **Longest side**, everything is scaled by one factor.

When you save, the originals are decoded one at a time, with their EXIF orientation applied, drawn into place and released, so memory holds the output canvas plus a single photo.

Worked example: a 4032 × 3024 landscape, a 3024 × 4032 portrait and a 1080 × 1080 square, side by side with 20 px spacing.

| Image | Shortest height (1080 tall) | Tallest height (4032 tall) |
|---|---|---|
| Landscape 4032 × 3024 | 1440 × 1080 | 5376 × 4032 |
| Portrait 3024 × 4032 | 810 × 1080 | 3024 × 4032 |
| Square 1080 × 1080 | 1080 × 1080 | 4032 × 4032 |
| Result with two 20 px gaps | 3370 × 1080 | 12,472 × 4032 |

The landscape's width follows from 4032 × 1080 ÷ 3024 = 1440. The tallest-height strip is 50.3 megapixels, within the limit, but the square has been enlarged almost fourfold and will look soft.

## Use cases & limitations

People join two phone screenshots to show a bug next to the fix, line up product shots of different sizes for a listing, stack a long chat into one image, or build a 3 × 3 grid of holiday photos. For a neater join, trim stray edges off each picture first with the [image cropper](/tools/image-cropper/), and shrink a very large result afterwards with the [image resizer](/tools/image-resizer/).

Limitations: this is a fixed-layout joiner, not a free-form collage editor, so images cannot overlap, be rotated individually or have rounded corners. Grid cells follow the largest image in each row and column, so mixed shapes leave background around smaller photos; match widths first for a tidier grid. Animated GIFs contribute their first frame only, and a JPEG result cannot keep a transparent background.

## Privacy note

Every image is decoded, laid out and encoded inside this browser tab, and the thumbnails in the list are local object URLs. Nothing is uploaded, and because the result is a fresh canvas, EXIF details such as GPS location from the originals are not carried into it.
