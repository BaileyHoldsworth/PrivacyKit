---
name: Refresh Rate Test
title: "Refresh Rate Test: What Hz Is My Monitor? | PrivacyKit"
description: "Refresh rate test that times your browser's frames to show your monitor's Hz (60, 120, 144, 240 and more), with jitter, dropped frames and a motion test."
category: device
keywords:
  - refresh rate test
  - what hz is my monitor
  - monitor refresh rate test
  - hz test
  - 144hz test
  - check refresh rate
  - fps test monitor
  - frame skipping test
  - screen refresh rate
icon: activity-heartbeat
related:
  - screen-resolution
  - dead-pixel-test
  - click-speed-test
  - keyboard-tester
  - what-is-my-browser
  - webcam-test
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I check my monitor's refresh rate?"
    a: >-
      To check a monitor's refresh rate, open this page, keep the tab in
      front and wait about 5 seconds: the large figure is the rate your
      browser is actually drawing at, snapped to the nearest standard value
      such as 60, 144 or 240 Hz. To see or change the configured rate, use
      Settings > System > Display > Advanced display on Windows, or System
      Settings > Displays on a Mac.
  - q: "Why does the test show 60 Hz on my 144 Hz monitor?"
    a: >-
      A 144 Hz monitor most often shows 60 Hz because the operating system is
      still set to 60 Hz, which is the default on many new setups. Other
      causes are a cable or port without the bandwidth (an older HDMI port
      may top out at 60 Hz at 1440p), the browser window sitting on a
      different 60 Hz monitor, or Safari, which has historically limited page
      animation to 60 frames per second even on 120 Hz ProMotion screens.
  - q: "Why is my refresh rate showing 30 Hz?"
    a: >-
      A reading of 30 Hz almost always means a power-saving mode is
      throttling animation, not that the screen runs at 30 Hz. Chrome's
      Energy Saver and Low Power Mode on iPhones and iPads both cap page
      animation at about 30 frames per second. Plug in the charger or turn
      the mode off, then press **Measure again**.
  - q: "What are dropped frames?"
    a: >-
      Dropped frames are refreshes the browser missed, so the gap before the
      next frame was two or more frame times long. This test counts any gap
      longer than 1.5 times the median as late and adds one dropped frame
      per refresh it spanned: a 50 ms gap on a 60 Hz screen counts as 2.
      A handful in 5 seconds is normal; dozens point to a busy CPU or GPU.
  - q: "Is an online refresh rate test accurate?"
    a: >-
      An online refresh rate test is accurate to a fraction of a hertz for
      the rate the browser is drawing at, because it averages hundreds of
      frame timestamps with sub-millisecond resolution. What it cannot see
      is a monitor running faster than the browser draws, for example a
      240 Hz panel throttled by a power setting, so treat the result as the
      rate this browser gets on this screen right now.
  - q: "What refresh rate is good for gaming?"
    a: >-
      A good refresh rate for gaming is 144 Hz or more, which gives a new
      frame every 6.94 ms against 16.67 ms at 60 Hz and makes motion visibly
      smoother. Competitive players often choose 240 or 360 Hz. The benefit
      only appears if the graphics card can render that many frames per
      second; the motion test here shows the gap between your rate and half
      of it.
  - q: "Can a website change my monitor's refresh rate?"
    a: >-
      A website cannot change a monitor's refresh rate; it can only observe
      how often the browser draws. Changing the rate needs the operating
      system's display settings or the graphics driver's control panel. This
      page reads frame timings and draws two blocks, nothing more.
---

This refresh rate test shows how many times per second your screen is redrawn, measured from the browser's own frame timing rather than taken from a settings panel, so you see the rate that web pages and browser games really get.

## How to use

1. Leave the tab in front. The first measurement starts by itself about half a second after the page loads and takes 5 seconds; avoid scrolling or moving windows while it runs.
2. Read the large figure, then the line below it for the exact measured value and frame count.
3. Check **Dropped frames** and **Jitter**. Steady hardware usually shows a jitter well under half a millisecond and only a few dropped frames.
4. Point at the histogram columns (or tap them) for the count in each frame-time band, or open the table view. Orange columns are late frames.
5. Press **Start motion test** to compare a block moving every frame with one moving every second frame. Change **Measure for** and press **Measure again** after switching monitors or settings.

## How it works

The refresh rate test counts how often the browser runs `requestAnimationFrame` callbacks, which the [HTML standard](https://html.spec.whatwg.org/multipage/imagebitmap-and-animations.html#animation-frames) ties to the display's update cycle, so one callback arrives per refresh. Each callback receives a high-resolution timestamp. The page stores every timestamp for the chosen duration, subtracts neighbours to get frame intervals, and takes the median interval, which ignores the occasional hiccup that would skew an average.

A worked example: 5 seconds on a 144 Hz monitor produce 716 intervals with a median of 6.944 ms. 1000 ÷ 6.944 = 144.0, within 3% of 144, so the headline reads 144 Hz. Three intervals come out at 13.9 ms (one missed refresh each) and one at 20.8 ms (two missed), so dropped frames are 3 + 2 = 5 and the late share is 4 ÷ 716 = 0.56%. Jitter is the standard deviation of all the intervals. The histogram sorts intervals into bands sized to the median, here 1 ms wide.

| Refresh rate | Time per frame |
|---|---|
| 30 Hz | 33.33 ms |
| 60 Hz | 16.67 ms |
| 75 Hz | 13.33 ms |
| 90 Hz | 11.11 ms |
| 120 Hz | 8.33 ms |
| 144 Hz | 6.94 ms |
| 165 Hz | 6.06 ms |
| 240 Hz | 4.17 ms |
| 360 Hz | 2.78 ms |

## Use cases & limitations

The common reason to run this is a new high-refresh monitor that doesn't feel smooth: the answer is usually that the system is still set to 60 Hz. It also confirms a laptop's 120 Hz mode after a driver update, shows whether a cable or dock is holding a display back, and gives developers a quick read on frame pacing. Pair it with the [screen resolution](/tools/screen-resolution/) check to confirm the size and scaling at the same time.

The reading depends on conditions as much as on hardware. Battery saver and energy modes cap animation at around 30 frames per second, and background tabs get no frames at all, which is why the test stops if you switch away. With two monitors at different rates, some browser and system combinations time frames from the primary display, so a window on a 144 Hz second screen may read 60; move the window, measure again, and compare. Variable refresh (G-Sync, FreeSync, ProMotion) lets the rate float, so an unusual figure there is expected rather than a fault.

## Privacy note

The timestamps exist only in this tab's memory while the page is open, and nothing is sent or saved.
