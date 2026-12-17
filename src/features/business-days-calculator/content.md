---
name: Business Days Calculator
title: "Business Days Calculator: Working Days Between Dates | PrivacyKit"
description: A business days calculator for working days between two dates or N working days from a date, with your own weekend days and pasted holidays, all in the browser.
category: datetime
keywords:
  - business days calculator
  - working days calculator
  - working days between two dates
  - business days between dates
  - add business days to date
  - workday calculator
  - networkdays
  - days excluding weekends
  - business days from today
  - weekdays between dates
icon: calendar-check
related:
  - date-calculator
  - week-number
  - hours-calculator
  - timezone-converter
  - unix-timestamp-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I calculate business days between two dates?"
    a: >-
      Business days between two dates are the calendar days in the range
      minus the weekend days and any holidays that fall on a working day.
      From Monday 21 December 2026 to Friday 22 January 2027, both
      included, there are 33 calendar days, 8 weekend days and, with
      Christmas, the observed Boxing Day and New Year's Day off, 3
      holidays, which leaves 22 business days.
  - q: "Does the count include the start and end dates?"
    a: >-
      The business day count includes both the start and the end date by
      default, the same convention as Excel's `NETWORKDAYS`, so Monday to
      Friday of one week is 5 working days. Untick **Count the end date** to
      get 4, which suits "how many working days until" questions where the
      last day is the deadline itself.
  - q: "What date is 10 business days from today?"
    a: >-
      Ten business days from a date is two working weeks later when no
      holidays intervene: from Friday 18 December 2026 it is Friday 1
      January 2027. With Christmas, 28 December and New Year's Day entered
      as holidays it moves to Wednesday 6 January 2027. Switch to **Add or
      subtract working days**, enter the number, and the start date itself
      is never counted, as with Excel's `WORKDAY`.
  - q: "Are public holidays included automatically?"
    a: >-
      Public holidays are not built in, because they differ by country,
      state and even city, and a wrong built-in list is worse than none.
      Paste your own: one date per line in YYYY-MM-DD form, with any label
      after it on the same line. The list is remembered in your browser for
      next time, and a holiday that falls on a weekend is never subtracted
      twice.
  - q: "Can I change which days count as the weekend?"
    a: >-
      Yes, the weekend days are a row of tickboxes, one per day of the week,
      so any pattern works: Friday and Saturday as in Saudi Arabia, Egypt
      and Israel, Sunday alone for a six-day working week, or Saturday,
      Sunday and Monday for a four-day roster. At least one day must stay a
      working day.
  - q: "How many working days are in a year?"
    a: >-
      A year has 260 or 261 Monday-to-Friday working days before holidays:
      52 full weeks give 260, plus one more when the leftover day or two
      fall on weekdays. 2027 has 261. Subtract your public holidays, often
      8 to 12 depending on the country and state, to get the real figure,
      or enter 1 January to 31 December here with your holiday list.
---

This business days calculator counts the working days between two dates, or finds the date a given number of working days away, using whichever days you call the weekend and the holidays you paste in.

## How to use

1. Choose **Count working days** to measure a range, or **Add or subtract working days** to find a deadline.
2. To count, set the start and end dates and decide whether each end is included. Both are by default.
3. To add or subtract, set the start date, the direction and the number of working days.
4. Tick the days that are your **weekend**. Saturday and Sunday are ticked to begin with.
5. Paste **holidays** to exclude, one per line as YYYY-MM-DD. Labels after the date are ignored, and lines the tool can't read are listed so you can fix them.
6. Read the breakdown: working days, calendar days, weekend days and the holidays that were actually excluded, with **Copy** buttons for the count and the sentence.

## How it works

The count turns each date into a whole-day number (days since 1 January 1970, in UTC so daylight saving can't add or drop a day), counts the weekend days arithmetically, then removes each listed holiday that lands on a working day inside the range. Every complete week contributes exactly as many weekend days as you ticked, and only the leftover 0 to 6 days need checking one at a time, so a range of a thousand years is as quick as a fortnight.

Working through the first FAQ's range: Monday 21 December 2026 to Friday 22 January 2027 is 33 days, which is 4 complete weeks (8 Saturdays and Sundays) plus a Monday-to-Friday remainder with no weekend days. The holiday list has four dates, but 26 December 2026 is a Saturday, already off, so only 25 December, 28 December and 1 January come out: 33 − 8 − 3 = 22 working days.

Adding works by stepping one day at a time from the day after the start, skipping weekend days and holidays, until the required number of working days has been passed. Ten working days after Friday 18 December 2026 with those holidays steps over 6 weekend days and 3 holidays and stops on Wednesday 6 January 2027, 19 calendar days later.

The two modes line up with the spreadsheet functions many offices already use:

| Question | This tool | Excel or Google Sheets |
|---|---|---|
| Working days in a range, both ends counted | Count, both boxes ticked | `NETWORKDAYS(start, end, holidays)` |
| Same, with a custom weekend | Count, your weekend ticked | `NETWORKDAYS.INTL(start, end, weekend, holidays)` |
| Date N working days later | Add, start not counted | `WORKDAY(start, n, holidays)` |
| Date N working days earlier | Subtract | `WORKDAY(start, -n, holidays)` |

## Use cases & limitations

People use it for notice periods and payment terms ("within 10 business days"), shipping and settlement estimates, leave planning, and project schedules that must skip a shutdown fortnight. For plain calendar spans, ages or adding months, the [date calculator](/tools/date-calculator/) is simpler, and the [week number calculator](/tools/week-number/) finds which ISO week a deadline lands in.

The holiday list is entirely yours, and that is the main limitation: the calculator doesn't know your local public holidays, substitute days or half-days, and it treats every working day as a whole day. Legal deadlines can also define "business day" in their own way, for example excluding a court's own closure days, so check the governing rule when the date matters.
