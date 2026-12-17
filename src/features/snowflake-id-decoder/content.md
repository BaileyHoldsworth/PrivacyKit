---
name: Snowflake ID Decoder
title: 'Discord Snowflake to Timestamp: Snowflake ID Decoder | PrivacyKit'
description: Convert a Discord snowflake to a timestamp, or decode Twitter/X, Instagram and Mastodon IDs into dates and worker fields. Builds IDs for date-range searches too.
category: datetime
keywords:
  - discord snowflake to timestamp
  - snowflake id decoder
  - discord id to date
  - discord account creation date
  - twitter id to date
  - tweet id timestamp
  - x post id date
  - snowflake id generator
  - discord message id date
  - snowflake id converter
icon: snowflake
related:
  - unix-timestamp-converter
  - timezone-converter
  - date-calculator
  - uuid-generator
  - number-base-converter
  - jwt-decoder
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: 'How do I convert a Discord snowflake to a timestamp?'
    a: >-
      To convert a Discord snowflake to a timestamp, shift the ID right by 22
      bits and add 1420070400000, the number of milliseconds from 1970 to
      Discord's epoch on 1 January 2015. The result is a Unix time in
      milliseconds. For the ID `175928847299117063`, the shift gives
      41944705796, and adding the epoch gives 1462015105796, which is
      30 April 2016 at 11:18:25.796 UTC.
  - q: 'How do I find out when a Discord account or server was created?'
    a: >-
      A Discord account's creation time is encoded in its user ID, so
      decoding the ID gives the date. Turn on Developer Mode under User
      Settings > Advanced, right-click the user (or long-press on a phone)
      and choose Copy User ID, then paste it here. Servers, channels, roles
      and messages work the same way, because every Discord object ID is a
      snowflake.
  - q: 'How do I get the date of a tweet from its ID?'
    a: >-
      A tweet's date is in its ID: paste the post's link or the number after
      `/status/` and choose Twitter / X. Snowflake IDs use an epoch of 4
      November 2010, 01:42:54.657 UTC, and the first 41 bits after the sign
      bit count milliseconds from it. Tweets from before that day have small
      sequential IDs with no time inside, and the tool warns when an ID
      decodes too close to the epoch to be real.
  - q: 'Why are snowflake IDs sent as strings in JSON?'
    a: >-
      Snowflake IDs are sent as strings because they need up to 63 bits,
      while a JavaScript number is only exact up to 2⁵³ − 1
      (9,007,199,254,740,991). Parsing `175928847299117063` as a number
      silently rounds it to 175928847299117060, a different ID. That is why
      the Discord API returns IDs as strings and Twitter added `id_str`.
      This page reads every ID with `BigInt`, so no digit is ever lost.
  - q: 'What do the worker, process and increment fields mean?'
    a: >-
      The fields below the timestamp say which machine made the ID and keep
      IDs from the same millisecond apart. In Discord's layout, 5 bits name
      the internal worker, 5 bits the process and 12 bits count up within
      the millisecond, so one process can issue 4,096 unique IDs per
      millisecond. The values are internal details with no meaning outside
      the company, but they explain why two messages sent together never
      share an ID.
  - q: 'How do I search for messages between two dates using snowflakes?'
    a: >-
      To search a date range, build the smallest snowflake for the start
      time and the largest for the end time, then pass them as the API's
      lower and upper bounds. Discord's message history endpoint takes them
      as `after` and `before`; the X API uses `since_id` and `until_id`.
      Because the timestamp sits in the top bits, every ID created later
      than a given millisecond is numerically larger.
---

Turning a Discord snowflake to timestamp form takes one bit shift and one addition, and this page does it for whole lists of IDs and links, with presets for the Twitter/X, Instagram and Mastodon layouts as well.

## How to use

1. Choose the **Platform**. Discord is selected first; pasting a discord.com or x.com link switches the preset for you. **Custom epoch** lets you type the epoch of any other snowflake system.
2. Paste one ID per line, or whole links. Every long number in a link is decoded, so a Discord message link gives you the server, channel and message times in one go.
3. Read the table: creation time in UTC and in your own time zone, how long ago that was, and the worker or shard fields. A warning appears if an ID decodes to a date that cannot be right for that platform.
4. Check **Bit layout** to see the first ID split into its binary segments.
5. To go the other way, pick a date in **Build a snowflake** and copy the smallest or largest ID for that millisecond into an API filter.

## How it works

A snowflake ID is a 64-bit integer whose top bits count milliseconds since a chosen epoch and whose low bits identify the generator and a per-millisecond sequence. Twitter designed the scheme in 2010 so that thousands of servers could mint unique, roughly time-ordered IDs without asking a central database. Decoding is a right shift, a mask for each field, and the epoch added back.

The ID `175928847299117063` from Discord's own documentation, split into Discord's segments:

| Segment | Bits | Binary | Value |
|---|---|---|---|
| Timestamp | 42 | `000000100111000100000110010110101100000100` | 41944705796 |
| Worker ID | 5 | `00001` | 1 |
| Process ID | 5 | `00000` | 0 |
| Increment | 12 | `000000000111` | 7 |

Adding the epoch, 41944705796 + 1420070400000 = 1462015105796 ms, which is 2016-04-30 11:18:25.796 UTC. Building works in reverse: 1 January 2025 00:00 UTC is 1735689600000 ms; subtract the Discord epoch and shift left 22 bits to get `1323802873036800000`, with every lower field set to zero. Setting all 22 low bits to one gives the largest ID from that millisecond, `1323802873040994303`. All of this uses JavaScript `BigInt`, since ordinary numbers lose digits beyond 2⁵³.

| Platform | Epoch | Timestamp bits | Lower fields |
|---|---|---|---|
| Discord | 2015-01-01 00:00:00 UTC | 42 | worker 5, process 5, increment 12 |
| Twitter / X | 2010-11-04 01:42:54.657 UTC | 41 | datacenter 5, worker 5, sequence 12 |
| Instagram | 2011-08-24 21:07:01.721 UTC | 41 | shard 13, sequence 10 |
| Mastodon | 1970-01-01 (Unix) | 48 | sequence 16 |

## Use cases & limitations

People use this to check how old a Discord account is before trusting it, to date a deleted or undated post from its link, to debug ordering in an app that stores snowflakes, or to page through an API by time. For plain Unix seconds and milliseconds, the [Unix timestamp converter](/tools/unix-timestamp-converter/) is simpler.

Limits: a snowflake records when the ID was created, which for a message is when it was sent but for an edited post is still the original time. The Instagram preset follows the layout in Instagram's 2012 engineering post; IDs from other Meta systems may not. Mastodon's low 16 bits are partly a hash, so they carry no useful machine number. Several other systems (Sony's Sonyflake, for example) use 10 ms ticks rather than milliseconds, which the custom epoch option does not cover.
