---
name: Online Stopwatch
title: "Online Stopwatch with Laps and Split Times | PrivacyKit"
description: An online stopwatch with lap and split times, keyboard shortcuts and a full-screen view. Export laps as CSV; timing runs in your browser and survives a reload.
category: datetime
keywords:
  - online stopwatch
  - stopwatch
  - stopwatch with laps
  - lap timer
  - split timer
  - full screen stopwatch
  - stopwatch with milliseconds
  - free stopwatch
  - stopwatch online timer
  - lap and split times
icon: stopwatch
related:
  - countdown-timer
  - hours-calculator
  - military-time-converter
  - date-calculator
  - unix-timestamp-converter
  - timezone-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How accurate is an online stopwatch?"
    a: >-
      An online stopwatch like this one is accurate to the hundredth of a
      second it displays, and the clock underneath is finer still. It reads `performance.now()`, a
      monotonic timer that browsers round to somewhere between 0.005 and 1
      millisecond, and works out elapsed time by subtraction rather than by
      counting ticks, so it can't fall behind. In practice your thumb is the
      limit: human reaction time adds roughly 0.15 to 0.25 seconds at each
      press.
  - q: "Does the stopwatch keep running if I reload or close the tab?"
    a: >-
      Yes, the stopwatch keeps running through a reload or a closed tab. When
      you press Start, the start moment is saved in your browser's
      local storage, so a reload, a crash or closing and reopening the tab
      picks up the same run with its laps. The stopwatch never needed to be
      open to keep time; it recalculates from the saved moment. A private
      window forgets everything once it closes.
  - q: "Will the stopwatch keep counting in a background tab?"
    a: >-
      The stopwatch keeps counting in a background tab, because nothing has
      to tick for time to pass. Browsers slow
      down timers in hidden tabs, sometimes to once a minute, which makes
      counter-based stopwatches drift. This page only redraws the digits
      while you can see them, and the reading is always now minus the start,
      so switching back after 20 minutes shows exactly 20 minutes more.
  - q: "What is the difference between a lap time and a split time?"
    a: >-
      A lap time is how long one lap took on its own; a split is the total
      time on the clock when you pressed Lap. If you press Lap at 1:04.37 and
      again at 2:11.02, the second lap time is 1:06.65 while its split is
      2:11.02. The table shows both, newest first, and marks the fastest and
      slowest laps once there are at least two different times.
  - q: "What are the stopwatch keyboard shortcuts?"
    a: >-
      The stopwatch shortcuts are single keys: Space starts and stops, L records a lap, R resets to zero and F toggles
      full screen; Escape also leaves full screen. Shortcuts are ignored
      while you are typing in a text field, and holding Space down doesn't
      start and stop repeatedly.
  - q: "Can I export lap times to Excel or Google Sheets?"
    a: >-
      Yes, lap times export as a CSV file that Excel and Google Sheets open
      directly. Download CSV saves one row per lap with five columns: lap number,
      lap time, split, and both times again in plain seconds to three decimal
      places so a spreadsheet can sum or chart them. Copy puts the same table
      on the clipboard as tab-separated text, which pastes straight into
      separate cells.
  - q: "How long can the stopwatch run?"
    a: >-
      The stopwatch can run for as long as you like. The hours column grows past 99, so a run
      of four days reads 96:00:00.00 and keeps going. The lap table holds up
      to 1,000 laps; download the CSV and reset if a long session needs more.
---

This online stopwatch counts in hundredths of a second, splits laps with a single key, and keeps its time through a reload or a closed tab, because the start moment lives in your browser rather than in a ticking counter.

## How to use

1. Press **Start**, or Space anywhere on the page. The big numerals show hours, minutes, seconds and hundredths.
2. Press **Lap** (or L) at each checkpoint. The current lap counts up under the main time, and the table below records every lap with its lap time and split.
3. Press **Stop** to freeze the clock, then **Resume** to carry on from the same reading, or **Reset** (R) to clear the time and the laps.
4. Use **Full screen** (F) to fill a projector or a phone held across a room. Escape or the same button brings the page back.
5. Save the laps with **Download CSV**, or **Copy** them as a tab-separated table. Press Lap at the finish line too if you want the final stretch in the table, since Stop on its own doesn't add a row.

## How it works

This stopwatch measures time by subtracting a saved start moment from the current clock reading, never by adding up ticks. Each run stores two numbers: the time already banked from earlier runs, and the moment the current run began. The reading is the bank plus "now minus that moment", taken from `performance.now()` (defined in the W3C [High Resolution Time](https://www.w3.org/TR/hr-time-3/) specification), a clock that only moves forward and ignores changes to your system clock. Redrawing happens once per screen refresh while the page is visible, which is cheap because each redraw is a single subtraction.

A worked example. You press Start when `performance.now()` reads 4,812.6 ms and press Lap at 35,885.3 ms, then 71,309.1 ms. The splits are 31,072.7 ms and 66,496.5 ms. Each value is cut, not rounded, to whole hundredths, the convention of a handheld stopwatch, so the display never shows a hundredth that hasn't fully passed:

| Lap | Pressed at (split) | Lap time |
|---|---|---|
| 1 | 00:00:31.07 | 00:00:31.07 |
| 2 | 00:01:06.49 | 00:00:35.42 |

Lap 2 is the second split minus the first: 66,496.5 − 31,072.7 = 35,423.8 ms, shown as 35.42 seconds. Lap 1 is then marked fastest and lap 2 slowest.

Surviving a reload needs a clock that outlives the page, so the start is also saved as a wall-clock time in milliseconds since 1970 (the format the [Unix timestamp converter](/tools/unix-timestamp-converter/) reads). On reload the page subtracts that from the current time and carries on from there.

## Use cases & limitations

Runners and swim coaches time intervals and keep every lap; teachers run a timed activity on the classroom projector in full screen; cooks, lab students and anyone rehearsing a talk need a clock that won't be lost by an accidental refresh. The CSV suits anyone who wants lap data in a spreadsheet afterwards. To count down from a set length with an alarm at zero, use the [online timer](/tools/countdown-timer/) instead.

It is not an official timing system. A finger on a key or screen adds a reaction delay of about a fifth of a second at both ends, far more than the clock's own error, so races that matter use electronic gates. The reload recovery relies on your device's wall clock: if the system time jumps between saving and reopening (a manual change, or a large correction from a time server), the restored reading moves by the same amount. And a private window loses the saved run when it closes.

## Privacy note

Your times and laps are kept in this browser's local storage so they can survive a reload. They are never sent anywhere, and Reset deletes them.
