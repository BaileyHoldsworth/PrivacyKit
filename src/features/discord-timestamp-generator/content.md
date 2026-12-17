---
name: Discord Timestamp Generator
title: "Discord Timestamp Generator with Live Preview | PrivacyKit"
description: A Discord timestamp generator for all seven <t:> styles, with a preview of each in your language and a reader that turns a pasted tag back into a date.
category: datetime
keywords:
  - discord timestamp generator
  - discord timestamp
  - discord time format
  - discord relative time
  - discord countdown
  - hammertime
  - discord unix timestamp
  - discord time zone converter
  - discord date format
  - timestamp tag discord
icon: brand-discord
related:
  - unix-timestamp-converter
  - timezone-converter
  - countdown-timer
  - date-calculator
  - stopwatch
  - snowflake-id-decoder
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I make a Discord timestamp?"
    a: >-
      A Discord timestamp is a tag such as `<t:1804325400:F>`, a Unix time
      plus a style letter, typed into an ordinary message. Pick the date,
      time and time zone of your event here, press **Copy** on the style
      you want and paste it into Discord. Before you send, the message box
      shows the raw tag; once sent, every reader sees the date in their own
      time zone.
  - q: "What do the Discord timestamp letters mean?"
    a: >-
      The Discord timestamp letter picks the display style: `t` short time,
      `T` long time with seconds, `d` short numeric date, `D` long date, `f`
      short date and time, `F` long date and time with the weekday, and `R`
      relative time such as "in 2 hours". A tag with no letter, like
      `<t:1804325400>`, displays as `f`.
  - q: "Why does a Discord timestamp show a different time for my friends?"
    a: >-
      A Discord timestamp is meant to show a different clock time to each
      reader: the tag stores one instant and every app converts it to that
      reader's own time zone. A raid at 8:30 pm in Sydney reads 09:30 in
      London and 4:30 AM in New York. If it looks wrong for everyone, the
      time zone picked when making the tag was wrong, so check the zone
      field here.
  - q: "How do I make a countdown in Discord?"
    a: >-
      A Discord countdown is the relative style, `R`: a tag such as
      `<t:1804325400:R>` reads "in 3 months" today and keeps updating
      until it says "in 5 minutes" and then "5 minutes ago". It is only
      text, though. It doesn't ping anyone at zero, so pair it with an
      event or a reminder bot if people need an alert.
  - q: "Where do Discord timestamps work?"
    a: >-
      Discord timestamps render in ordinary messages and in the description
      and field values of bot embeds. Places that don't render message
      formatting, such as usernames, channel names and embed footers, show
      the raw tag instead. Timestamps also work in forum posts and threads,
      since those are messages too.
  - q: "How do I get the Unix time for a date?"
    a: >-
      The Unix time for a date is the number of seconds between that moment
      and 00:00:00 UTC on 1 January 1970, ignoring leap seconds. Midnight UTC
      on 1 January 2027 is 1798761600; midnight the same night in Sydney
      (UTC+11 in summer) came 11 hours earlier, at 1798722000. The generator
      shows the number in its first row with its own Copy button.
  - q: "How do I read the date in a timestamp tag?"
    a: >-
      A timestamp tag is read by turning its number back into a date, which
      the reader at the bottom of the tool does for you. Paste a single tag,
      a whole message containing several, or a bare number, and each
      timestamp is listed with its full date in your time zone, its
      relative time and its UTC equivalent. **Load** sends any of them up
      to the generator.
---

This Discord timestamp generator turns a date, a time and a time zone into the seven `<t:…>` tags Discord understands, and previews each one the way it will look in chat.

## How to use

1. Set the **Date** and **Time** of your event, then choose the **time zone** that date and time are in. It starts on your own zone and the next whole hour.
2. Use **Now**, **+1 hour**, **+1 day** or **+1 week** to step the moment without retyping it.
3. Read down the list: each row has the style's name, the tag to paste and a preview. Press **Copy** on the row you want and paste the tag into a Discord message.
4. Change the preview language to see the tag as a reader in the US, the UK, Germany, France, Spain, Brazil or Japan would.
5. To check a tag someone else posted, paste it (or the whole message) under **Read a timestamp tag**.

## How it works

A Discord timestamp stores a Unix time, the count of seconds since 00:00:00 UTC on 1 January 1970, and each reader's app formats that single number in their own time zone and language. The generator's job is the first half: finding the exact instant your local date and time refer to. It asks the browser's built-in time zone database for the zone's UTC offset at that moment, daylight saving included, and subtracts it.

Take a raid planned for 8:30 pm on Saturday 6 March 2027 in Sydney. Sydney is on daylight time then, UTC+11, so the instant is 09:30 UTC, which is 1804325400 seconds after the 1970 epoch. The tags are the same for everyone, while the display changes with each reader's settings:

| Style | Tag | US English, New York | UK English, London |
|---|---|---|---|
| Short time | `<t:1804325400:t>` | 4:30 AM | 09:30 |
| Long time | `<t:1804325400:T>` | 4:30:00 AM | 09:30:00 |
| Short date | `<t:1804325400:d>` | 03/06/2027 | 06/03/2027 |
| Long date | `<t:1804325400:D>` | March 6, 2027 | 6 March 2027 |
| Short date/time | `<t:1804325400:f>` | March 6, 2027 4:30 AM | 6 March 2027 09:30 |
| Long date/time | `<t:1804325400:F>` | Saturday, March 6, 2027 4:30 AM | Saturday, 6 March 2027 09:30 |
| Relative | `<t:1804325400:R>` | in 3 months | in 3 months |

The relative row was read in mid-December 2026 and rounds in coarse steps: from 26 days away the preview reads "in 1 month", and from 320 days "in 1 year". If you pick a time that daylight saving skips, such as 2:30 am on the morning clocks spring forward, the tool says so and uses the first real time after the gap.

## Use cases & limitations

Server admins post event start times once instead of listing five time zones, gaming groups schedule raids and tournaments, and moderators mark when a giveaway or a vote closes with a live `R` countdown. For converting a time between particular cities, the [timezone converter](/tools/timezone-converter/) shows several zones side by side, and the [Unix timestamp converter](/tools/unix-timestamp-converter/) handles milliseconds and ISO 8601 strings.

The preview copies Discord's documented formats using your browser's date formatting, so the wording can differ slightly from a given Discord app version, especially in the relative style and in languages other than English. Tags hold whole seconds, so sub-second times are rounded down. Readers see the format of the language set in their Discord app, not their browser, so the preview language menu is an approximation of what a given reader gets.
