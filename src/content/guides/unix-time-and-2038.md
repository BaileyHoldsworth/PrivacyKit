---
title: Unix Time and the Year 2038 Problem
description: What a Unix timestamp counts, why it skips leap seconds, how to tell seconds from milliseconds, and why 32-bit time runs out at 03:14:07 UTC on 19 January 2038.
tools:
  - unix-timestamp-converter
  - date-calculator
relatedGuides:
  - cron-expressions-guide
  - jwt-security-mistakes
updated: 2026-12-17
---

A Unix timestamp is the number of seconds elapsed since 00:00:00 UTC on 1 January 1970, the Unix epoch, with leap seconds left out, so `1797465600` means midnight UTC on 17 December 2026. The year 2038 problem arises when that count is stored in a signed 32-bit integer: the largest value it can hold, 2,147,483,647, falls at 03:14:07 UTC on 19 January 2038, and one second later the number wraps to a negative value that reads as December 1901.

## One number, no time zones

POSIX defines "seconds since the Epoch" with a single formula built from the year, day of the year, hour, minute and second in UTC, and adds one blunt rule: every day is accounted for by exactly 86,400 seconds. The result has no time zone and no daylight saving. The same instant has the same timestamp in Perth, London and Chicago; only its display changes. That is why logs, databases, APIs and the `iat` and `exp` claims inside a JSON Web Token all store time this way, and why the [Unix timestamp converter](/tools/unix-timestamp-converter/) shows one instant as local time, UTC and ISO 8601 side by side.

## Leap seconds are left out

Earth's rotation is slightly irregular, so between 1972 and 2016 timekeepers inserted 27 leap seconds into UTC to keep clocks in step with the sun. International Atomic Time (TAI) has been 37 seconds ahead of UTC since 1 January 2017, and the IERS confirmed in Bulletin C 72 (July 2026) that no leap second will be added at the end of December 2026.

Because a POSIX day is always 86,400 seconds, a leap second has no number of its own. The last one, 23:59:60 UTC on 31 December 2016, fell between `1483228799` (23:59:59) and `1483228800` (midnight on 1 January 2017). Systems either repeated a second or, like Google's servers, smeared the extra second across 24 hours by running their clocks fractionally slow. Two consequences follow. Subtracting two timestamps that straddle a leap second undercounts the real elapsed time by one second per leap. And from 1970 to now, 27 more seconds have physically passed than the timestamps suggest. For almost all software that is the right trade: calendar arithmetic stays simple, and every minute has 60 seconds. In 2022 the General Conference on Weights and Measures voted to let UTC drift further from Earth's rotation by 2035, which in practice retires leap seconds altogether.

## Seconds or milliseconds: count the digits

Different platforms count in different units, and mixing them up is the most common timestamp bug:

| Unit | Digits today | Midnight UTC, 17 December 2026 | Typical sources |
| --- | --- | --- | --- |
| Seconds | 10 | `1797465600` | `date +%s`, PHP `time()`, Go `Unix()`, JWT claims |
| Milliseconds | 13 | `1797465600000` | JavaScript `Date.now()`, Java `currentTimeMillis()` |
| Microseconds | 16 | `1797465600000000` | Go `UnixMicro()`, BigQuery `UNIX_MICROS()` |

Ten-digit second counts run from 1,000,000,000 (9 September 2001) to 9,999,999,999 (20 November 2286), so for any date a living person cares about, ten digits means seconds and thirteen means milliseconds.

Get it wrong and the failure is dramatic rather than subtle. In JavaScript, `new Date(1797465600)` treats the seconds as milliseconds and lands on 21 January 1970 at 19:17:45.600 UTC. The reverse mistake is worse: putting `Date.now()` into a JWT's `exp` claim, which RFC 7519 defines in seconds, produces a token that expires in June of the year 58929.

## Converting by hand

Two conversions show the arithmetic the tools do for you.

**Timestamp to date: `1800000000`.** Divide by 86,400: that is 20,833 whole days with 28,800 seconds left over, and 28,800 seconds is exactly 8 hours. Now find day 20,833. The 57 years from 1970 to 2026 contain 14 leap days (1972 through 2024), so 1 January 2027 is day 57 × 365 + 14 = 20,819. Day 20,833 is 14 days later: **15 January 2027, 08:00:00 UTC**, which is 7:00 pm daylight time in Sydney. That is when the counter passes 1.8 billion.

**Date to timestamp: 17 December 2026, 00:00 UTC.** The 56 full years from 1970 to 2025 hold 14 leap days, giving 56 × 365 + 14 = 20,454 days. In 2026, January to November add 334 days and December adds 16 more before the 17th, so the total is 20,454 + 350 = 20,804 days. Multiply by 86,400 and you get **1,797,465,600**.

## Where 03:14:07 comes from

For decades the C type `time_t` was a signed 32-bit integer on most systems. Its largest value is 2³¹ − 1 = 2,147,483,647 seconds, which is 24,855 days plus 3 hours, 14 minutes and 7 seconds after the epoch. Add one more second and the value no longer fits. In two's complement arithmetic it wraps to −2,147,483,648, which a date library reads as 68 years before 1970. You can reproduce it in a browser console, because JavaScript's bitwise operators truncate to signed 32-bit:

```js
const last = 2 ** 31 - 1;                 // 2147483647
new Date(last * 1000).toISOString();      // "2038-01-19T03:14:07.000Z"
const next = (last + 1) | 0;              // -2147483648
new Date(next * 1000).toISOString();      // "1901-12-13T20:45:52.000Z"
```

That `| 0` is worth remembering. JavaScript numbers are 64-bit floats and safe for timestamps for millions of years, but code that writes `Math.floor(Date.now() / 1000) | 0` to round a value has quietly reintroduced the 2038 bug. Storing the count as an unsigned 32-bit integer instead pushes the limit to 06:28:15 UTC on 7 February 2106, at the price of not representing any date before 1970.

## What has been fixed

The real fix is a 64-bit `time_t`, which lasts roughly 292 billion years. Most of the world already has it:

- **64-bit operating systems.** 64-bit builds of Linux, macOS and the BSDs use a 64-bit `time_t`, OpenBSD moved its 32-bit platforms over in 2014, and Microsoft's C runtime has defaulted to 64-bit time since Visual C++ 2005.
- **The standard itself.** POSIX.1-2024 now requires `time_t` to be at least 64 bits wide.
- **32-bit Linux.** Linux 5.6, released in March 2020, was the first kernel that could serve as the base for a 32-bit system meant to run past 2038. User space has to be rebuilt to match: musl 1.2.0 switched to 64-bit `time_t` in 2020, and glibc 2.34 (2021) supports it when programs are compiled with `_TIME_BITS=64`, although that release kept 32-bit as the default.
- **Distributions.** Debian 13 rebuilt its 32-bit ARM ports (armel and armhf) with 64-bit `time_t`, deliberately leaving i386 on 32-bit so old x86 binaries keep running.
- **Filesystems.** ext4 with 256-byte inodes stores extra timestamp bits and lasts until 2446, and XFS gained a "bigtime" format in Linux 5.10 that runs to 2486.

## What is still exposed

The remaining risk sits where software is old, embedded or stored:

- **Long-lived 32-bit devices.** Routers, industrial controllers, building management systems, cars and medical equipment often run an older 32-bit kernel and C library, stay in service for decades and rarely receive firmware updates.
- **Data formats and schemas.** A 32-bit field in a file format, network protocol or database column does not grow because the OS did. MySQL's `TIMESTAMP` column type still has a documented range ending at 03:14:07 UTC on 19 January 2038; `DATETIME` runs to the year 9999.
- **Application code.** An `int` holding seconds in Java, C or C#, or a cast like `(int)time(NULL)`, carries the limit with it regardless of the platform.
- **Dates computed ahead.** From 17 December 2026 the boundary is 4,051 days, about 11.1 years, away. The [date calculator](/tools/date-calculator/) will confirm that span. Any contract end date, certificate expiry, loan schedule or "valid until" field more than eleven years out already crosses 2038 today, so the bug can appear in 2026 rather than waiting for 2038.

## Testing your own systems for 2038

Audit storage first: search schemas for 32-bit integer time columns and MySQL `TIMESTAMP` fields, and check any binary format your systems write. In C, print `sizeof(time_t)` on each build target; anything other than 8 needs attention. Run integration tests with the clock set past 2038 in a disposable container or VM, using a tool such as libfaketime, and include a stored date such as 1 March 2039 in your test fixtures. Finally, paste `2147483647` and `2147483648` into the timestamp converter: the first should read 19 January 2038 and the second one second later, not 1901. If your own system disagrees, you have found the bug while it is still cheap to fix.

## Sources

- [POSIX.1-2024, Base Definitions, section 4.19: Seconds Since the Epoch](https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap04.html)
- [POSIX.1-2024, sys/types.h: time_t width requirement](https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/sys_types.h.html)
- [IERS Bulletin C (leap second announcements)](https://hpiers.obspm.fr/iers/bul/bulc/bulletinc.dat)
- [RFC 7519: JSON Web Token, NumericDate definition](https://www.rfc-editor.org/rfc/rfc7519)
- [Arnd Bergmann, "y2038: core, driver and file system changes" (Linux 5.6 pull request)](https://lkml.iu.edu/hypermail/linux/kernel/2001.3/05499.html)
- [MySQL 8.4 Reference Manual: The DATE, DATETIME, and TIMESTAMP Types](https://dev.mysql.com/doc/refman/8.4/en/datetime.html)
