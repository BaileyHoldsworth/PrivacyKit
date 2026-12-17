---
name: IP to Decimal Converter
title: 'IP to Decimal Converter: IPv4 & IPv6 Notations | PrivacyKit'
description: Convert an IP address to decimal, hex, octal or binary and back, expand or compress IPv6, get the reverse DNS name and check if it is private. No lookups.
category: network
keywords:
  - ip to decimal
  - ip address converter
  - decimal to ip
  - ip to integer
  - ip to hex
  - ip to binary
  - ipv6 expand
  - ipv6 compress
  - in-addr.arpa
  - private ip address checker
  - ipv4 mapped ipv6
icon: world-code
related:
  - subnet-calculator
  - what-is-my-ip
  - dns-lookup
  - whois-lookup
  - number-base-converter
  - webrtc-leak-test
  - spf-dmarc-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I convert an IP address to decimal?"
    a: >-
      To convert an IPv4 address to decimal, multiply the first number by
      16,777,216, the second by 65,536, the third by 256, and add all four.
      For 192.168.1.10 that is 3,221,225,472 + 11,010,048 + 256 + 10 =
      3,232,235,786. Those multipliers are 256³, 256² and 256, because each
      part of the address is one byte.
  - q: "How do I convert a decimal number back to an IP address?"
    a: >-
      A decimal number converts back to an IPv4 address by repeated division
      by 256: the remainders, read from last to first, are the four parts.
      3,232,235,786 divided by 16,777,216 is 192 with 11,010,314 left over;
      that divided by 65,536 is 168 with 266 left; 266 is 1 × 256 + 10, so
      the address is 192.168.1.10. Paste the number into the converter to
      skip the arithmetic.
  - q: "Is 192.168.x.x a private IP address?"
    a: >-
      Every 192.168.x.x address is private: 192.168.0.0/16 is one of the
      three blocks RFC 1918 sets aside for private networks, along with
      10.0.0.0/8 and 172.16.0.0/12. Routers on the internet drop them, so
      they only work inside a home or company network. 100.64.0.0/10 looks
      similar but is reserved for carrier-grade NAT, not for your own use.
  - q: "What is an IPv4-mapped IPv6 address?"
    a: >-
      An IPv4-mapped IPv6 address is an IPv4 address written inside the
      IPv6 block ::ffff:0:0/96, such as ::ffff:192.168.1.10. Dual-stack
      software uses it so a single IPv6 socket can talk to IPv4 peers, which
      is why server logs sometimes show client addresses in this form. The
      last 32 bits are the IPv4 address unchanged.
  - q: "How do you expand or compress an IPv6 address?"
    a: >-
      An IPv6 address is expanded by writing all eight groups as four hex
      digits each, and compressed under RFC 5952 by dropping leading zeros
      and replacing the longest run of two or more all-zero groups with ::.
      So 2001:0db8:0000:0000:0001:0000:0000:0001 compresses to
      2001:db8::1:0:0:1; when two runs tie, the first is shortened.
  - q: "What is the reverse DNS name of an IP address?"
    a: >-
      The reverse DNS name of an IPv4 address is its four parts in reverse
      order followed by in-addr.arpa, so 192.0.2.33 becomes
      33.2.0.192.in-addr.arpa; a PTR record at that name gives the host name.
      IPv6 uses all 32 hex digits, reversed and dot-separated, under
      ip6.arpa. The converter builds the name but does not look it up.
  - q: "Why does a browser open http://3232235786/?"
    a: >-
      A browser opens http://3232235786/ because the URL standard accepts an
      IPv4 address written as one decimal, hex or octal number, so that link
      goes to 192.168.1.10. Phishing messages use the trick to hide where a
      link leads. Paste any odd-looking host into the converter to see the
      address behind it.
---

This IP to decimal converter rewrites one address in every notation software uses: dotted decimal, a single integer, hex, octal, binary, IPv4-mapped IPv6 and the reverse DNS name. It also expands and compresses IPv6 addresses and says which reserved range, if any, an address belongs to.

## How to use

1. Type or paste the address into **IP address**. Dotted decimal, a plain integer, `0x` hex, dotted hex, octal, binary and any IPv6 form are recognised automatically, as are brackets and a `%eth0` zone suffix.
2. If the guess is wrong, choose the notation under **Read as**. The line under the field always says how the input was read, and warns when leading zeros could mean octal.
3. Check the stats: version, the range the address falls in (with the RFC that defines it), its legacy class or type, and whether it can be reached from the public internet.
4. Copy any row from **The same address, written every way**. For an IPv6 address you get the compressed and expanded forms, the 128-bit integer, binary and the ip6.arpa name, plus any IPv4 address embedded in it.

## How it works

An IPv4 address is a 32-bit number, and dotted decimal writes it as four bytes, so converting it to a single decimal means weighting each byte by a power of 256 and adding. Take 172.16.254.3:

| Part | Weight | Product |
|---|---|---|
| 172 | 256³ = 16,777,216 | 2,885,681,152 |
| 16 | 256² = 65,536 | 1,048,576 |
| 254 | 256 | 65,024 |
| 3 | 1 | 3 |

The sum is 2,886,794,755. Hex works per byte (172 is AC, 16 is 10, 254 is FE, 3 is 03), giving 0xAC10FE03, and binary writes each byte as eight bits. Every row in the tool is printed from that one integer, held as a JavaScript BigInt so IPv6's 128 bits stay exact.

IPv6 is eight 16-bit groups. [RFC 5952](https://www.rfc-editor.org/rfc/rfc5952) fixes one text form so that equal addresses compare equal as strings: lowercase hex, no leading zeros, and the longest run of two or more zero groups replaced by `::`. Reverse DNS names flip the order, because DNS reads from the most specific label: octets for IPv4 under in-addr.arpa, single hex digits for IPv6 under ip6.arpa.

Range detection checks the address against the IANA special-purpose registries, most specific block first:

| Block | Purpose | Defined in |
|---|---|---|
| 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16 | Private networks | [RFC 1918](https://www.rfc-editor.org/rfc/rfc1918) |
| 100.64.0.0/10 | Carrier-grade NAT | [RFC 6598](https://www.rfc-editor.org/rfc/rfc6598) |
| 127.0.0.0/8 | Loopback | [RFC 1122](https://www.rfc-editor.org/rfc/rfc1122) |
| 169.254.0.0/16 | Link-local | [RFC 3927](https://www.rfc-editor.org/rfc/rfc3927) |
| 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 | Documentation | [RFC 5737](https://www.rfc-editor.org/rfc/rfc5737) |
| 224.0.0.0/4 | Multicast | [RFC 5771](https://www.rfc-editor.org/rfc/rfc5771) |
| fc00::/7 | Unique local (IPv6 private) | [RFC 4193](https://www.rfc-editor.org/rfc/rfc4193) |
| fe80::/10 | IPv6 link-local | [RFC 4291](https://www.rfc-editor.org/rfc/rfc4291) |
| 2001:db8::/32, 3fff::/20 | IPv6 documentation | [RFC 3849](https://www.rfc-editor.org/rfc/rfc3849), [RFC 9637](https://www.rfc-editor.org/rfc/rfc9637) |

## Use cases & limitations

Databases often store addresses as integers (MySQL's `INET_ATON` returns exactly the decimal shown here), so this is a quick way to read a log or write a query. Mail and DNS administrators use the reverse name when setting up PTR records, and security analysts use it to decode links that hide an address as a single number. To work with a whole block rather than one address, the [subnet calculator](/tools/subnet-calculator/) gives the network, broadcast and host range.

It converts notation only. Nothing is looked up, so there is no owner, location or host name; the [DNS lookup](/tools/dns-lookup/) tool resolves names and the [WHOIS lookup](/tools/whois-lookup/) shows who holds an address block. Shorthand such as `10.1` (which some tools expand to 10.0.0.1) is rejected because programs disagree on its meaning. Classes A to E are shown for reference only: classless routing replaced them in 1993, so a “Class B” address may well sit in a /24.
