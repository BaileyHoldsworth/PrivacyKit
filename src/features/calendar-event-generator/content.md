---
name: ICS File Generator
title: 'ICS File Generator: Make an Add to Calendar Link | PrivacyKit'
description: 'ICS file generator: build a calendar event with time zone, reminder and repeats, download a valid .ics file and get add-to-calendar links for Google and Outlook.'
category: datetime
keywords:
  - ics file generator
  - add to calendar link
  - create ics file
  - ics generator
  - calendar invite generator
  - add to google calendar link
  - outlook calendar link
  - ical file creator
  - ics maker
  - calendar event file
icon: calendar-plus
related:
  - timezone-converter
  - date-calculator
  - unix-timestamp-converter
  - week-number
  - qr-code-generator
  - cron-builder
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: 'What is an ICS file?'
    a: >-
      An ICS file is a plain-text calendar file in the iCalendar format
      defined by [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545), and
      Apple Calendar, Google Calendar, Outlook and Thunderbird all import it.
      Inside are BEGIN and END blocks of `NAME:value` lines: a VCALENDAR
      wrapping one or more VEVENTs, each with a start, an end and a title,
      plus optional location, description, link, reminder and repeat rule.
      Opening one on most computers and phones offers to add the event.
  - q: 'How do I create an add to calendar link?'
    a: >-
      An add-to-calendar link is a web address that opens a calendar's own
      new-event page with the details already filled in. Enter the event
      above and copy the Google Calendar, Outlook.com or Microsoft 365 link;
      each works in an email, a chat message or a button on your site. Apple
      Calendar has no such web link, so for Apple users offer the .ics file
      as a download instead.
  - q: 'How do I add an ICS file to Google Calendar?'
    a: >-
      Adding an ICS file to Google Calendar takes an import on the web
      version: open the gear menu, choose **Settings > Import & export**,
      pick the .ics file and the calendar to add it to, then press
      **Import**. The Google Calendar phone app cannot import files, so use
      a computer, or send yourself the Google Calendar link from this page,
      which works on any device.
  - q: 'Why does a calendar event show at the wrong time for other people?'
    a: >-
      A calendar event shows at the wrong time when it was saved without a
      time zone (floating time) or in the wrong one. This generator writes
      the start as `DTSTART;TZID=Australia/Sydney:…` together with a
      VTIMEZONE block describing that zone's daylight-saving rules, so a
      10:00 meeting in Sydney on a December morning appears at 23:00 the
      previous evening in London and at 18:00 in New York, and moves
      correctly when either place changes its clocks.
  - q: 'Can an ICS file include a reminder?'
    a: >-
      An ICS file can include a reminder as a VALARM block, such as
      `TRIGGER:-PT15M` for 15 minutes before the start or `TRIGGER:-P1D` for
      a day ahead. Apple Calendar and Outlook generally honour it when the
      file is opened, while Google Calendar usually applies your own default
      notifications to imported events instead. Add-to-calendar links never
      carry a reminder.
  - q: 'How do I make a recurring event in an ICS file?'
    a: >-
      A recurring event is a single VEVENT with an RRULE line describing the
      pattern: `RRULE:FREQ=WEEKLY;COUNT=6` repeats weekly six times, and
      `FREQ=MONTHLY;UNTIL=…` repeats monthly up to a date. When the start
      carries a time zone, the standard requires UNTIL in UTC, so a series
      ending at 23:59:59 Sydney time on 11 February 2027 is written
      `UNTIL=20270211T125959Z`. This tool works that conversion out for you.
  - q: 'Why is the end date of an all-day event one day later in the file?'
    a: >-
      The end date of an all-day event is stored one day later because
      iCalendar treats DTEND as exclusive: the event runs up to, but not
      into, that date. A single all-day event on 24 December 2026 is written
      `DTSTART;VALUE=DATE:20261224` and `DTEND;VALUE=DATE:20261225`. The form
      asks for the last day the event covers and adds the extra day itself.
---

This ICS file generator turns an event's title, time, place and repeat pattern into a standards-compliant .ics file that any calendar app can import, plus add-to-calendar links for Google Calendar and Outlook that open with everything filled in.

## How to use

1. Give the event a title, then set the start and end. Tick **All-day event** for a holiday or a deadline with no clock time.
2. Check the **Time zone**. It defaults to this device's zone; choose the zone where the event physically happens, or **Floating** for something like "take medication at 8 am" that should follow the traveller.
3. Add a location, a link (such as a video call address) and a description, and pick a reminder.
4. For a series, choose **Daily**, **Weekly** or **Monthly**, how often, which weekdays, and whether it stops after a number of times or on a date.
5. Press **Download .ics** or **Copy**, or copy one of the add-to-calendar links. The line under the file confirms it was parsed back successfully.

## How it works

An .ics file is plain text in the iCalendar format: nested BEGIN and END blocks of `NAME:value` lines, which the generator writes following RFC 5545's rules for escaping, line length and time zones. Commas, semicolons and backslashes in text gain a backslash and line breaks become `\n`, so "results, hiring; roadmap" is stored as `results\, hiring\; roadmap`. Any line longer than 75 octets of UTF-8 is folded onto a continuation line that starts with a space, without splitting a multi-byte character, and every line ends in CRLF.

Times are the subtle part. Take a weekly planning review at 10:00 on Thursday 7 January 2027 in Sydney, repeating six times. The event is written as `DTSTART;TZID=Australia/Sydney:20270107T100000`, and the file carries a VTIMEZONE for Sydney that the generator measures from your browser's own time zone data: summer time (+11:00) begins on the first Sunday of October at 02:00 and ends on the first Sunday of April at 03:00, which become `RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=1SU` and `BYMONTH=4;BYDAY=1SU`. A series that crosses the April change therefore stays at 10:00 local time instead of drifting an hour, as it would if the times were stored in UTC.

```
BEGIN:VEVENT
UID:4f9c…@privacykit.dev
DTSTAMP:20261218T013000Z
DTSTART;TZID=Australia/Sydney:20270107T100000
DTEND;TZID=Australia/Sydney:20270107T110000
SUMMARY:Quarterly planning review
RRULE:FREQ=WEEKLY;COUNT=6
```

Each visit gets a random UID, kept while you edit, so downloading a corrected file and opening it updates the existing event in most calendars instead of duplicating it.

| Feature | .ics file | Google link | Outlook links |
|---|---|---|---|
| Time zone | Yes | Yes | Yes, sent as UTC |
| Repeats | Yes | Yes | First occurrence only |
| Reminder | Yes | No | No |
| Location, description, link | Yes | Yes | Yes |
| Apple Calendar | Yes | No | No |

## Use cases & limitations

Typical uses: a webinar or launch with an "Add to calendar" button on its page, a club fixture list that members import, a deadline sent to a team, or a link printed as a code with the [QR code generator](/tools/qr-code-generator/). When an event spans several cities, the [time zone converter](/tools/timezone-converter/) shows what the clock reads in each.

The file announces an event (`METHOD:PUBLISH`); it is not a meeting invitation, so there are no attendees or RSVPs. Repeat patterns are limited to every N days, weeks or months, without exceptions or rules like "second Tuesday". Monthly series that start on the 29th to 31st skip months lacking that day, as the standard specifies.

## Privacy note

The file and links are assembled in this tab. Nothing about your event is sent anywhere until you open a link, which passes the details to that calendar provider.
