---
name: Time Zone Converter
title: "Time Zone Converter & Meeting Planner | PrivacyKit"
description: "Free time zone converter that runs in your browser: search cities or abbreviations like EST and IST, compare zones on a 24-hour strip and share a link."
category: datetime
keywords:
  - time zone converter
  - timezone converter
  - time converter
  - convert time zones
  - meeting planner
  - time zone meeting planner
  - world clock
  - time difference
  - est to ist
  - pst to est
  - utc converter
  - time zone calculator
icon: world-longitude
related:
  - unix-timestamp-converter
  - cron-parser
  - what-is-my-ip
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: How does the converter know when daylight saving starts in each time zone?
    a: >-
      It doesn't ship its own table; it asks your browser. Every browser
      bundles the IANA time zone database through the built-in `Intl` API, with
      past and scheduled DST transitions for every zone. When you convert a
      date, the browser applies the offset in force *at that moment*, so a
      July conversion for Sydney uses AEST (UTC+10) while a January one uses
      AEDT (UTC+11).
  - q: Can I type EST, PST or IST instead of a city?
    a: >-
      Yes. About 50 common abbreviations are recognised, and each maps to a
      representative city zone rather than a fixed offset: EST and EDT both
      follow `America/New_York`, IST follows `Asia/Kolkata`, AEST and AEDT
      follow `Australia/Sydney`. That way a "PST" meeting in July is converted
      as PDT, which is what the sender's clock actually shows. Some letters are
      ambiguous (CST is also China Standard Time, IST is also Israel and
      Irish time), so if that matters, search for the city instead.
  - q: How do I find a meeting time that works across time zones?
    a: >-
      Use the 24-hour strip under the results. Each column is one hour of the
      chosen day in your source zone, each row shows what the clock reads in
      one of your zones, and green cells are 9 am to 5 pm local time. The line
      below the strip lists the start times where a one-hour meeting fits
      inside working hours everywhere. For Sydney and London in December, for
      example, there is no such hour, which is worth knowing before you send
      the invite. Click any column to move the meeting time there.
  - q: What does the +1d or −1d badge on a row mean?
    a: >-
      The same instant falls on a different calendar date in that zone than in
      your source zone. 8 pm Thursday in Los Angeles is already noon *Friday*
      in Tokyo, so Tokyo's row shows +1d. It is the detail that quietly ruins
      meeting invitations, which is why it gets a badge instead of a footnote.
  - q: What happens if I enter a time that doesn't exist, like 2:30 am on a spring-forward night?
    a: >-
      When clocks jump from 2:00 straight to 3:00, 2:30 never happens in that
      zone. The converter resolves it the way calendar apps do: it lands on
      the instant the clock actually reaches (3:30 that morning) and shows a
      note so the adjustment isn't silent. For the opposite case, an ambiguous
      time that occurs twice when clocks fall back, it uses the first
      (pre-transition) occurrence.
  - q: What's the difference between UTC and GMT?
    a: >-
      For converting a meeting time, nothing you will notice, since both mean zero
      offset. Technically GMT is a timezone historically tied to solar time at
      Greenwich, while UTC is the atomic-clock standard all zone offsets are
      defined against. Watch for people saying GMT when they mean UK time:
      London runs BST (UTC+1) from late March to late October.
  - q: Can I share a time zone comparison with someone?
    a: >-
      Yes. Once you change anything, the page address carries the time, the
      source zone and your list, for example
      `?t=2026-03-04T09:00&from=Europe/London&to=Asia/Kolkata,America/Chicago`.
      Press **Copy link** and whoever opens it sees the same comparison, worked
      out by their own browser.
  - q: Is my zone list saved anywhere, and does the tool work offline?
    a: >-
      The zones you add are kept in your browser's localStorage under a single
      key, so the list is waiting next visit, on this device only. Conversion
      makes no network requests at all: the time zone data is already inside
      your browser, so once the page has loaded everything works offline.
---

This time zone converter turns one date and time into the matching clock reading in as many other zones as you add, and lays a 24-hour strip beneath so you can see the whole day at once. It opens with your own zone and UTC already in the list.

## How to use

1. Set **Date and time**, or press **Set to now** for the current minute.
2. In **In time zone**, type where that reading comes from. A city ("Chicago"), an abbreviation ("CET"), an IANA name ("Asia/Kolkata") or an offset ("UTC+5:30") all bring up suggestions; arrow keys and Enter pick one.
3. Add the zones you want to compare in the same way under **Add a time zone to compare**, up to twenty.
4. Read the converted times. A **+1d** or **−1d** badge marks a zone that is already on a different calendar date.
5. Use the 24-hour strip to plan a call: green cells are working hours, amber cells are early morning or evening, and clicking a column moves the meeting there.
6. **Copy link** shares the exact comparison; **Copy all** copies the times as text.

## How it works

Nothing here ships its own time zone table. Each offset is read from the IANA database your browser already carries, through `Intl.DateTimeFormat`. That API turns an instant into a wall-clock reading, but a converter needs the reverse, so the tool reads the zone's offset near the requested moment, subtracts it, and runs a second pass so daylight-saving boundaries land on the right side.

Take 6:00 pm on 21 November 2026, entered as `Australia/Adelaide`. Adelaide observes daylight saving that month, so its offset is UTC+10:30. Subtracting it (18:00 minus 10 h 30 m) recovers 07:30 UTC as the real instant. From there every target is an addition: `Asia/Tokyo` at UTC+9 reads 4:30 pm the same day, and `America/Los_Angeles`, back on UTC−8 since 1 November, reads 11:30 pm on 20 November, so its row gets a **−1d** badge.

The strip repeats that arithmetic for each hour from midnight to 11 pm in the source zone. With Adelaide, Tokyo and Los Angeles, no hour is inside 9 to 5 in all three, and the line under the strip says so.

| You type | Zone used | Offset in January 2027 |
|---|---|---|
| EST | America/New_York | UTC−5 |
| PST | America/Los_Angeles | UTC−8 |
| IST | Asia/Kolkata | UTC+5:30 |
| CET | Europe/Berlin | UTC+1 |
| AEST | Australia/Sydney | UTC+11 (AEDT) |
| Mumbai | Asia/Kolkata | UTC+5:30 |

## Use cases & limitations

Scheduling is the everyday reach: fixing a call that lands sanely for a team split across three continents, or working out what "end of business Friday" in one office means in another. It also helps when a log line quotes a time in an unfamiliar zone. Pair it with the [Unix timestamp converter](/tools/unix-timestamp-converter/) when the source is an epoch number, or the [cron parser](/tools/cron-parser/) when you are working out when a scheduled job fires.

For the pairs people ask about most, there are ready-made pages with an hour-by-hour table and this year's clock-change dates: [EST to PST](/time/est-to-pst/), [AEST to PST](/time/aest-to-pst/), [EST to IST](/time/est-to-ist/) and [UTC to EST](/time/utc-to-est/).

The honest limit is that accuracy is only as fresh as your browser. DST rules are politics, not physics, and governments change them at short notice; a years-old browser can be wrong about a newly legislated transition. The strip also assumes a 9 to 5 working day everywhere, which is a convention, not a rule.

## Privacy note

Conversion runs entirely in the page and makes no network requests. The zone list lives in this browser's localStorage on this device only. A shared link carries the time and zone names in its address, which reaches our web host when the page loads, like any address; nothing else travels with it.
