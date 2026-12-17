---
name: MB to GB Converter
title: 'MB to GB Converter: Data Sizes, GiB & Transfer Time | PrivacyKit'
description: Convert MB to GB, TB, GiB, bits and bytes as you type, see why a 1 TB drive shows as 931 GB in Windows, and work out download time from a speed in Mbps.
category: math
keywords:
  - mb to gb
  - mb to gb converter
  - gb to mb
  - data storage converter
  - data size converter
  - gib to gb
  - tb to gb
  - kb to mb
  - bytes converter
  - mbps to mb/s
  - download time calculator
icon: database
related:
  - number-base-converter
  - number-to-words
  - image-compressor
  - subnet-calculator
  - word-counter
  - unit-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How many MB are in a GB?"
    a: >-
      A gigabyte holds 1,000 megabytes in the decimal units that drive makers,
      phone makers and macOS use. Software that counts in powers of two, such
      as Windows File Explorer, means 1,024 when it says MB and GB; those
      units are properly called mebibytes (MiB) and gibibytes (GiB). So 2,500
      MB is 2.5 GB, while 2,500 MiB is 2.44 GiB.
  - q: "Why does my 1 TB drive only show 931 GB?"
    a: >-
      A 1 TB drive shows 931 GB because the maker counts 1,000,000,000,000
      bytes as a terabyte, while Windows divides by 1,073,741,824 (1,024³)
      and still writes GB. The result, 931.32 GiB, is the same number of
      bytes in a bigger unit; nothing is missing. macOS has counted in
      decimal since version 10.6 in 2009, so it reports the full 1 TB.
  - q: "What is the difference between GB and GiB?"
    a: >-
      A GB (gigabyte) is 1,000,000,000 bytes and a GiB (gibibyte) is
      1,073,741,824 bytes, about 7.4% more. The binary prefixes kibi, mebi,
      gibi and tebi were introduced by the IEC in 1998 so that each symbol
      would mean one thing, but many programs still write GB for both. RAM is
      always sold in binary sizes; drives and network speeds use decimal.
  - q: "How do I convert Mbps to MB/s?"
    a: >-
      To convert Mbps to MB/s, divide by 8, because Mbps counts megabits and
      MB/s counts megabytes, and a byte is 8 bits. A 100 Mbps connection
      moves at most 12.5 MB/s, and a 1 Gbps link 125 MB/s. Real downloads
      come in a few percent lower once TCP/IP headers are taken out, which
      the Overhead option in the transfer calculator accounts for.
  - q: "How long does it take to download 1 GB?"
    a: >-
      Downloading 1 GB takes 80 seconds at 100 Mbps: 1 GB is 8,000 megabits,
      and 8,000 ÷ 100 = 80. At 25 Mbps the same file takes 5 minutes 20
      seconds, and at 1 Gbps 8 seconds. Those are line-rate figures; with 5%
      protocol overhead add about 5% to each, and a slow server or busy Wi-Fi
      can add far more.
  - q: "Is a kilobyte 1,000 or 1,024 bytes?"
    a: >-
      A kilobyte is 1,000 bytes under the SI and IEC definitions, and the
      1,024-byte unit is a kibibyte (KiB). Older software, Windows and the
      JEDEC memory standard still use KB for 1,024 bytes, so the answer in
      practice depends on who wrote the number. This converter keeps the two
      apart: kB means 1,000 and KiB means 1,024.
---

This MB to GB converter turns an amount of data into every common unit at once, from bits to petabytes, keeping the 1,000-based and 1,024-based units apart. A second calculator turns a file size and a connection speed into a download or upload time.

## How to use

1. Type a number into **Value** and pick the **From** and **To** units. Results update as you type; **Swap** flips the direction, so MB to GB becomes GB to MB.
2. Read the big figure, then the line below it: when both units have a binary twin, it gives the answer for software that counts in 1,024s, which is usually what people mean when two numbers disagree.
3. For a drive size in decimal units, the note under the result shows what Windows will report for it.
4. Scan **The same amount in every unit** for the other 15 units; the target unit is highlighted, and **Copy** takes the whole list.
5. Under **Transfer time**, enter a file size and a connection speed. Mbps is what internet plans quote; MB/s is what download managers and Steam show. Pick an overhead if you want a realistic rather than ideal figure.

## How it works

A data size conversion multiplies by the size of the source unit in bits and divides by the size of the target unit. The trap is that two sets of prefixes share the same letters. Decimal (SI) prefixes step by 1,000: a megabyte is 1,000,000 bytes. Binary prefixes step by 1,024: a mebibyte is 1,048,576 bytes. [NIST's page on binary prefixes](https://physics.nist.gov/cuu/Units/binary.html) sets out both systems.

Every unit here is stored as a whole number of bits, and your input is read as an exact fraction, so the arithmetic is done in BigInt and nothing is rounded until the answer is printed to 10 significant figures. That is why 1 PiB comes out as exactly 9,007,199,254,740,992 bits rather than an approximation.

Worked through for a drive sold as 1 TB: the maker means 1,000,000,000,000 bytes. Windows divides by 1,024 three times, by 1,073,741,824 in total, to get 931.32, and labels it GB although the unit is really GiB. The same gap grows with size:

| Sold as | Bytes | Windows shows |
|---|---|---|
| 128 GB | 128,000,000,000 | 119.2 GB |
| 256 GB | 256,000,000,000 | 238.4 GB |
| 512 GB | 512,000,000,000 | 476.8 GB |
| 1 TB | 1,000,000,000,000 | 931.3 GB |
| 2 TB | 2,000,000,000,000 | 1.82 TB |
| 4 TB | 4,000,000,000,000 | 3.64 TB |

Transfer time is size in bits divided by speed in bits per second. A 50 GB game is 400,000 megabits, so on a 100 Mbps plan it takes 400,000 ÷ 100 = 4,000 seconds, or 1 hour 6 minutes 40 seconds, at full line rate. The 5% overhead option stretches that to about 1 hour 10 minutes, which is closer to what a wired connection achieves.

## Use cases & limitations

Use it to check whether a 64 GB card will hold a 60 GB backup, to compare a cloud quota quoted in GiB with a plan quoted in GB, to size a download before leaving for the airport, or to settle why the drive in your new laptop looks smaller than the box promised. For a number in hexadecimal or binary rather than a size, the [number base converter](/tools/number-base-converter/) is the right tool.

Limits worth knowing. Results are shown to 10 significant figures, so very long decimals are rounded for display, and an “about” appears when that happens. The drive note covers unit labelling only; formatting a drive also reserves space for the file system and recovery partitions, so the free space you see is a little lower again. Transfer times assume a steady speed. Real downloads are also limited by the server, by Wi-Fi signal and by other devices on the connection, none of which a calculator can know.
