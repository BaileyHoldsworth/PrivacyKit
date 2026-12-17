---
title: CIDR and Subnetting Explained
description: How a CIDR prefix maps to a subnet mask and host count, why /31 and /32 are special, a worked split of 192.168.10.0/24 into /26s, private ranges and IPv6 /64s.
tools:
  - subnet-calculator
  - what-is-my-ip
relatedGuides:
  - what-your-ip-reveals
  - regex-cheat-sheet
updated: 2026-12-17
---

CIDR notation writes a network as an address, a slash and a prefix length, as in `192.168.10.0/24`, where the number after the slash counts how many leading bits of the 32-bit address identify the network and the remaining bits number the hosts inside it. A /24 leaves 8 host bits, which gives 2⁸ = 256 addresses, of which 254 are usable once the network and broadcast addresses are set aside.

## From address classes to prefixes

Until 1993, IPv4 space was handed out in three fixed sizes, the classes: A (a /8), B (a /16) and C (a /24). An organisation that needed 2,000 addresses was too big for a class C and so received a class B of 65,536, wasting about 97% of it, and every class C added another entry to the internet's routing tables. Classless Inter-Domain Routing, introduced in RFC 1519 that year and now specified in RFC 4632, lets the boundary between network and host fall on any bit. The organisation above gets a /21, which is 2,048 addresses, and an ISP can advertise thousands of customer blocks as one short prefix. "Class C" survives only as slang for a /24.

## Prefix length to subnet mask

A subnet mask is the prefix written as 32 bits: ones for the network part, zeros for the host part. A /26 is 26 ones followed by 6 zeros:

```
11111111.11111111.11111111.11000000  =  255.255.255.192
```

For the octet where the boundary falls, the mask value is 256 minus the block size. A /26 has 6 host bits, a block size of 2⁶ = 64, and 256 − 64 = 192. That is why a mask octet can only ever be 0, 128, 192, 224, 240, 248, 252, 254 or 255. Invert the mask and you get the wildcard, here `0.0.0.63`, which Cisco ACLs and OSPF statements use instead.

To find the network an address belongs to, AND the address with the mask. Take host `192.168.10.150` in a /26. Only the last octet is interesting: 150 is `10010110`, 192 is `11000000`, and ANDing them keeps the top two bits, `10000000`, which is 128. So the host sits in `192.168.10.128/26`.

## Counting hosts, plus the /31 and /32 cases

A prefix of length *p* contains 2^(32 − p) addresses. On an ordinary LAN two of them are reserved: the all-zeros host part names the network itself, and the all-ones host part is the broadcast address. Usable hosts are therefore 2^(32 − p) − 2, which is where the familiar 254 for a /24 and 62 for a /26 come from.

Two prefixes break that rule:

- **/31, two usable addresses.** A /30 has been the classic size for a link between two routers, yet two of its four addresses go to network and broadcast, wasting half. RFC 3021 (December 2000) allows a /31 on point-to-point links and states that both addresses must be treated as hosts, so `10.0.0.0/31` gives the two ends `10.0.0.0` and `10.0.0.1`, with no broadcast address at all.
- **/32, one address.** A /32 is a single host: a loopback interface on a router, a static host route, or a firewall rule that admits exactly one machine, such as `203.0.113.7/32`.

## Worked example: one /24 into four /26s

An office holds `192.168.10.0/24` and wants four separate VLANs (staff, guest Wi-Fi, printers and cameras, servers) with up to 60 devices each. Borrowing 2 bits from the host part gives 2² = 4 subnets. Each keeps 6 host bits: 64 addresses, 62 usable, mask `255.255.255.192`. Because the block size is 64, the network addresses step through the last octet in 64s:

| Subnet | First host | Last host | Broadcast |
| --- | --- | --- | --- |
| `192.168.10.0/26` | .1 | .62 | .63 |
| `192.168.10.64/26` | .65 | .126 | .127 |
| `192.168.10.128/26` | .129 | .190 | .191 |
| `192.168.10.192/26` | .193 | .254 | .255 |

The router interface for each VLAN conventionally takes the first host: .1, .65, .129 and .193. Older textbooks would discard the first and last subnets, the "subnet zero" and "all-ones subnet", leaving only two. RFC 1878 called that practice obsolete in 1995, and modern equipment uses all four.

Sizes do not have to match. If guest Wi-Fi needs 120 addresses and the others far fewer, use a /25 for guests at `.0` (126 usable), a /26 at `.128` and two /27s at `.192` and `.224` (30 usable each). The one firm rule is alignment: every block must start on a multiple of its own size, so a /27 can begin at .192 or .224 but never at .200.

## CIDR reference table

| Prefix | Subnet mask | Addresses | Usable hosts |
| --- | --- | --- | --- |
| /8 | 255.0.0.0 | 16,777,216 | 16,777,214 |
| /12 | 255.240.0.0 | 1,048,576 | 1,048,574 |
| /16 | 255.255.0.0 | 65,536 | 65,534 |
| /20 | 255.255.240.0 | 4,096 | 4,094 |
| /22 | 255.255.252.0 | 1,024 | 1,022 |
| /23 | 255.255.254.0 | 512 | 510 |
| /24 | 255.255.255.0 | 256 | 254 |
| /25 | 255.255.255.128 | 128 | 126 |
| /26 | 255.255.255.192 | 64 | 62 |
| /27 | 255.255.255.224 | 32 | 30 |
| /28 | 255.255.255.240 | 16 | 14 |
| /29 | 255.255.255.248 | 8 | 6 |
| /30 | 255.255.255.252 | 4 | 2 |
| /31 | 255.255.255.254 | 2 | 2 (RFC 3021) |
| /32 | 255.255.255.255 | 1 | 1 |

Each step down the table halves the block. For any prefix not listed, the [subnet calculator](/tools/subnet-calculator/) gives the mask, wildcard, range and host count, and it applies the /31 and /32 rules rather than the generic formula.

## Private and shared ranges

RFC 1918 (1996) set aside three blocks that are never routed on the public internet, so any network may reuse them behind NAT:

| Block | Range | Addresses |
| --- | --- | --- |
| `10.0.0.0/8` | 10.0.0.0 to 10.255.255.255 | 16,777,216 |
| `172.16.0.0/12` | 172.16.0.0 to 172.31.255.255 | 1,048,576 |
| `192.168.0.0/16` | 192.168.0.0 to 192.168.255.255 | 65,536 |

The middle one catches people out: a /12 runs all the way to 172.31.255.255, so `172.20.5.9` is private while `172.32.0.1` is a public address.

A fourth range matters at home. RFC 6598 reserves `100.64.0.0/10` (100.64.0.0 to 100.127.255.255) for carrier-grade NAT. If your router's WAN address falls inside it, your ISP is sharing one public IPv4 address among many customers, and [What Is My IP](/tools/what-is-my-ip/) will show a different address from the one on your router's status page. It also explains why inbound port forwarding usually fails on such a connection.

When you choose a private range for an office, avoid `192.168.0.0/24` and `192.168.1.0/24`. Most home routers already use them, so a staff member connecting over VPN from home ends up with two networks claiming the same addresses, and traffic for the office goes nowhere. A less common block, such as a /24 carved from `10.42.0.0/16`, sidesteps the clash.

## IPv6 and the /64 boundary

IPv6 addresses are 128 bits, and RFC 4291 requires the interface identifier of most unicast addresses to be 64 bits long. In practice every LAN is a /64, whether it holds three devices or three thousand: 2⁶⁴ is 18,446,744,073,709,551,616 addresses per subnet. Stateless address autoconfiguration (SLAAC) depends on that fixed 64-bit host part, so making a LAN smaller than a /64 breaks it.

Subnetting therefore happens in the bits above 64. A site delegated a /56 has 2⁸ = 256 LANs to number, and a /48 has 65,536. IPv6 has no broadcast address, so the "minus two" rule disappears; the one common exception to /64 is a /127 on links between routers, described in RFC 6164.

## Sources

- [RFC 4632: Classless Inter-domain Routing (CIDR)](https://www.rfc-editor.org/rfc/rfc4632)
- [RFC 1918: Address Allocation for Private Internets](https://www.rfc-editor.org/rfc/rfc1918)
- [RFC 3021: Using 31-Bit Prefixes on IPv4 Point-to-Point Links](https://www.rfc-editor.org/rfc/rfc3021)
- [RFC 1878: Variable Length Subnet Table For IPv4](https://www.rfc-editor.org/rfc/rfc1878)
- [RFC 6598: IANA-Reserved IPv4 Prefix for Shared Address Space](https://www.rfc-editor.org/rfc/rfc6598)
- [RFC 4291: IP Version 6 Addressing Architecture](https://www.rfc-editor.org/rfc/rfc4291)
