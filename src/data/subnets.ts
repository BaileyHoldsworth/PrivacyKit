/**
 * Programmatic /subnet/<prefix>/ pages (/8 to /32) and the /subnet/ CIDR
 * cheat sheet (/0 to /32).
 *
 * Every number on those pages is computed here from the prefix length with
 * unsigned 32-bit arithmetic; nothing is typed by hand except the prose notes
 * and each page's example network, which is checked for alignment at build
 * time so a typo cannot produce a misaligned block.
 */

export const SUBNET_UPDATED = '2026-12-17';

/** Prefix lengths that get their own page. */
export const PAGE_PREFIXES: number[] = Array.from({ length: 25 }, (_, i) => i + 8);

// ------------------------------------------------------------------ math

export function maskOf(prefix: number): number {
  return prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
}

export function toDotted(n: number): string {
  return [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');
}

export function toBinary(n: number): string {
  return [24, 16, 8, 0].map((s) => ((n >>> s) & 255).toString(2).padStart(8, '0')).join('.');
}

export function toHex(n: number): string {
  return `0x${n.toString(16).padStart(8, '0')}`;
}

export function parseDotted(s: string): number {
  const parts = s.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
    throw new Error(`Bad IPv4 address: ${s}`);
  }
  return ((parts[0]! << 24) | (parts[1]! << 16) | (parts[2]! << 8) | parts[3]!) >>> 0;
}

export function totalAddresses(prefix: number): number {
  return 2 ** (32 - prefix);
}

/** Classic count, with the /31 (RFC 3021) and /32 exceptions. */
export function usableHosts(prefix: number): number {
  if (prefix === 32) return 1;
  if (prefix === 31) return 2;
  return totalAddresses(prefix) - 2;
}

export interface Block {
  network: number;
  broadcast: number;
  first: number;
  last: number;
}

/** Network, broadcast and host range of the block that contains `addr`. */
export function blockOf(addr: number, prefix: number): Block {
  const mask = maskOf(prefix);
  const network = (addr & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  if (prefix >= 31) return { network, broadcast, first: network, last: broadcast };
  return { network, broadcast, first: network + 1, last: broadcast - 1 };
}

/** One row of the cheat sheet. */
export interface PrefixRow {
  prefix: number;
  mask: string;
  wildcard: string;
  binary: string;
  hex: string;
  total: number;
  usable: number;
  /** How many /24 networks the block spans (fractional below a /24). */
  per24: number;
}

export function prefixRow(prefix: number): PrefixRow {
  const m = maskOf(prefix);
  return {
    prefix,
    mask: toDotted(m),
    wildcard: toDotted(~m >>> 0),
    binary: toBinary(m),
    hex: toHex(m),
    total: totalAddresses(prefix),
    usable: usableHosts(prefix),
    per24: 2 ** (24 - prefix),
  };
}

export const ALL_PREFIXES: PrefixRow[] = Array.from({ length: 33 }, (_, p) => prefixRow(p));

/** "/24s" column text: whole counts, or "1/4" style fractions past /24. */
export function per24Text(row: PrefixRow): string {
  return row.prefix <= 24 ? row.per24.toLocaleString('en-AU') : `1/${2 ** (row.prefix - 24)}`;
}

/** Old classful names for the three prefix lengths that had one. */
export const CLASSFUL: Record<number, string> = { 8: 'Class A', 16: 'Class B', 24: 'Class C' };

/**
 * Addresses a cloud provider keeps for itself in every subnet, and the
 * subnet sizes it accepts. AWS and Azure each reserve five (network, the
 * router, two DNS/future addresses and the last one); Google Cloud reserves
 * four. Shown only for prefixes inside each provider's accepted range.
 */
export const CLOUD_RESERVED = [
  { name: 'AWS', reserved: 5, min: 16, max: 28 },
  { name: 'Azure', reserved: 5, min: 16, max: 29 },
  { name: 'Google Cloud', reserved: 4, min: 16, max: 29 },
] as const;

// ------------------------------------------------------------- prose notes

export interface PrefixNote {
  /** Network address of the worked example (must be aligned to the prefix). */
  example: string;
  /** Why that example: where the block shows up in real life. */
  exampleNote: string;
  /** Typical uses, one paragraph each. */
  uses: string[];
  /** Optional IPv6 comparison. */
  ipv6?: string;
}

export const PREFIX_NOTES: Record<number, PrefixNote> = {
  8: {
    example: '10.0.0.0',
    exampleNote: '10.0.0.0/8 is the largest of the three private ranges set aside by RFC 1918, so it is the /8 most people actually work with.',
    uses: [
      'On the public internet a /8 was the old Class A allocation, handed out whole in the 1980s and early 1990s: Apple still holds 17.0.0.0/8, and 127.0.0.0/8 is reserved in its entirety for loopback, so on Linux 127.0.0.2 answers just like 127.0.0.1.',
      'Inside an organisation, 10.0.0.0/8 is the usual parent block for an addressing plan. Nobody puts sixteen million hosts on one broadcast domain; the /8 is carved into /16s per site or cloud region and then into /24s or smaller per VLAN.',
    ],
    ipv6: 'IPv6 has no everyday equivalent of a /8. A typical allocation from a regional registry to an ISP is a /32 or /29, and even a /48 for a single site already holds 65,536 /64 LANs.',
  },
  9: {
    example: '10.128.0.0',
    exampleNote: '10.128.0.0/9 is the upper half of 10.0.0.0/8, and it is the range Google Cloud draws its auto-mode VPC subnets from, one /20 per region.',
    uses: [
      'A /9 is half of a /8. It appears mostly in large private addressing plans that split 10.0.0.0/8 down the middle, for example on-premises networks in 10.0.0.0/9 and cloud networks in 10.128.0.0/9, so a single route covers each side.',
    ],
  },
  10: {
    example: '100.64.0.0',
    exampleNote: '100.64.0.0/10 is the shared address space from RFC 6598, reserved for carrier-grade NAT between an ISP and its customers. Tailscale also assigns device addresses from it.',
    uses: [
      'If your router reports a WAN address between 100.64.0.0 and 100.127.255.255, your ISP is running carrier-grade NAT: you share a public address with other customers and cannot accept inbound connections without a relay or VPN.',
      'Private plans use a /10 as a quarter of 10.0.0.0/8, for example one block per continent with room to grow inside each.',
    ],
  },
  11: {
    example: '10.64.0.0',
    exampleNote: '10.64.0.0/11 is one of the eight /11 blocks inside 10.0.0.0/8; it is a neutral example rather than a reserved range.',
    uses: [
      'A /11 is rare as a configured subnet and common as a summary route: eight of them tile a /8, so an enterprise that gives each region or business unit an /11 can advertise one route per unit and keep routing tables short.',
    ],
  },
  12: {
    example: '172.16.0.0',
    exampleNote: '172.16.0.0/12 is the middle RFC 1918 private range, running from 172.16.0.0 to 172.31.255.255. It is a frequent source of confusion because 172.32.0.0 is already public address space.',
    uses: [
      'Docker picks its default bridge networks from 172.17.0.0/16 upward inside this /12, which is why container networks sometimes clash with corporate VPNs that also live in 172.16.0.0/12.',
      'Kubernetes clusters built with kubeadm default to a /12 for Service addresses (10.96.0.0/12), giving a little over a million ClusterIPs.',
    ],
  },
  13: {
    example: '10.200.0.0',
    exampleNote: '10.200.0.0/13 covers 10.200.0.0 to 10.207.255.255, eight consecutive /16 networks, which makes it a tidy aggregate for one region of a private plan.',
    uses: [
      'A /13 mostly appears as an aggregate: eight /16 site networks summarised into one route between regions or across a WAN. Large ISPs also announce blocks of this size on the public internet when their allocation is contiguous.',
    ],
  },
  14: {
    example: '10.4.0.0',
    exampleNote: '10.4.0.0/14 runs from 10.4.0.0 to 10.7.255.255. A /14 is the size Google Kubernetes Engine uses for a cluster\'s Pod range when you do not choose one.',
    uses: [
      'Container platforms like large /14 ranges because every Pod takes an address and each node reserves a slice up front (a /24 per node on GKE by default), so a /14 leaves room for about a thousand nodes.',
    ],
  },
  15: {
    example: '198.18.0.0',
    exampleNote: '198.18.0.0/15 is reserved by RFC 2544 for network benchmarking, so lab traffic generators can use real-looking addresses that will never collide with production.',
    uses: [
      'Outside benchmarking, a /15 is two /16s side by side, a common size for a cloud region or campus that has outgrown a single /16 and wants to keep one summary route.',
    ],
  },
  16: {
    example: '172.31.0.0',
    exampleNote: '172.31.0.0/16 is the CIDR block of every AWS account\'s default VPC, and /16 is also the largest block AWS accepts for a VPC.',
    uses: [
      'A /16 was the old Class B network. Today it is the standard size for a cloud VPC or a whole site: big enough to hold 256 /24 subnets, small enough to keep separate from the next site in a 10.0.0.0/8 plan.',
      'Two well-known /16s are 192.168.0.0/16, the RFC 1918 range home routers draw from, and 169.254.0.0/16, the link-local range a computer assigns itself when DHCP fails (shown as APIPA on Windows).',
    ],
    ipv6: 'The closest IPv6 habit is a /48 per site: it splits into 65,536 /64 subnets, the same count of networks a /16 gives you as single addresses.',
  },
  17: {
    example: '10.10.0.0',
    exampleNote: '10.10.0.0/17 is the lower half of 10.10.0.0/16, covering 10.10.0.0 to 10.10.127.255.',
    uses: [
      'Halving a /16 into two /17s is a common first cut in a VPC design: one half for public-facing subnets and load balancers, the other for private workloads, each still able to hold 128 /24s.',
    ],
  },
  18: {
    example: '10.20.64.0',
    exampleNote: '10.20.64.0/18 is the second quarter of 10.20.0.0/16, running from 10.20.64.0 to 10.20.127.255.',
    uses: [
      'A /16 split four ways gives /18s, which maps neatly onto three availability zones plus one spare block in a cloud region. Each /18 still holds 64 /24 networks.',
    ],
  },
  19: {
    example: '172.20.32.0',
    exampleNote: '172.20.32.0/19 runs from 172.20.32.0 to 172.20.63.255, the second of eight /19s in 172.20.0.0/16.',
    uses: [
      'Clusters where every Pod takes a real VPC address, as with the Amazon VPC CNI on EKS, burn through subnets quickly, so /19 node subnets (8,187 usable on AWS) are a common choice there.',
    ],
  },
  20: {
    example: '172.31.16.0',
    exampleNote: '172.31.16.0/20 is the second default subnet in an AWS default VPC: AWS splits 172.31.0.0/16 into /20s, one per availability zone. Google Cloud\'s auto-mode VPCs also give each region a /20.',
    uses: [
      'A /20 holds sixteen /24s and is a comfortable size for a cloud subnet that runs autoscaling groups, a busy container host pool, or a large office floor with wired, wireless and phone devices on one VLAN.',
    ],
  },
  21: {
    example: '10.50.8.0',
    exampleNote: '10.50.8.0/21 covers 10.50.8.0 to 10.50.15.255, eight consecutive /24s.',
    uses: [
      'Campus and conference Wi-Fi is the classic /21: two thousand addresses for phones and laptops that join and leave all day, with short DHCP leases so the pool recycles.',
    ],
  },
  22: {
    example: '10.1.4.0',
    exampleNote: '10.1.4.0/22 runs from 10.1.4.0 to 10.1.7.255. Notice that 10.1.5.0 and 10.1.6.255 are ordinary host addresses here, not network or broadcast addresses.',
    uses: [
      'A /22 is four /24s in one broadcast domain, used for large guest or student Wi-Fi networks. It is also a familiar public allocation: from 2012 until its IPv4 pool ran dry in 2019, RIPE NCC gave each new member one /22 from its last /8.',
    ],
  },
  23: {
    example: '192.168.2.0',
    exampleNote: '192.168.2.0/23 spans 192.168.2.0 to 192.168.3.255. Devices at 192.168.2.255 and 192.168.3.0 are valid hosts, which trips up anyone used to thinking in /24s.',
    uses: [
      'Moving a /24 to a /23 is the usual fix when a DHCP scope runs out: change the mask on the router and the clients, and the existing addresses stay valid while 256 more become available.',
    ],
  },
  24: {
    example: '192.168.1.0',
    exampleNote: '192.168.1.0/24 is the network many home routers create out of the box, with the router at 192.168.1.1 and DHCP handing out the rest.',
    uses: [
      'A /24 is the default building block of LANs and VLANs: one per floor, department or device class, with 254 usable addresses that are easy to read because the last octet is the host number.',
      'It is also the smallest prefix most networks accept in global BGP routing. Announce anything longer than a /24 to the internet and many providers will filter it, which is why /24 is the minimum block people buy or lease for multihoming.',
    ],
    ipv6: 'The IPv6 equivalent of "one LAN" is a /64, which every subnet uses regardless of how many devices it has, because stateless address autoconfiguration (SLAAC) expects 64 host bits.',
  },
  25: {
    example: '192.168.10.128',
    exampleNote: '192.168.10.128/25 is the upper half of 192.168.10.0/24, from .128 to .255.',
    uses: [
      'Splitting a /24 into two /25s gives two networks of 126 hosts each, for example staff in the lower half and guests in the upper half, without renumbering anything outside the original /24.',
    ],
  },
  26: {
    example: '10.0.0.64',
    exampleNote: '10.0.0.64/26 is the second quarter of 10.0.0.0/24, running from .64 to .127.',
    uses: [
      'Azure asks for a /26 or larger for its dedicated AzureBastionSubnet and AzureFirewallSubnet, and four /26s per /24 suit small VLANs such as cameras, printers or a server rack.',
    ],
  },
  27: {
    example: '10.12.3.96',
    exampleNote: '10.12.3.96/27 runs from 10.12.3.96 to 10.12.3.127, the fourth of eight /27s in 10.12.3.0/24.',
    uses: [
      'A /27 gives 30 hosts: enough for a management network of switches and access points, or a small office. Microsoft recommends a /27 or larger for the GatewaySubnet used by Azure VPN gateways.',
    ],
  },
  28: {
    example: '203.0.113.16',
    exampleNote: '203.0.113.16/28 sits inside 203.0.113.0/24, one of the documentation ranges from RFC 5737, so it is safe to use in examples and config templates.',
    uses: [
      'A /28 is the smallest subnet AWS allows in a VPC. AWS keeps five addresses in every subnet, so a /28 there gives 11 usable addresses, not 14.',
      'ISPs and hosting providers also sell public /28 blocks to businesses that need a handful of static addresses for mail, VPN and web servers.',
    ],
  },
  29: {
    example: '198.51.100.8',
    exampleNote: '198.51.100.8/29 is inside the RFC 5737 documentation range 198.51.100.0/24, used here so the example never points at a real network.',
    uses: [
      'Business broadband often comes with a /29 of static addresses: eight in total, six usable, and one of those taken by the ISP\'s gateway, leaving five for your own equipment.',
      'It is also the smallest subnet Azure and Google Cloud accept, which leaves 3 usable addresses on Azure and 4 on Google Cloud once their reserved addresses are taken.',
    ],
  },
  30: {
    example: '192.0.2.4',
    exampleNote: '192.0.2.4/30 is inside 192.0.2.0/24 (TEST-NET-1, RFC 5737), with 192.0.2.5 and 192.0.2.6 as the two ends of a link.',
    uses: [
      'The /30 was the traditional point-to-point link between two routers: two usable addresses, one per end, with the network and broadcast addresses wasted. Half of every /30 goes unused, which is why /31s replaced them on modern equipment.',
    ],
    ipv6: 'IPv6 point-to-point links use a /127 (RFC 6164) for the same job, or simply a full /64 when address conservation does not matter.',
  },
  31: {
    example: '192.0.2.254',
    exampleNote: '192.0.2.254/31 holds exactly two addresses, .254 and .255. Under RFC 3021 both are hosts, so .255 is a router interface here, not a broadcast address.',
    uses: [
      'RFC 3021 (2000) observed that a link with only two ends needs neither a network nor a broadcast address, so a /31 can number both ends and halve the address cost of a /30. Cisco IOS, Juniper Junos and Linux all accept a /31 on point-to-point interfaces.',
    ],
    ipv6: 'The IPv6 counterpart is the /127, which RFC 6164 recommends for inter-router links.',
  },
  32: {
    example: '203.0.113.7',
    exampleNote: '203.0.113.7/32 is a single address from the RFC 5737 documentation range: the network, the first host and the last host are all the same address.',
    uses: [
      'A /32 names one address. Routers use it for loopback interfaces and router IDs, firewalls and cloud security groups use it to allow one machine (the AWS console fills in your current IP as a /32), and a route to a /32 is called a host route.',
    ],
    ipv6: 'The IPv6 equivalent is a /128, a single 128-bit address.',
  },
};

// Build-time sanity: every example must be the network address of its block.
for (const p of PAGE_PREFIXES) {
  const note = PREFIX_NOTES[p];
  if (!note) throw new Error(`subnets: missing note for /${p}`);
  const addr = parseDotted(note.example);
  if (blockOf(addr, p).network !== addr) throw new Error(`subnets: /${p} example ${note.example} is not aligned`);
}
