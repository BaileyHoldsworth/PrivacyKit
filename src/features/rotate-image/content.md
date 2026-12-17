---
name: Rotate Image
title: "Rotate Image Online: Any Angle, Flip & Batch | PrivacyKit"
description: Rotate an image 90°, 180° or by any angle, flip it, or straighten a tilted photo in your browser. Batch rotate up to 30 pictures and save them as one ZIP.
category: images
keywords:
  - rotate image
  - rotate picture
  - rotate photo online
  - flip image
  - mirror image
  - rotate image 90 degrees
  - straighten photo
  - rotate jpg
  - rotate png
  - batch rotate images
  - image rotator
icon: rotate-clockwise
related:
  - image-cropper
  - image-resizer
  - image-converter
  - image-compressor
  - exif-remover
  - exif-viewer
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I rotate an image 90 degrees?"
    a: >-
      Open the image and press **Rotate right 90°** for a clockwise quarter
      turn or **Rotate left 90°** for anticlockwise, then **Download rotated
      image**. Width and height swap, so a 4000 × 3000 landscape becomes a
      3000 × 4000 portrait. Quarter turns move every pixel to a new spot
      without blending any of them, so a PNG saved this way holds exactly the
      original colours.
  - q: "Does rotating a JPEG reduce its quality?"
    a: >-
      Rotating a JPEG costs a little quality, because the turned picture has
      to be encoded as a new JPEG. At the default quality of 0.92 the difference is very hard to see, and
      you can raise the slider to 1.00 to shrink it further. Desktop programs
      such as jpegtran can turn a JPEG by 90° with no re-encoding at all by
      shuffling its compressed 8 × 8 blocks; a browser canvas has no access to
      those blocks, so it cannot. If you need zero loss, choose **PNG** under
      **Save as**: the file gets larger, but nothing is recompressed.
  - q: "How do I rotate a picture by a custom angle, like 15 degrees?"
    a: >-
      Type 15 into **Exact angle** (or drag the **Angle** slider) and the
      preview turns 15° clockwise; type -15 to go the other way. Decimals work,
      so 1.5 or -0.7 can level a slightly crooked horizon. Because a tilted
      rectangle no longer fills a rectangle, choose what happens to the
      corners: expand the canvas and fill them with transparency or a colour,
      or crop to the largest frame that has no empty corners.
  - q: "How do I flip or mirror an image?"
    a: >-
      Press **Flip horizontal** to mirror it left to right, which turns text
      back the right way in a front-camera selfie, or **Flip vertical** to
      turn it upside down as a reflection. Flips combine with any rotation and
      both apply to what you see in the preview, so flipping after a 90° turn
      still mirrors the picture across the screen. Press **Reset** to undo
      every turn and flip at once.
  - q: "Why does my photo appear sideways in some apps but not others?"
    a: >-
      Phone cameras often save the pixels in landscape and attach an EXIF
      orientation value telling viewers to turn the picture. Apps that read
      that value show it upright; older ones and some upload forms ignore it
      and show the raw, sideways pixels. This tool applies the orientation
      value when it opens the file, then writes the result with the turn baked
      into the pixels and no orientation value left, so every app agrees.
  - q: "Can I rotate several images at once?"
    a: >-
      Yes, this tool rotates up to 30 images at once: drop them together and
      every one gets the same turn, flip, corner fill and format. **Preview** in the list switches which one
      the large preview shows, each row has its own **Download**, and
      **Download all as ZIP** saves the whole batch as rotated-images.zip.
      Images are processed one at a time while the ZIP is built, so memory use
      stays close to that of the largest single photo.
  - q: "Does rotating an image remove its EXIF or GPS data?"
    a: >-
      Rotating an image here does strip its EXIF and GPS data, as a side
      effect. The rotated picture is painted onto a fresh
      canvas and encoded from there, and a canvas carries pixels only, so
      camera details and location tags from the original are not copied into
      the new file. If removing that data is your actual aim, the
      [EXIF remover](/tools/exif-remover/) is built for it and checks its own
      output.
---

This rotate image tool turns pictures by a quarter turn, a half turn or any angle you type, and the tilt, flip and corner fill you choose apply to every file in the batch.

## How to use

1. Add pictures by dropping them on the box, choosing them from your files, or pasting a screenshot with <kbd>Ctrl</kbd>+<kbd>V</kbd>. Up to 30 can share one batch.
2. Turn them a quarter or half turn with the three rotate buttons (left 90°, right 90°, 180°), or set **Exact angle** for anything in between. **Flip horizontal** and **Flip vertical** mirror the result.
3. For angles that are not a quarter turn, choose **Expand the canvas** or **Crop to fit**, then pick a transparent or solid **Corner fill**.
4. Leave **Save as** on the original format or switch to PNG, JPEG or WebP, and adjust quality for the lossy two.
5. Press **Download rotated image** for the previewed picture, the row's own **Download** for any other, or **Download all as ZIP**.

## How it works

The tool rotates an image by drawing it onto a fresh canvas through one rotation matrix built from cos θ and sin θ. Each file is first decoded with `createImageBitmap` and its EXIF orientation applied, so you start from the upright picture. Every combination of buttons collapses to one rule: mirror left to right or not, then turn clockwise by an angle. The canvas is sized for the result, its origin moved to the centre, and the bitmap drawn through that matrix in one pass. At 90°, 180° and 270° those values are exactly 0, 1 and −1, smoothing is switched off, and every source pixel lands on exactly one output pixel.

Other angles leave four triangular gaps. **Expand** grows the canvas to the tilted picture's bounding box: width = W·|cos θ| + H·|sin θ|, height = W·|sin θ| + H·|cos θ|. **Crop to fit** keeps the original shape and scales it by k = min(W ÷ (W·cos θ + H·sin θ), H ÷ (W·sin θ + H·cos θ)), the largest size whose corners stay inside the picture.

Worked example: an 8-megapixel phone shot of 3264 × 2448 pixels whose horizon drops 2.5° to the right, fixed by entering −2.5. With cos 2.5° = 0.99905 and sin 2.5° = 0.04362, the expanded canvas is 3264 × 0.99905 + 2448 × 0.04362 = 3367.7, so 3368 pixels wide, and 3264 × 0.04362 + 2448 × 0.99905 = 2588.04, rounded up to 2589 tall. For the crop, k = min(3264 ÷ 3367.7, 2448 ÷ 2588.0) = min(0.9692, 0.9459) = 0.9459, which saves a 3087 × 2315 frame at the original 4:3 shape with no empty corners.

Output sizes for a 4000 × 3000 photo:

| Rotation | Expand the canvas | Crop to fit |
|---|---|---|
| 90° either way | 3000 × 4000 | 3000 × 4000 |
| 180° | 4000 × 3000 | 4000 × 3000 |
| 3° | 4152 × 3206 | 3743 × 2807 |
| 10° | 4461 × 3650 | 3288 × 2466 |
| 45° | 4950 × 4950 | 2424 × 1818 |

## Use cases & limitations

Common jobs: righting a scanned page that went in sideways, fixing a batch of portrait photos an old camera saved lying down, levelling a beach horizon by a degree or two, or mirroring a selfie so the lettering on a shirt reads properly. To trim the picture to a set ratio afterwards, use the [image cropper](/tools/image-cropper/); to shrink a large result, the [image resizer](/tools/image-resizer/).

Limitations: any angle other than a quarter turn resamples the picture, which softens fine detail very slightly, and crop to fit discards the edges, about 12% of the area at 3°. GIF, BMP and AVIF originals are saved as PNG, and an animated GIF keeps only its first frame. Very large results can exceed what a phone browser can encode; when that happens you get a message instead of a broken file.

## Privacy note

Decoding, turning and encoding all happen in this browser tab through `createImageBitmap` and `<canvas>`, and the ZIP is assembled in memory by the fflate library. No picture is sent anywhere, so once the page has loaded it works offline too.
