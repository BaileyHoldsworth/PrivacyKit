---
name: Week Number Calculator
title: "Week Number Calculator: What Week Is It Today? | PrivacyKit"
description: See today's ISO week number with its Monday to Sunday dates, find the week of any date or the dates of any week, and list every week of a year as a table.
category: datetime
keywords:
  - week number
  - what week is it
  - current week number
  - iso week number
  - calendar week
  - week of the year
  - kw
  - weeknum
  - iso 8601 week
  - weeks in a year
icon: calendar-week
related:
  - date-calculator
  - unix-timestamp-converter
  - timezone-converter
  - cron-parser
  - business-days-calculator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: What week number is it today?
    a: >-
      The panel at the top answers that from your device's own date the
      moment the page opens, with the Monday and Sunday the week runs
      between. As a fixed example, 17 December 2026 is a Thursday in ISO
      week 51, which runs from Monday 14 to Sunday 20 December 2026. Switch
      to US style and the same date is in week 51 running Sunday 13 to
      Saturday 19 December.
  - q: How does ISO 8601 decide which week is week 1?
    a: >-
      Week 1 is the Monday-to-Sunday week that contains the year's first
      Thursday. Three other phrasings describe exactly the same week: the
      week containing 4 January, the first week with at least four days in
      the new year, and the week whose Monday falls between 29 December and
      4 January.
  - q: Why is 1 January sometimes in week 52 or 53?
    a: >-
      Because ISO weeks never split. If 1 January falls on a Friday,
      Saturday or Sunday, its week holds more days of the old year than the
      new one, so it belongs to the old year. 1 January 2027 is a Friday and
      therefore sits in 2026-W53. The reverse happens too: Monday 30
      December 2024 was in 2025-W01. That is also why date code that formats
      a week number must use the ISO week-year (strftime's `%G`, PHP's `o`)
      rather than the calendar year, or those days get labelled with the
      wrong year.
  - q: Which years have 53 ISO weeks?
    a: >-
      A year has 53 weeks when it starts on a Thursday, or when it is a leap
      year starting on a Wednesday. That happens in 71 of every 400 years.
      The next few are 2026, 2032, 2037 and 2043; 2020 was the most recent
      before 2026. Every other year has 52.
  - q: Why does Excel give a different week number?
    a: >-
      Excel's `WEEKNUM(date)` defaults to the US system: weeks start on
      Sunday and week 1 is the week holding 1 January. Use `ISOWEEKNUM(date)`
      or `WEEKNUM(date, 21)` for ISO 8601 numbers. Google Sheets has the same
      functions with the same defaults. Near New Year the two systems can
      disagree by a whole week, or even disagree about the year.
  - q: How do I get the ISO week number in code?
    a: >-
      Python's `date.isocalendar()` returns the ISO year, week and weekday.
      In PostgreSQL, `EXTRACT(WEEK FROM d)` is the ISO week, paired with
      `EXTRACT(ISOYEAR FROM d)`. On Linux and macOS, `date +%G-W%V` prints
      the current ISO week, for example `2026-W51`. JavaScript's `Date` has
      no week function, so you need a library or a few lines of arithmetic
      like the ones described on this page.
  - q: Does my time zone change the answer?
    a: >-
      Only for the top panel, and only around midnight. It reads today's date
      from your device's clock in your local time zone, so early on Monday
      morning in Sydney the panel already shows the new week while London,
      still on Sunday, is in the old one. Dates you type into the lookups are plain
      calendar dates with no time zone attached.
---

## How to use

1. Read the panel at the top: this week's number in large type, the Monday and Sunday it runs between, and how many weeks the year has. **Copy week** copies it in the `2026-W51` form.
2. Choose a **Numbering system**. ISO 8601 is the default; **US style** switches every part of the page to Sunday-start weeks.
3. Under **Week of any date**, pick a date to see its week number, the full week it belongs to, and its ISO week date such as `2027-W01-1`.
4. Under **Dates of a week number**, type a year and a week to get that week's first and last day. Asking for a week the year doesn't have, like week 53 of 2025, explains why not.
5. In **Every week of the year**, enter a year for a table of all its weeks, with the current one marked. **Copy** or **Download CSV** gives you the same table with ISO-formatted dates.

## How it works

An ISO week runs Monday to Sunday, and it belongs to whichever year contains its Thursday. That one rule settles every New Year edge case. To number a date, the tool finds the Thursday of the date's week, takes that Thursday's year as the week-year, and counts: week = ⌊(day of year of the Thursday − 1) / 7⌋ + 1.

Worked through for **Friday 1 January 2027**: its week runs from Monday 28 December 2026 to Sunday 3 January 2027, so its Thursday is 31 December 2026. That is day 365 of 2026, and ⌊364 / 7⌋ + 1 = **53**. The date is therefore `2026-W53-5`, the fifth day of week 53 of 2026, even though the calendar already says 2027. Going the other way, **Monday 30 December 2024** has its Thursday on 2 January 2025, day 2 of that year, so it opens `2025-W01`.

A year gets a 53rd week when its first Thursday comes early enough to leave room, which works out to years starting on a Thursday, plus leap years starting on a Wednesday. 2026 begins on a Thursday, so it is a 53-week year; its week 1 starts on Monday 29 December 2025 and its week 53 ends on Sunday 3 January 2027.

The reverse lookup starts from 4 January, which always sits in week 1. Step back to that week's Monday, then add seven days for each later week. In 2026, 4 January is a Sunday, so week 1's Monday is 29 December 2025 and week 51's is 14 December 2026.

All of this runs on whole-day counts from 1 January 1970 in the proleptic Gregorian calendar rather than on JavaScript `Date` objects, so no daylight-saving change or time zone can nudge a result by a day. We checked the arithmetic against Python's `isocalendar()` for every date from 1600 to 2400, about 292,000 days.

US style is simpler and messier at once. Weeks start on Sunday and week 1 is whichever week contains 1 January, however few of its days fall in January, so the first and last weeks are usually short. In 2026, week 1 is just Thursday 1 to Saturday 3 January, and week 53 is Sunday 27 to Thursday 31 December. A leap year that starts on a Saturday, like 2028, ends up with 54 numbered weeks, the first and last a single day each. The table marks short weeks with their length.

## Use cases & limitations

Week numbers are the everyday shorthand for delivery slots and production plans in much of Europe (the German "KW 51"), for sprint and release calendars, school and payroll timetables, and weekly reports that need to file in order. The CSV export drops straight into a spreadsheet when you are laying out a year of sprints. For counting days between two dates or adding a duration instead, the [date calculator](/tools/date-calculator/) is the better fit, and the [timezone converter](/tools/timezone-converter/) helps when a weekly deadline crosses regions.

A few limits. Years before 1582 are computed in the proleptic Gregorian calendar, so historical dates recorded in the Julian calendar need converting first. The US option follows the Excel `WEEKNUM` default; other Sunday-start systems, such as the CDC's epidemiological weeks or retail 4-4-5 calendars, number some weeks differently and aren't covered. And the top panel trusts your device's clock, so a wrong system date gives a wrong "this week".
