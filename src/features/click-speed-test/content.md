---
name: Click Speed Test
title: "Click Speed Test: CPS Test for 1 to 60 Seconds | PrivacyKit"
description: "Click speed test with 1, 5, 10, 30 and 60 second modes: get your clicks per second, a rating and your best score, plus a mouse button and double-click check."
category: device
keywords:
  - click speed test
  - cps test
  - clicks per second
  - click test
  - cps checker
  - 10 second click test
  - mouse click test
  - double click test
  - jitter click test
  - mouse button test
icon: hand-click
related:
  - keyboard-tester
  - refresh-rate-test
  - dead-pixel-test
  - screen-resolution
  - what-is-my-browser
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "What is a good score on a click speed test?"
    a: >-
      A good score on a click speed test is about 6 to 8 clicks per second (CPS) with
      ordinary clicking, and most people score between 5 and 7. Jitter
      clicking, where you tense the forearm so the finger vibrates, reaches
      roughly 10 to 14 CPS. Butterfly clicking with two fingers on one button
      often passes 15, and drag clicking can register 25 or more on mice
      whose switches allow it.
  - q: "How is CPS calculated?"
    a: >-
      CPS is the number of clicks divided by the length of the test in
      seconds, so 38 clicks in a 5 second test is 7.6 CPS. The timer starts
      with your first click and stops exactly when the chosen time runs out;
      clicks after that are ignored. Dividing by the full length rather than
      the time to your last click keeps a fast start from inflating the
      score.
  - q: "Which test length should I use?"
    a: >-
      The 5 or 10 second test gives the fairest CPS figure for comparing
      with friends, because it is long enough to smooth out a lucky burst and
      short enough that your hand doesn't tire. The 1 second test rewards a
      single burst, while 30 and 60 seconds measure endurance, where speed
      usually fades. Each length keeps its own best score.
  - q: "How do I check if my mouse is double-clicking by itself?"
    a: >-
      To check whether a mouse double-clicks by itself, click slowly and
      deliberately inside the **Mouse button check** box. If the left button
      registers a new press within 35 ms of being released, a warning
      appears, because a finger needs about 50 ms to lift and press again.
      That pattern, called chatter, usually means a worn switch.
  - q: "Why don't my mouse's side buttons register?"
    a: >-
      Side buttons register only when the browser passes them to the page.
      Chromium browsers report them as buttons 3 and 4, and this page blocks
      their back and forward action inside the check box. Some browsers act
      on them before a page can, and many mice remap side buttons in vendor
      software; if the page jumps back a step, the button works.
  - q: "Do Space presses count towards my CPS?"
    a: >-
      Space presses don't count towards your clicks-per-second score; they are
      tallied separately so keyboard runs and mouse runs are never mixed. A
      run made only with Space gets its own presses-per-second result and
      its own best, and a run that mixes both reports the clicks as CPS and
      notes the key presses alongside.
---

A click speed test measures how many times you can click in a fixed time, reported as clicks per second (CPS). Choose a length from 1 to 60 seconds, click the big box as fast as you can, and the score, a rating and your best for that length appear the moment time runs out.

## How to use

1. Pick a test length. **5 seconds** is selected to start with; 10 seconds is the other common benchmark.
2. Click inside the large box. The first click starts the timer, and the box shows your running count and the time left.
3. Keep clicking until the timer hits zero. The result line gives your CPS, a rating, and whether you beat your best for that length.
4. Wait a moment, then click again to retry. **Reset run** abandons a run in progress and **Clear best scores** wipes the saved bests.
5. Underneath, use the **Mouse button check** to confirm every button, the wheel and double-clicking work.

## How it works

The click speed test counts `pointerdown` events on the target and divides the total by the test length. A pointer event fires the instant the button goes down, before any `click`, so nothing waits for you to release, and touch and pen taps arrive the same way. For a mouse only the primary button counts; touch counts every finger that lands.

The first press records a start time from `performance.now()` and sets a timer for exactly the chosen length. Presses after the deadline are ignored and the target ignores input for 0.9 seconds, so a last flurry doesn't start a fresh run by accident. Worked example: in a 10 second run, 71 clicks land before the deadline. 71 ÷ 10 = 7.1 CPS, which rates as Quick. Had the same 71 clicks taken 11 seconds, the extra second would not count.

| CPS | Rating | Typical technique |
|---|---|---|
| Under 4 | Relaxed | Casual clicking |
| 4 to 6 | Average | Normal clicking |
| 6 to 8 | Quick | Fast normal clicking |
| 8 to 10 | Fast | Fast clicking or light jitter |
| 10 to 13 | Very fast | Jitter clicking |
| 13 and above | Exceptional | Butterfly or drag clicking |

The button check listens for `mousedown` and `mouseup` because they fire separately for each button, even with two held together. Button numbers 0 to 4 map to left, middle, right, back and forward. `dblclick` counts double-clicks, a left press arriving within 35 ms of the previous release flags possible chatter, and `wheel` events report the direction and size of each scroll step.

## Use cases & limitations

Gamers use it to practise for titles where click speed matters, such as Minecraft PvP, and to compare jitter and butterfly technique. It is also a quick health check for a mouse: a button that misses clicks, a wheel that scrolls the wrong way, or a left switch that double-clicks. The [keyboard tester](/tools/keyboard-tester/) does the same for keys.

The page counts what the browser receives. A mouse with a long debounce setting can drop very fast clicks, wireless lag doesn't change the count but can make clicks feel late, and an auto-clicker looks the same as a human. Very high counts can strain the hand and wrist, so take breaks between runs.

## Privacy note

Best scores are stored in this browser's local storage under one key, on this device only; nothing is sent anywhere, and Clear best scores deletes them.
