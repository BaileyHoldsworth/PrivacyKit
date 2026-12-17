---
name: Online Timer
title: "Online Timer: Set a Timer for 5, 10 or 30 Minutes | PrivacyKit"
description: Start an online timer in one click with presets from 1 to 60 minutes or any custom length, a loud alarm, +1 minute and full screen. Runs in your browser.
category: datetime
keywords:
  - online timer
  - set a timer for 5 minutes
  - countdown timer
  - timer with alarm
  - 10 minute timer
  - 25 minute timer
  - 1 minute timer
  - 30 minute timer
  - full screen timer
  - kitchen timer
  - pomodoro timer
icon: hourglass
related:
  - stopwatch
  - hours-calculator
  - discord-timestamp-generator
  - military-time-converter
  - date-calculator
  - timezone-converter
  - countdown-to-date
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I set a timer for 5 minutes?"
    a: >-
      To set a timer for 5 minutes, press the **5 min** preset: the
      countdown starts straight away and the alarm sounds at 00:00. You can
      also open `/tools/countdown-timer/?m=5`, which starts a five-minute
      timer as the page loads, and bookmark that address to reuse it.
  - q: "Does an online timer keep running in a background tab?"
    a: >-
      Yes, this online timer keeps exact time in a background tab, because
      it counts down to a fixed end moment instead of subtracting a second
      per tick. Browsers slow hidden tabs' timers, in Chrome to as little as
      one wake-up a minute, so the page also aims a single timeout at the
      end moment when you press Start. The alarm then fires within about a
      second of zero.
  - q: "Why didn't the timer make a sound?"
    a: >-
      A timer that stays silent usually wasn't allowed to play audio yet:
      browsers block sound on a page until you click, tap or press a key on
      it. Pressing a preset or Start counts, but a timer started from a link
      needs one tap anywhere on the page, and a note says so until it gets
      one. Also check the volume slider, a muted tab and the device volume;
      **Test sound** plays the alarm once.
  - q: "Can the timer alert me when I'm in another tab?"
    a: >-
      Yes, the timer can show a system notification when it finishes while
      the tab is hidden. Tick the notification box and the browser asks for
      permission once; nothing is requested before you tick it. The tab
      title also shows the time left, such as `04:59 | Timer`, and changes
      to "Time's up" at zero.
  - q: "How long does the alarm ring?"
    a: >-
      The alarm rings until you press **Stop alarm**, Escape or Space, with
      a 10-minute safety limit so a forgotten tab doesn't beep all
      afternoon. Untick **Keep ringing until I stop it** and the alarm plays
      three rounds instead, which lasts 3.4 seconds for the beeps and 7.2
      seconds for the chime.
  - q: "Can I make a link that starts a timer?"
    a: >-
      Yes, a timer link is the page address plus `h`, `m` or `s`:
      `?m=25` starts a 25-minute timer, `?h=1&m=30` a 90-minute one and
      `?s=45` a 45-second one. Decimals work, so `?m=1.5` means 90 seconds.
      The box under the timer always shows the link for the length that is
      set, ready to copy.
  - q: "How long is a Pomodoro timer?"
    a: >-
      A Pomodoro is 25 minutes of focused work followed by a 5-minute
      break, with a longer break of 15 to 30 minutes after every fourth
      round, as Francesco Cirillo described the technique in the late 1980s.
      The 25, 5, 15 and 30 minute presets cover each step, and each one
      starts with a single click or a bookmarked `?m=` link.
---

This online timer counts down from any length up to 99 hours 59 minutes 59 seconds and rings an alarm that the page synthesises on the spot, so it keeps working offline once loaded and never downloads a sound file.

## How to use

1. Press a preset (1, 3, 5, 10, 15, 25, 30 or 60 min) to start at once, or type hours, minutes and seconds under **Custom time** and press **Start**.
2. Pause and resume with the main button or Space. **+1 min** adds a minute at any point, including after the alarm, which makes it a snooze.
3. At zero the alarm rings, the numerals turn blue and the tab title reads "Time's up". **Stop alarm**, Escape or Space silences it, and **Restart** runs the same length again.
4. Under **Alarm**, pick a sound and volume, press **Test sound** to hear it, and tick the notification box if you will be working in another tab.
5. **Full screen** (or F) turns the countdown into a wall clock for a classroom, kitchen or meeting room.

## Start a timer from a link

Adding the length to the address starts the timer as soon as the page opens, which makes any duration bookmarkable:

| Link | Starts |
|---|---|
| `/tools/countdown-timer/?m=5` | 5 minutes |
| `/tools/countdown-timer/?m=10` | 10 minutes |
| `/tools/countdown-timer/?h=1&m=30` | 1 hour 30 minutes |
| `/tools/countdown-timer/?s=90` | 1 minute 30 seconds |
| `/tools/countdown-timer/?m=0.5` | 30 seconds |

Reloading while a linked timer runs carries on with it rather than starting over. Because no click has happened yet, the page asks for one tap before the alarm can make a sound.

## How it works

This timer stores the moment the countdown should end and displays the gap between that moment and now. Suppose you start a 10-minute timer when the page's monotonic clock reads 12,000 ms: the end is 612,000 ms. When the clock reads 247,350 ms, the gap is 364,650 ms, shown as 06:05. Seconds round up, so the display only reaches 00:00 at the true end. **+1 min** moves the end to 672,000 ms, and a pause stores the gap and sets a fresh end on resume. A tab that was hidden or asleep recalculates from the same end the moment it wakes, so it can't drift. A copy of the end, written to local storage as a calendar timestamp, lets a reload pick up a running timer.

The alarm comes from the [Web Audio API](https://www.w3.org/TR/webaudio/): oscillators shaped by gain envelopes. The digital beeps are four 80 ms square-wave pulses at 1,000 Hz, 130 ms apart, repeating every 1.12 seconds. The chime is two struck-bell tones at 1,318.5 Hz (E6) and 1,046.5 Hz (C6), each with two quieter overtones fading over 1.6 seconds. The volume slider is squared before it reaches the gain, so 70% plays at 0.49 of full scale, which tracks perceived loudness better than a straight line.

## Use cases & limitations

Cooks time a boil, teachers run a quiz in full screen, people working in Pomodoro blocks bookmark `?m=25`, and anyone presenting keeps a talk to its slot. To count up instead of down, use the [online stopwatch](/tools/stopwatch/).

A phone is the main weak spot. Locking the screen or switching apps can freeze a web page entirely, and the alarm can't sound until the browser lets the page run again, so keep the screen on or use the phone's built-in clock app for anything you can't miss. Closing the tab stops the alarm too; reopening it reports when the timer finished. The sound plays through whatever output the device is using, so a muted laptop or Bluetooth headphones in a drawer will swallow it.

## Privacy note

The alarm settings and any timer in progress sit in local storage on this device, which is how a reload finds them again. Nothing is sent over the network, and a notification is only ever requested when you tick the box.
