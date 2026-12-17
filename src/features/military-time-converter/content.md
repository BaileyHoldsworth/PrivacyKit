---
name: Military Time Converter
title: "Military Time Converter: 24-Hour to 12-Hour Time | PrivacyKit"
description: A military time converter that reads 1730, 17:30 or 5:30 pm as you type and shows military, 24-hour and 12-hour time, how it is spoken, and a full hour chart.
category: datetime
keywords:
  - military time converter
  - military time
  - 24 hour to 12 hour
  - 12 hour to 24 hour
  - military time chart
  - 24 hour clock converter
  - convert military time to standard time
  - what time is 1700
  - military time to regular time
  - how to say military time
icon: clock-24
related:
  - timezone-converter
  - hours-calculator
  - stopwatch
  - countdown-timer
  - discord-timestamp-generator
  - unix-timestamp-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "What time is 1700 in military time?"
    a: >-
      1700 in military time is 5:00 PM. Any military hour from 13 to 23 is
      an afternoon or evening hour, and subtracting 12 gives the 12-hour
      clock reading: 1700 is 17 − 12 = 5 PM, 1945 is 7:45 PM and 2300 is
      11 PM. Hours 01 to 11 read the same on both clocks with AM added.
  - q: "How do you convert military time to standard time?"
    a: >-
      Military time converts to standard time with three rules. From 0100
      to 1159, keep the hour and add AM (0915 is 9:15 AM). From 1200 to
      1259, keep 12 and add PM (1230 is 12:30 PM). From 1300 to 2359,
      subtract 12 and add PM (2145 is 9:45 PM). The odd one out is 0000 to
      0059, which becomes 12 AM: 0040 is 12:40 AM.
  - q: "How do you say military time out loud?"
    a: >-
      Military time is said as two pairs of digits followed by "hours".
      1530 is "fifteen thirty hours", 0800 is "zero eight hundred hours"
      (often "oh eight hundred" in casual use) and 2105 is "twenty-one zero
      five hours". A leading zero is always spoken, so 0005 becomes "zero
      zero zero five hours".
  - q: "Is midnight 0000 or 2400?"
    a: >-
      Midnight is 0000 when it starts a day and 2400 when it ends one; both
      name the same instant. Timetables and duty rosters use 2400 so a
      shift from 1600 to 2400 clearly finishes on the same date, and the
      next minute is 0001 of the following day. This converter accepts
      2400 and explains it, but no time such as 2401 exists.
  - q: "Is military time the same as 24-hour time?"
    a: >-
      Military time is the 24-hour clock written without the colon and
      usually followed by "hours": 17:30 on the 24-hour clock is 1730 in
      military style. US forces also add a time zone letter, so 1730Z is
      1730 UTC, known as Zulu time, while J (Juliet) means the local time
      wherever the reader is.
  - q: "What is 12 AM in military time?"
    a: >-
      12 AM is 0000 in military time, the first minute of the day, and
      12 PM is 1200, noon. The 12-hour clock's labels are the confusing
      part: 12:30 AM is half an hour after midnight (0030), while 12:30 PM
      is half an hour after noon (1230). Military time avoids the problem
      by never repeating an hour number.
---

This military time converter reads a time in almost any form, such as 1730, 17:30, 17h30 or 5:30 pm, and shows it as military time, on the 24-hour clock, on the 12-hour clock and as it would be said aloud.

## How to use

1. Type a time in the box. Four digits are read as military time (0745), a colon or full stop as the 24-hour clock (07:45), and anything ending in am or pm as the 12-hour clock (7:45 am). "Noon" and "midnight" work too.
2. The four results update as you type, each with its own **Copy** button.
3. If you type a time like 5:30 with no am or pm, it is read as 05:30 and the note under the box gives the pm alternative (1730).
4. Press **Now** to load your device's current time, or one of the example buttons to see how edge cases such as 0000 and 12:30 am convert.

## How it works

Military time counts the 24 hours of the day straight through from 00 to 23, so turning it into 12-hour time means subtracting 12 from the afternoon hours and handling the two hours called 12. The [ISO 8601](https://www.iso.org/iso-8601-date-and-time-format.html) date and time standard writes the same 24-hour times as 17:30, or as 1730 in its compact basic format.

Three examples. **2145**: 21 is 13 or more, so subtract 12 to get 9, and it is 9:45 PM. **12:20 am**: the 12-hour clock's 12 AM is hour 00, so this is 0020, said "zero zero twenty hours". **6:05 pm**: a PM hour other than 12 gains 12, so 6 + 12 = 18 and the result is 1805, said "eighteen zero five hours".

When digits arrive without a separator, their count decides the reading: one or two digits are an hour (9 is 0900), three are an hour and minutes (930 is 0930), four are HHMM and six add seconds. The spoken form reads the hour pair and then the minute pair, with "hundred" when the minutes are 00.

## Military time chart: all 24 hours

| 12-hour clock | 24-hour clock | Military | Said as |
|---|---|---|---|
| 12:00 AM (midnight) | 00:00 | 0000 | zero hundred hours |
| 1:00 AM | 01:00 | 0100 | zero one hundred hours |
| 2:00 AM | 02:00 | 0200 | zero two hundred hours |
| 3:00 AM | 03:00 | 0300 | zero three hundred hours |
| 4:00 AM | 04:00 | 0400 | zero four hundred hours |
| 5:00 AM | 05:00 | 0500 | zero five hundred hours |
| 6:00 AM | 06:00 | 0600 | zero six hundred hours |
| 7:00 AM | 07:00 | 0700 | zero seven hundred hours |
| 8:00 AM | 08:00 | 0800 | zero eight hundred hours |
| 9:00 AM | 09:00 | 0900 | zero nine hundred hours |
| 10:00 AM | 10:00 | 1000 | ten hundred hours |
| 11:00 AM | 11:00 | 1100 | eleven hundred hours |
| 12:00 PM (noon) | 12:00 | 1200 | twelve hundred hours |
| 1:00 PM | 13:00 | 1300 | thirteen hundred hours |
| 2:00 PM | 14:00 | 1400 | fourteen hundred hours |
| 3:00 PM | 15:00 | 1500 | fifteen hundred hours |
| 4:00 PM | 16:00 | 1600 | sixteen hundred hours |
| 5:00 PM | 17:00 | 1700 | seventeen hundred hours |
| 6:00 PM | 18:00 | 1800 | eighteen hundred hours |
| 7:00 PM | 19:00 | 1900 | nineteen hundred hours |
| 8:00 PM | 20:00 | 2000 | twenty hundred hours |
| 9:00 PM | 21:00 | 2100 | twenty-one hundred hours |
| 10:00 PM | 22:00 | 2200 | twenty-two hundred hours |
| 11:00 PM | 23:00 | 2300 | twenty-three hundred hours |

## Use cases & limitations

Nurses and hospital staff chart medication times in 24-hour notation, recruits and cadets learn to read and say military time, travellers decode train and flight timetables, and anyone filling in a timesheet converts a 7:15 pm finish into 1915. For working out the hours between two such times, the [hours calculator](/tools/hours-calculator/) handles overnight shifts and breaks.

The converter deals with clock readings only. It doesn't convert between time zones, so a Zulu (UTC) time needs the [timezone converter](/tools/timezone-converter/) for your local equivalent, and a time like 5:30 with no am or pm is genuinely ambiguous: the tool reads it as 05:30 and shows the evening alternative rather than guessing. Spoken forms vary in practice too; "oh eight hundred" and "zero eight hundred" are both common.
