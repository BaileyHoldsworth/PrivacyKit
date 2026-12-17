---
name: Age Calculator
title: "Age Calculator: Exact Age in Years, Months and Days | PrivacyKit"
description: Free age calculator for your exact age in years, months and days, plus total weeks, days and hours lived, the weekday you were born and your next birthday.
category: datetime
keywords:
  - age calculator
  - how old am i
  - exact age calculator
  - calculate age from date of birth
  - age in days
  - how many days old am i
  - birthday calculator
  - days until my birthday
  - what day was i born
  - age on a specific date
  - chronological age calculator
icon: cake
related:
  - date-calculator
  - countdown-to-date
  - week-number
  - unix-timestamp-converter
  - timezone-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I calculate my exact age in years, months and days?"
    a: >-
      Exact age is counted in three steps: whole years up to your latest
      birthday, then whole months from that birthday by monthly anniversary,
      then the days left over. Someone born on 17 July 1986 is 40 on 17 July
      2026, passes seven monthly anniversaries to 17 February 2027, and on 3
      March 2027 has 14 days more: 40 years, 7 months, 14 days.
  - q: "How is age calculated for someone born on 29 February?"
    a: >-
      A 29 February birthday has no date of its own in three years out of
      four, so it is counted on either 28 February or 1 March, and legal rules
      differ between countries. The calculator asks which you want whenever
      the birth date is 29 February. Born 29 February 2008, a person is 19 on
      28 February 2027 under the first rule, but 18 years, 11 months and 30
      days old that day under the second.
  - q: "Why do age calculators sometimes disagree by a day or two?"
    a: >-
      Age calculators disagree at month ends because there is more than one
      way to split a partial month. This one steps by monthly anniversaries,
      while others subtract day numbers and borrow the length of the previous
      month. From 31 January 2000 to 30 March 2000, anniversaries give 1 month
      and 30 days; borrowing gives 1 month and 28 days. The year count and
      the total days never differ.
  - q: "How many days old am I?"
    a: >-
      Your age in days is the count of calendar days from your birth date to
      today, every leap day included, and it appears in the **In days** box as
      soon as you enter a birth date. A person born on 17 July 1986 is 14,839
      days old on 3 March 2027, and turns 15,000 days old on 11 August 2027.
  - q: "Does the age calculator count the day I was born?"
    a: >-
      Age counts completed days, so the birth date itself is day 0, and a
      baby is 1 day old on the day after birth. That is the same convention
      as counting years: nobody is 1 year old on the day they are born. The
      weeks, months and hours figures follow the same rule.
  - q: "What day of the week was I born on?"
    a: >-
      The weekday you were born on appears in the **Born on** row, worked out
      from the number of days between your birth date and Thursday 1 January
      1970. The calendar used is the Gregorian one throughout, so for dates
      before a country switched to it (1582 in Italy and Spain, 1752 in
      Britain and its colonies) the weekday is the Gregorian one, not what a
      parish register of the time would show.
  - q: "How are the hours lived worked out?"
    a: >-
      Hours lived are counted at 24 per calendar day, from midnight at the
      start of the birth date, or from the time of birth if you enter one, up
      to the current time when the age is measured on today. Time zones and
      daylight-saving changes are ignored, so if you were born in another
      zone, or a clock change fell in between, the true figure can differ by
      a few hours.
---

An age calculator should give the same answer a careful person would get with a calendar and a pencil, and for most birth dates that is easy. The hard cases are births on the 29th, 30th or 31st, and above all on 29 February, so this page tells you which rule it used instead of hiding the choice.

## How to use

1. Enter a **Date of birth**. The exact age appears straight away, measured on today's date.
2. Add a **Time of birth** if you know it. Only the hours figure uses it.
3. To find an age on another day, such as a school cut-off, a visa date or a past event, change **Age on this date**. **Today** puts it back.
4. If the birth date is the 29th, 30th or 31st, pick how a missing day is treated. For 29 February that decides whether the birthday falls on 28 February or 1 March in common years.
5. Read the totals below the main answer, then the weekday of birth, the next birthday with a countdown, and the next round-thousand day. Each line has a **Copy** button.

## How it works

The calculator steps through monthly anniversaries of the birth date until the next one would pass the target date, then counts the leftover days. Twelve anniversaries make a year, so years, months and days all come from the one count, and nothing is estimated with 30-day months or 365.25-day years.

Worked example: born **Thursday 17 July 1986**, measured on **3 March 2027**.

| Step | Date reached | Counted |
|---|---|---|
| Birthdays | 17 July 2026 | 40 years |
| Monthly anniversaries | 17 February 2027 | 7 months |
| Remaining days | 3 March 2027 | 14 days (February 2027 has 28) |

That gives **40 years, 7 months, 14 days**. Over the same span there are 487 whole months, 14,839 days (2,119 weeks and 6 days) and 356,136 hours from midnight to midnight. Day 15,000 falls on Wednesday 11 August 2027.

Month ends need a rule, because the 31st doesn't exist in April. With **last day of the month**, someone born on 31 October 1979 has a monthly anniversary on 30 April, so on 30 April 2027 they are exactly 47 years and 6 months old. With **1st of the next month**, that anniversary moves to 1 May, and the same day reads 47 years, 5 months and 30 days. The last-day rule is the default; the other matches laws that put a leap-day birthday on 1 March.

Dates are converted to day numbers (days since 1 January 1970) with integer arithmetic, so totals never drift across daylight-saving changes or time zones. Weekdays follow from the day number, since 1 January 1970 was a Thursday.

## Use cases & limitations

People use it to fill in forms that ask for an age in years and months, check eligibility for school entry, sport age groups or a pension on a set date, work out a child's age in weeks for a health check, or find which weekday they were born on.

The limits: legal age is decided by the law where you live, and some laws use rules this page can't know about, so for a contract, licence or court date, check the rule that applies. Hours ignore time zones and clock changes. For the gap between any two dates, rather than between a birth date and one other day, use the [date calculator](/tools/date-calculator/); the [week number tool](/tools/week-number/) gives the ISO week of any date.
