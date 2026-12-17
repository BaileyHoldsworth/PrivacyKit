---
name: Hours Calculator
title: "Hours Calculator: Time Card with Breaks and Overtime | PrivacyKit"
description: An hours calculator and time card for shifts, unpaid breaks and overnight work. Totals in h:mm and decimal, with optional pay and overtime, all in your browser.
category: datetime
keywords:
  - hours calculator
  - time card calculator
  - work hours calculator
  - timesheet calculator
  - hours worked calculator
  - time clock calculator
  - minutes to decimal hours
  - overtime calculator
  - shift hours calculator
  - weekly hours calculator
icon: clock-hour-4
related:
  - business-days-calculator
  - military-time-converter
  - date-calculator
  - stopwatch
  - countdown-timer
  - week-number
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I calculate hours worked?"
    a: >-
      Hours worked are the end time minus the start time, minus any unpaid
      break. A shift from 8:20 am to 4:50 pm is 8 hours 30 minutes; take off
      a 45-minute lunch and 7 hours 45 minutes remain, which is 7.75 in
      decimal hours. Enter each shift as a row and the calculator adds them
      up, in both formats.
  - q: "How do I convert minutes to decimal hours?"
    a: >-
      Minutes become decimal hours when you divide them by 60: 15 minutes is
      0.25, 40 minutes is 0.67 and 50 minutes is 0.83. The common time card
      mistake is reading 7:45 as 7.45 hours, when it is really 7.75; at
      $30 an hour that error underpays by $9.00. The table on this page lists
      the usual values.
  - q: "How does the hours calculator handle overnight shifts?"
    a: >-
      The hours calculator treats any end time earlier than the start time as
      the next morning and adds 24 hours before subtracting. A shift from
      22:00 to 06:30 therefore counts as 8 hours 30 minutes, and the row is
      labelled "overnight". A single row can cover up to 23 hours 59
      minutes, so split anything longer into two rows.
  - q: "How is overtime calculated?"
    a: >-
      Overtime here is every minute past the threshold you set, paid at the
      multiplier you choose (1.25×, 1.5× or 2×). Counted on the total, a
      40-hour threshold matches the US federal rule for a workweek; counted
      on each shift, an 8-hour threshold matches daily rules such as
      California's. Tiered rules, such as time and a
      half then double time after 12 hours, need separate calculations.
  - q: "Do breaks count as hours worked?"
    a: >-
      Breaks typed into the break column are treated as unpaid and are
      subtracted from the shift. Paid rest breaks, like the 10-minute tea
      breaks many awards and contracts pay for, should stay out of that
      column so they remain in the total. Each row takes one combined figure
      in whole minutes, so a 30-minute lunch plus a 15-minute unpaid break
      is entered as 45.
  - q: "Can I use the hours calculator as a weekly timesheet?"
    a: >-
      Yes, the Weekly timesheet mode gives the calculator one row per day
      from Monday to Sunday, and days left blank count as days off. Entries
      are saved in your browser as you type, so you can fill in each day as
      the week goes and come back to the same page on Friday. Copy pastes a
      plain-text summary into an email; Download CSV opens in any
      spreadsheet.
---

This hours calculator works like a paper time card: one row per shift, with a start time, an end time and the unpaid break, and it totals the lot in hours and minutes and in decimal hours for payroll.

## How to use

1. Choose **Shifts** for any number of shifts, or **Weekly timesheet** for a fixed Monday to Sunday card.
2. Fill in each row's start and end times and the unpaid break in minutes. Each row shows its own hours as soon as both times are in, and marks overnight shifts.
3. **Add shift** copies the previous row's times, which saves typing when every day looks the same. **Remove** deletes a shift; in the weekly card, **Clear** blanks a day.
4. For pay, enter an hourly rate, and optionally an overtime threshold, whether it is counted on the total or on each shift, and the overtime multiple.
5. **Copy** the plain-text summary or **Download CSV** for a spreadsheet. Rows with a problem are flagged and left out of the totals rather than guessed at.

## How it works

The calculator converts every time to minutes after midnight, subtracts start from end, and adds 1,440 minutes (24 hours) when the result is negative, which is how an overnight shift is recognised. Unpaid break minutes come off next, and only the final total is divided by 60 for decimal hours, so rounding never compounds across rows.

Take a night shift from 21:45 to 06:10 with a 40-minute break. 21:45 is minute 1,305 and 06:10 is minute 370. 370 − 1,305 = −935, so 1,440 is added to give 505 minutes on shift. Less the break that is 465 minutes: 7 hours 45 minutes, or 7.75 decimal hours. At $31.20 an hour the shift pays 7.75 × 31.20 = $241.80.

Overtime is the part of the total above your threshold. With a 38-hour threshold and a 41:15 week, 3:15 (3.25 hours) is overtime; at $31.20 and 1.5× those hours pay $46.80 each, while the first 38 pay $31.20.

Decimal hours for the minute values that turn up most on time cards:

| Minutes | Decimal hours |
|---|---|
| 5 | 0.08 |
| 6 | 0.10 |
| 10 | 0.17 |
| 12 | 0.20 |
| 15 | 0.25 |
| 20 | 0.33 |
| 30 | 0.50 |
| 40 | 0.67 |
| 45 | 0.75 |
| 50 | 0.83 |

## Use cases & limitations

Casual and shift workers check a payslip against their own record, small business owners total a roster before running payroll, and contractors turn a week of start and finish times into billable decimal hours. When the question is days rather than hours, the [business days calculator](/tools/business-days-calculator/) counts working days between two dates and the [date calculator](/tools/date-calculator/) counts every day.

The calculator is deliberately simple about rules. It applies one overtime threshold and one rate; awards and contracts with penalty rates for weekends, public holidays or night work, or with tiered overtime, need those parts worked out separately. It doesn't round punch times to the nearest 6 or 15 minutes as some payroll systems do, so its totals can differ slightly from a system that does. Currency is whatever your rate is in; no symbol is assumed.

## Privacy note

Shift times, rates and settings are saved to this browser's local storage so a half-finished week is still there tomorrow. They are never uploaded. **Clear all** empties the current card.
