---
name: Dead Pixel Test
title: "Dead Pixel Test: Check Your Screen for Bad Pixels | PrivacyKit"
description: "Full-screen dead pixel test in your browser: cycle black, white, red, green, blue and grey to find dead, stuck or hot pixels, with an opt-in stuck pixel exerciser."
category: device
keywords:
  - dead pixel test
  - dead pixel checker
  - stuck pixel test
  - stuck pixel fixer
  - monitor pixel test
  - screen test colours
  - hot pixel test
  - check new monitor for dead pixels
  - lcd pixel test
icon: grid-dots
related:
  - screen-resolution
  - refresh-rate-test
  - keyboard-tester
  - click-speed-test
  - what-is-my-browser
  - webcam-test
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I check my screen for dead pixels?"
    a: >-
      To check a screen for dead pixels, wipe it clean, press **Start
      full-screen test** and look over each solid colour from your normal
      viewing distance, one area at a time. A dead pixel shows as a black dot
      that is easiest to see on white; a stuck pixel is a red, green or blue
      dot that stands out on black. Seven colours take under a minute, and a
      defect stays in exactly the same place on every one of them.
  - q: "What is the difference between a dead pixel and a stuck pixel?"
    a: >-
      A dead pixel never lights, so it is black on every colour, while a
      stuck pixel has one or two of its red, green and blue subpixels
      permanently on. A stuck green subpixel looks green on black, yellow on
      red and cyan on blue, and vanishes on white. A hot pixel is the third
      kind: all three subpixels stuck on, so it is a white dot that shows
      best on black.
  - q: "Can a stuck pixel be fixed?"
    a: >-
      A stuck pixel can sometimes be revived, while a dead pixel almost never
      can. Rapidly cycling the colour under the faulty spot, which is what
      the exerciser here does, occasionally frees a liquid crystal cell that
      is stuck, typically after 5 to 20 minutes; success is anecdotal rather
      than guaranteed. Pressing on the panel is riskier and can create new
      defects, so if the screen is under warranty, use that first.
  - q: "Is the stuck pixel exerciser safe?"
    a: >-
      The stuck pixel exerciser is harmless to the screen but the flashing is
      a real risk for people with photosensitive epilepsy, which is why it is
      off by default and sits behind a warning and a tick box. It flashes
      only a square of 30 to 100 pixels that you place yourself, stops after
      the time you choose, and pauses when you switch tabs. Look away while
      it runs.
  - q: "How many dead pixels are acceptable on a new monitor?"
    a: >-
      The number of dead pixels a maker accepts depends on its pixel policy,
      and many still follow Class II of the withdrawn
      [ISO 13406-2](https://www.iso.org/standard/25670.html) standard:
      up to 2 always-on, 2 always-off and 5 faulty subpixels per million
      pixels. A 1920 × 1080 screen has 2.07 million pixels, so up to 4 bright
      and 4 dark pixels would pass. Several brands and retailers promise zero
      bright pixels, so read the policy before you buy.
  - q: "Is it a dead pixel or just dust?"
    a: >-
      A dead pixel stays at exactly the same spot on every colour and is a
      perfectly sharp square under a magnifier, while dust on the surface
      moves or disappears when you wipe it. A soft, blurry spot larger than
      one pixel that is brighter or darker on every colour is usually dust or
      a mark inside the backlight layers, which a pixel exerciser cannot help.
  - q: "Why doesn't the test go full screen on my iPhone?"
    a: >-
      The test can't go full screen on an iPhone because Safari on iPhone
      only allows video elements to enter full screen. The colour fills the
      browser window instead. Rotate to landscape and scroll so the toolbars
      shrink, then look at the edges separately, since the status bar and
      home indicator cover a strip at the top and bottom.
---

A dead pixel test fills your whole screen with one flat colour at a time, so a single pixel that is off, stuck on a colour or lit white has nothing to hide behind. Run it on a new monitor, phone or laptop while the return window is still open.

## How to use

1. Clean the screen with a dry microfibre cloth so dust is not mistaken for a fault.
2. Press **Start full-screen test**, or start on a particular colour with its button. Pick any shade under **Custom colour** to add it as the seventh step.
3. Click, tap or press Space for the next colour, the Left arrow to go back, or a number from 1 to 7 to jump. Scan each colour in sections, including the corners.
4. Press Esc (or tap **Exit** in the bar that appears with each colour) to leave.
5. Found a coloured dot? Open **Stuck pixel exerciser**, read the warning, tick the box, place the square over the dot and press **Start flashing**.

## How it works

The test uses the browser's Fullscreen API to make one page element cover the entire display, then paints that element with a pure colour. `requestFullscreen()` is called on the test surface from your click; where it is refused, as on iPhone Safari, the surface becomes a fixed layer covering the browser window. The pointer hides after 1.5 seconds without movement, and the colour name fades out so nothing sits on top of the pixels you are inspecting.

Each colour isolates particular subpixels. Black (0, 0, 0) turns every subpixel off, so any light at all is a fault; white (255, 255, 255) turns them all on, exposing pixels that cannot light. Pure red, green and blue drive one subpixel each. Take a 27-inch QHD monitor: 2560 × 1440 is 3,686,400 pixels, and with three subpixels each that is 11,059,200 tiny cells to check. If the green cell of one pixel is stuck on, the colours give it away like this:

| Background | What a stuck green subpixel looks like |
|---|---|
| Black | Green dot |
| Red | Yellow dot (red plus green) |
| Blue | Cyan dot (blue plus green) |
| Green or white | Invisible |

The exerciser changes the colour of the square on every animation frame, cycling red, green, blue, white and black, so on a 60 Hz display each colour returns 12 times a second. The idea is that rapidly switching the cell's drive voltage can free a liquid crystal that has stopped twisting.

## Use cases & limitations

Use it on delivery day for a new monitor, TV-as-monitor, laptop or phone, before buying second-hand, or when a mark appears on a screen you have had for years. Pair it with a check of the [screen resolution](/tools/screen-resolution/) to confirm the display is running at its native size, since a scaled image blurs single pixels.

Limits worth knowing: the exerciser cannot fix a dead pixel (usually a broken transistor) or pressure damage, and results on stuck pixels vary. Very small defects on 4K panels may need a magnifier to see. On OLED screens a stuck subpixel is rare; uneven patches there are more often burn-in, which shows best on mid grey.

## Privacy note

Nothing here involves your data: the page only paints colours, and no image of your screen is read or captured. Your custom colour and settings live in the page until you leave.
