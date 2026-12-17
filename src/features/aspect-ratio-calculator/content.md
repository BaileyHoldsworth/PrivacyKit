---
name: Aspect Ratio Calculator
title: "Aspect Ratio Calculator: Width, Height & 16:9 | PrivacyKit"
description: Aspect ratio calculator that turns any width and height into a simplified ratio like 16:9, and finds the missing width or height for a locked ratio, in your browser.
category: math
keywords:
  - aspect ratio calculator
  - aspect ratio
  - 16:9 calculator
  - resolution calculator
  - image ratio calculator
  - video aspect ratio
  - pixel aspect ratio
  - resize keep aspect ratio
  - 4:3 calculator
  - screen ratio
  - what aspect ratio is 1920x1080
icon: aspect-ratio
related:
  - image-resizer
  - image-cropper
  - percentage-calculator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "What is the aspect ratio of 1920x1080?"
    a: >-
      The aspect ratio of 1920×1080 is 16:9, because both sides divide by
      their greatest common divisor, 120, to give 16 and 9. As a decimal that
      is 1.78:1. The same 16:9 shape covers 1280×720, 2560×1440 and
      3840×2160 (4K UHD), so video made at one of these sizes scales to the
      others without black bars or stretching.
  - q: "How do I calculate an aspect ratio?"
    a: >-
      An aspect ratio is calculated by dividing the width and the height by
      their greatest common divisor. For 1440×1080 the divisor is 360, so the
      ratio is 4:3. If you would rather have a single number, divide width by
      height instead: 1440 ÷ 1080 = 1.33, written 1.33:1. The calculator
      shows both forms and the divisor it used.
  - q: "How do I resize an image and keep the aspect ratio?"
    a: >-
      Keeping the aspect ratio means multiplying the new width by the
      original height and dividing by the original width. A 4000×3000 photo
      scaled to 1200 pixels wide becomes 1200 × 3000 ÷ 4000 = 900 pixels
      high. Click **Resize with this ratio** to carry a ratio down to the
      resize panel, then type the width or height you need.
  - q: "Is a 21:9 ultrawide monitor actually 21:9?"
    a: >-
      A "21:9" ultrawide monitor is not exactly 21:9; the name is a
      marketing round-off. A 2560×1080 panel is 64:27 (2.37:1) and a
      3440×1440 panel is 43:18 (2.39:1), while a true 21:9 would be 2.33:1.
      Enter either resolution above and the calculator names it as an
      ultrawide ratio rather than pretending it is 21:9 exactly.
  - q: "What aspect ratio is used for TikTok, Reels and Shorts?"
    a: >-
      Vertical video for TikTok, Instagram Reels and YouTube Shorts uses a
      9:16 aspect ratio, usually exported at 1080×1920. That is the 16:9
      landscape shape turned on its side. Portrait photos for social feeds
      commonly use 4:5 (1080×1350), and both ratios have a preset button in
      the resize panel.
  - q: "What is the difference between 16:9 and 16:10?"
    a: >-
      16:10 screens are slightly taller than 16:9 screens: 1.6:1 against
      1.78:1. A 1920×1200 laptop panel shows 1920×1080 video with 120 rows of
      black bar split above and below, but gives more vertical room for
      documents and code. The calculator reports 16:10 sizes in lowest terms
      as 8:5 and labels them with the familiar name.
  - q: "Why should video dimensions be even numbers?"
    a: >-
      Video dimensions should be even because the common 4:2:0 chroma
      subsampling used by [H.264](https://www.itu.int/rec/T-REC-H.264), HEVC and most web video stores colour at
      half the resolution in each direction, so each colour sample covers a
      2×2 block of pixels. Encoders such as x264 refuse odd widths or heights
      in that mode. Tick **Round to even numbers** and the solved side snaps
      to the nearest even pixel.
---

An aspect ratio calculator answers two everyday questions: what shape is this image or screen, and how big should the other side be if I change one? Enter a width and height to get the ratio in lowest terms, or lock a ratio such as 16:9 and type one side to get the other, with a scaled preview of the shape.

## How to use

1. Under **Find the ratio of a size**, type a width and a height. The simplified ratio, its decimal form and the familiar name (for example 16:10 for 8:5) appear at once.
2. To scale to a different size at that shape, press **Resize with this ratio**, or pick a preset such as 4:3, 9:16 or 2.39:1.
3. In **Resize to an aspect ratio**, type either the width or the height. The other box, tinted blue, is calculated from the ratio.
4. Tick **Round to even numbers** for video exports, then **Copy** the new size.

## How it works

The aspect ratio calculator divides the width and the height by their greatest common divisor, which it finds with Euclid's algorithm: replace the larger number by the remainder of dividing it by the smaller, and repeat until the remainder is zero.

For a 2560×1600 laptop screen the steps run 2560 mod 1600 = 960, then 1600 mod 960 = 640, then 960 mod 640 = 320, then 640 mod 320 = 0. The last non-zero value, 320, is the divisor, so 2560 ÷ 320 = 8 and 1600 ÷ 320 = 5, giving 8:5, the ratio marketed as 16:10. Decimal inputs such as 1.85 by 1 are scaled to whole numbers first (185 by 100), giving 37:20.

Solving works in the other direction. With the ratio locked at 2.39:1 and a width of 3840, the height is 3840 × 1 ÷ 2.39 = 1,606.69 pixels, which rounds to 1607, or to 1606 when even numbers are required. Sizes that don't come out whole always involve rounding, so the working line shows the exact figure next to the rounded one.

Common ratios and the sizes you will meet them at:

| Ratio | Decimal | Common sizes | Typical use |
|---|---|---|---|
| 16:9 | 1.78 | 1280×720, 1920×1080, 2560×1440, 3840×2160 | HD and 4K video, TVs, most monitors |
| 4:3 | 1.33 | 640×480, 1024×768, 1600×1200, 2048×1536 | older TVs, iPads, many compact cameras |
| 3:2 | 1.5 | 1080×720, 3000×2000, 6000×4000 | 35 mm film, most DSLR and mirrorless photos |
| 16:10 | 1.6 | 1280×800, 1920×1200, 2560×1600 | laptops and productivity monitors |
| 21:9 | 2.37–2.39 | 2560×1080, 3440×1440 | ultrawide monitors |
| 1:1 | 1 | 1080×1080 | square social posts, profile pictures |
| 4:5 | 0.8 | 1080×1350 | portrait social feed photos |
| 9:16 | 0.56 | 1080×1920 | TikTok, Reels, Shorts, Stories |
| 1.85:1 | 1.85 | 1998×1080, 3996×2160 | cinema "flat" releases |
| 2.39:1 | 2.39 | 2048×858, 4096×1716 | cinema "scope" (anamorphic) releases |

## Use cases & limitations

Video editors check export sizes, web developers set `aspect-ratio` boxes and responsive image dimensions, photographers plan print crops, and anyone buying a monitor compares shapes. To change the pixels of an actual file at the size you worked out, the [image resizer](/tools/image-resizer/) does that, and the [image cropper](/tools/image-cropper/) trims a photo to a chosen ratio.

The calculator assumes square pixels, which is true for almost all modern screens, cameras and web images; older anamorphic video formats such as 720×576 DVD stored non-square pixels, so their frame size and display shape differ. Inputs with more than six decimal places are rounded before simplifying, so ratios like 1.3333333 come out in long terms; the "close to" note then names the standard ratio it approximates.
