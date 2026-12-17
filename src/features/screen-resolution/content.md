---
name: What Is My Screen Resolution
title: "What Is My Screen Resolution? Size, Scaling & HDR | PrivacyKit"
description: "What is my screen resolution? See your display's physical pixels, scaling, viewport, aspect ratio, colour depth and HDR support, read live by your own browser."
category: device
keywords:
  - what is my screen resolution
  - screen resolution
  - my screen size
  - check screen resolution
  - monitor resolution
  - device pixel ratio
  - viewport size
  - display scaling
  - screen aspect ratio
  - is my screen hdr
icon: aspect-ratio
related:
  - refresh-rate-test
  - dead-pixel-test
  - what-is-my-browser
  - keyboard-tester
  - click-speed-test
  - browser-fingerprint
  - webcam-test
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "What is my screen resolution?"
    a: >-
      Your screen resolution is the large figure at the top of this page,
      given in physical pixels such as 1920 × 1080 or 2560 × 1440. It is
      worked out as the screen size your browser reports multiplied by the
      device pixel ratio. The stats beneath show the smaller CSS-pixel size
      that websites lay pages out in, the live size of this browser window
      and the space left after the taskbar or Dock.
  - q: "Why does my 1920 × 1080 screen show as 1536 × 864?"
    a: >-
      A 1920 × 1080 screen shows as 1536 × 864 when Windows display scaling
      is set to 125%, because 1920 ÷ 1.25 = 1536 and 1080 ÷ 1.25 = 864. The
      operating system draws everything 25% larger so text stays readable,
      and websites receive the scaled size in CSS pixels. This page
      multiplies back by the device pixel ratio of 1.25 to recover the real
      1920 × 1080, which is why both numbers appear.
  - q: "What is device pixel ratio?"
    a: >-
      Device pixel ratio (DPR) is the number of physical screen pixels used
      for each CSS pixel along one side. A ratio of 2, standard on Retina
      Macs and most phones, means one CSS pixel is drawn with a 2 × 2 block
      of 4 real pixels. Browser zoom changes it in Chrome, Edge and Firefox:
      zooming to 150% on a 100% screen reports a DPR of 1.5.
  - q: "What is the difference between screen resolution and viewport size?"
    a: >-
      Screen resolution is the size of the whole display, while the viewport
      is the part of the browser window a page can draw in. The viewport is
      smaller because of the address bar, tabs, scrollbars and any window
      that isn't maximised, and it changes as you resize. Responsive designs
      react to the viewport, so it is the figure web developers usually
      need; the **Viewport (live)** stat updates as you drag the window.
  - q: "Is 1440p the same as 2K?"
    a: >-
      1440p is not strictly 2K, although shops often sell it that way. 2K
      properly means the cinema format of 2048 × 1080, close to Full HD.
      2560 × 1440 is QHD, which has 3,686,400 pixels, 1.78 times as many as
      1080p, and 4K UHD at 3840 × 2160 has exactly four times the pixels of
      1080p. The table on this page lists the common names alongside their
      sizes.
  - q: "Does my screen support HDR?"
    a: >-
      Your screen supports HDR in the browser if the **HDR (dynamic-range)**
      row says High. That comes from the `dynamic-range: high` media query,
      which is true only when the display can show high dynamic range and
      the system has HDR turned on. A capable monitor still reads Standard
      if Windows HDR is switched off in Settings > System > Display, so turn
      that on first and press reload.
  - q: "How can I check my refresh rate here?"
    a: >-
      The refresh rate row gives a 1-second estimate made by timing the
      browser's animation frames, snapped to a common rate such as 60, 120 or
      144 Hz. Press **Re-check refresh** after moving the window to another
      monitor. For a longer measurement with jitter, dropped frames and a
      motion test, use the [refresh rate test](/tools/refresh-rate-test/).
---

The question "what is my screen resolution" has two honest answers, and this page shows both: the physical pixels your display actually has, and the smaller size in CSS pixels that websites see once the operating system has scaled things up.

## How to use

1. Read the large figure at the top. That is the resolution in physical pixels, the number on a monitor's spec sheet when your display runs at its native mode.
2. Check the stats underneath. **Screen size (CSS pixels)** is what web pages work with, **Device pixel ratio** is the scaling between the two, and **Viewport (live)** follows your browser window as you resize it.
3. Scan **Display details** for the common name of your resolution, the colour gamut, HDR support, a quick refresh rate estimate and whether your desktop spans more than one screen.
4. Press **Copy report** to put everything, plus your browser's user agent, on the clipboard for a support ticket or a forum post.

## How it works

This page reads the screen dimensions and pixel ratio that your browser exposes to JavaScript, then multiplies them to recover physical pixels. `screen.width` and `screen.height` give the display size in CSS pixels; `window.devicePixelRatio` says how many real pixels stand behind each one; `screen.availWidth` and `availHeight` subtract the taskbar or Dock; and `innerWidth` and `innerHeight` give the viewport.

Take a Windows laptop with a 1920 × 1080 panel set to 125% scaling. The browser reports a screen of 1536 × 864 and a pixel ratio of 1.25. Multiplying gives 1536 × 1.25 = 1920 and 864 × 1.25 = 1080, the panel's native size. Dividing both sides by their greatest common divisor, 120, gives the 16:9 aspect ratio. With a 40-pixel taskbar the available area reads 1536 × 824. When fractional scaling leaves a rounding error (2560 ÷ 1.5 is 1706.67, which the browser reports as 1707), the result snaps to the nearest well-known panel size within a pixel or two.

Colour and HDR support come from [CSS Media Queries Level 5](https://www.w3.org/TR/mediaqueries-5/) features evaluated with `matchMedia()`: `color-gamut` reports sRGB, P3 or Rec. 2020, `dynamic-range` and `video-dynamic-range` report standard or high, and `update` describes how fast the screen can change. The refresh estimate times one second of `requestAnimationFrame` callbacks and takes the median gap.

| Name | Pixels | Aspect ratio |
|---|---|---|
| HD (720p) | 1280 × 720 | 16:9 |
| HD (WXGA) | 1366 × 768 | about 16:9 |
| Full HD (1080p) | 1920 × 1080 | 16:9 |
| WUXGA | 1920 × 1200 | 16:10 |
| QHD (1440p) | 2560 × 1440 | 16:9 |
| UWQHD (ultrawide) | 3440 × 1440 | 21:9 (43:18) |
| 4K UHD | 3840 × 2160 | 16:9 |
| 5K | 5120 × 2880 | 16:9 |

## Use cases & limitations

Typical moments for this check: confirming a new monitor runs at its native resolution rather than a blurry fallback, finding the right wallpaper size, telling a web developer which viewport a layout broke at, or working out whether a laptop is scaled. Developers also use it to test breakpoints by dragging the window and watching the viewport figure.

There are limits to what a browser can see. On a Mac set to a "More Space" or "Larger Text" mode, the figure is the size macOS renders at, not the panel's native grid: a MacBook Air 13-inch in its default mode reports 2940 × 1912 against a 2560 × 1664 panel. Safari does not include page zoom in the pixel ratio, while Chrome and Firefox do. Some privacy modes, such as Firefox's resistFingerprinting and Tor Browser, deliberately report a rounded window size instead of the real screen; the [browser fingerprint viewer](/tools/browser-fingerprint/) shows why screen size is worth hiding.

## Privacy note

Every value here is read by this page from your own browser and stays in the tab. Nothing is sent or stored; the report is built only when you press Copy and goes no further than your clipboard.
