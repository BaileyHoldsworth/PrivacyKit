---
name: WHOIS Lookup
title: "WHOIS Lookup: RDAP Domain, IP and ASN Search | PrivacyKit"
description: Find a domain's registrar, expiry date and status codes, or who holds an IP address or AS number, with RDAP queries sent from your browser to the registry itself.
category: network
keywords:
  - whois lookup
  - rdap lookup
  - domain whois
  - domain expiry date
  - who owns this domain
  - ip whois
  - asn lookup
  - registrar lookup
icon: world-search
related:
  - dns-lookup
  - what-is-my-ip
  - subnet-calculator
  - url-cleaner
  - json-formatter
  - date-calculator
privacy: external-api
apiNote: >-
  Your browser first downloads IANA's public list of registry servers from
  data.iana.org; that file is the same for everyone and carries nothing you
  typed. It then sends the domain, IP address or AS number you entered to the
  registry RDAP server the list names (and on to another registry if that
  server redirects). Nothing else is sent.
affiliateGroup: dev
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: What is the difference between WHOIS and RDAP?
    a: >-
      WHOIS is a 1980s text protocol on TCP port 43: you send a name and get
      back free-form text whose layout varies from one registry to the next.
      RDAP, the Registration Data Access Protocol (RFCs 7480 to 7484, since
      revised as RFCs 9082 and 9083), answers the same question over HTTPS with
      structured JSON, standard status values and a bootstrap system for
      finding the right server. Since 28 January 2025 ICANN no longer requires
      generic-TLD registries and registrars to run WHOIS at all, so RDAP is the
      authoritative source. A web page cannot open a raw port-43 connection,
      which is why this tool speaks RDAP.
  - q: Why are the registrant's name and email address hidden?
    a: >-
      Privacy law, mainly. When the GDPR took effect in May 2018, ICANN let
      gTLD registries and registrars redact personal data from public lookups,
      and its Registration Data Policy keeps that in place. Most registrars
      redact every registrant, not only Europeans, and many registries no
      longer hold contact data at all. Where a registry lists exactly which
      fields it withholds (the RFC 9537 `redacted` member), the tool shows that
      list under **Withheld by the registry**. To reach an owner, use the
      contact form or relay address their registrar provides; police and rights
      holders can ask the registrar for disclosure.
  - q: Why does a .com lookup show the registrar but not the owner?
    a: >-
      Verisign runs .com and .net as "thin" registries. Its database holds the
      domain's dates, status codes, nameservers and sponsoring registrar, but
      no registrant contacts; those sit with the registrar. When Verisign's
      response links to the registrar's own RDAP record, the tool shows that
      link. It opens in a new tab instead of being fetched by the page, so the
      registry stays the only server this page sends your query to. Expect most
      fields at the registrar to be redacted as well.
  - q: Why are registration and expiry dates missing for .au domains?
    a: >-
      auDA, which administers .au, does have an RDAP server in IANA's bootstrap
      file (`rdap.cctld.au`, run by Identity Digital), so .au lookups work. Its
      responses deliberately omit the registration, expiry and transfer dates,
      and the `redacted` list in the raw JSON says so. What .au publishes that
      most registries don't is the licence holder's name and eligibility
      details, such as an ABN and the eligibility type, shown under
      **Registrant eligibility (.au)**. To see whether a .au name is live right
      now, [DNS Lookup](/tools/dns-lookup/) shows its current records.
  - q: What does clientTransferProhibited mean, and should I worry about it?
    a: >-
      No. It is the registrar lock, and most registrars switch it on by
      default. It stops anyone moving the domain to another registrar until the
      owner lifts it in their account, which closes the most common hijacking
      route. The `client` prefix means the registrar set it; the `server`
      versions come from the registry and usually mean a paid registry lock or
      a dispute. The codes worth worrying about are `clientHold` and
      `serverHold`, which take a domain out of DNS, and `redemptionPeriod` or
      `pendingDelete`, which mean it is on its way to being released.
  - q: Why can't it look up .de, .io or .nz domains?
    a: >-
      Those registries list no RDAP service in IANA's bootstrap file, and some
      country-code registries still run only port-43 WHOIS, which a browser
      cannot speak. When that happens the tool says so and links IANA's page
      for the TLD, which names the registry and its own lookup service. We
      don't relay those queries through a server of ours, because doing so
      would mean seeing what you look up. The December 2026 bootstrap file
      covers 1,205 TLDs.
  - q: Who can see what I look up?
    a: >-
      Two parties. IANA's file server sees a download of one public bootstrap
      file (`dns.json`, `ipv4.json`, `ipv6.json` or `asn.json`), which reveals
      only whether you looked up a domain, an address or an AS number. The
      registry's RDAP server sees the exact name or number, your IP address and
      the time, as any web server would. Requests carry no cookies and no
      referrer, the bootstrap file stays in memory so repeat lookups contact
      only the registry, and PrivacyKit's own servers never see the query.
---

Every registered domain, IP block and AS number has a record at the registry that issued it: who sponsors it, when it was created, when it lapses, and which locks are set on it. This tool reads that record over RDAP, the JSON-over-HTTPS protocol that has replaced WHOIS for generic TLDs, and asks the registry's own server rather than a middleman.

## How to use

1. Type or paste a domain (`google.com`), an IPv4 or IPv6 address (`1.1.1.1`, `2606:4700:4700::1111`), or an AS number (`AS13335`, or plain `13335`). A copied link such as `https://www.bunyipbikes.com.au/sale` is trimmed to `bunyipbikes.com.au` before anything is sent.
2. Press **Look up** or hit Enter. The status line names the registry being asked, and the four example buttons run a sample lookup if you want to see the layout first.
3. Read the summary. For a domain, the four figures across the top are the registration date, expiry date, days until expiry and last change. Below them sit the registrar, each status code with a plain-English meaning, the nameservers, DNSSEC and whatever contact data is public. IP and AS lookups show the holding organisation, the block or number, and its abuse contacts.
4. Expand **Raw RDAP response** for the complete JSON exactly as the registry sent it, and press **Copy** to paste it into a ticket or a script.

## How it works

No single WHOIS server covers the whole internet. Each TLD registry runs its own, as does each of the five regional internet registries (AFRINIC, APNIC, ARIN, LACNIC and RIPE NCC) that hand out addresses. RFC 9224 answers the question of whom to ask with four bootstrap files that IANA publishes under `data.iana.org/rdap/`: `dns.json` maps TLDs to RDAP base URLs, `ipv4.json` and `ipv6.json` map address blocks, and `asn.json` maps ranges of AS numbers. The tool downloads only the file a lookup needs, keeps it in memory for the rest of your visit, and does the matching locally: the longest matching suffix for a domain, the most specific prefix for an address, the enclosing range for an AS number.

Take `google.com`. In `dns.json` the label `com` maps to `https://rdap.verisign.com/com/v1/`, so the browser requests `https://rdap.verisign.com/com/v1/domain/google.com` with an `Accept: application/rdap+json` header. Verisign's reply carries an `events` array with a `registration` date of 1997-09-15 and an `expiration` date of 2028-09-14; counted in UTC calendar days from 17 December 2026, that expiry is 637 days off. The `status` array holds six values in RDAP's spaced form, such as `client transfer prohibited`. RFC 8056 maps each one back to the EPP code registrars use (`clientTransferProhibited`), and that code is what appears beside its explanation. `secureDNS.delegationSigned` is `false`, so the DNSSEC row reads Unsigned, and the registrar entity names MarkMonitor Inc. with IANA registrar ID 292.

Addresses and AS numbers take the same path through a different file. `1.1.1.1` sits inside `1.0.0.0/8`, which `ipv4.json` assigns to APNIC; APNIC's answer describes the block `1.1.1.0/24`, named APNIC-LABS, registered in 2011 and annotated as the APNIC and Cloudflare resolver project. `AS13335` falls in the range 13312–15359 that belongs to ARIN, whose record names Cloudflare, Inc. as the holder.

Input is cleaned before any of that happens. The browser's `URL` parser removes the scheme and path and converts an internationalised name such as `bücher.com` to its punycode form, `xn--bcher-kva.com`; a leading `www.` is dropped; and private, loopback or documentation addresses like `192.168.1.10` are rejected on the spot, because no registry holds a record for them. Registry errors are translated too: a 404 for a domain usually means nobody has registered it, and a 429 means the registry is throttling your IP address.

## Use cases & limitations

Typical reasons to open this: checking when a domain you manage expires before a renewal notice goes astray, confirming the transfer lock is on before you change registrars, finding which registrar sponsors a phishing domain so the abuse report goes to the right place, or identifying the organisation behind an IP address that keeps turning up in your server logs. Pair it with [DNS Lookup](/tools/dns-lookup/) when the question is where a domain points rather than who registered it, and with the [subnet calculator](/tools/subnet-calculator/) to size the block a regional registry returns.

The limits are mostly the registries' own:

- **Coverage.** Country-code registries for .de, .io, .nz and others publish no RDAP server in the bootstrap file. The tool reports that plainly instead of guessing.
- **Registry, not registrar.** For .com, .net and most other generic TLDs, the registry record names the registrar but not the registrant. Fuller contact data, usually redacted anyway, sits one hop further on; the tool links to it but does not fetch it.
- **.au dates.** auDA's RDAP leaves out registration and expiry dates, though it does publish the licence holder's name and eligibility.
- **CORS.** Every request goes straight from your browser, so the registry has to allow cross-origin requests. The large gTLD registries and all five regional registries do. If one doesn't, you get a message naming it and a direct link to its record; a proxy of ours would fix the error at the cost of seeing your queries.
- **Rate limits.** A handful of lookups a minute is fine. Dozens in quick succession can earn a 429 for several minutes.
- **Country fields.** The country on an IP record is where the holder registered the block, not where the address is used. A block held by an Australian company can serve traffic from anywhere.

## Privacy note

The registry learns what you looked up, along with the IP address you asked from, which is unavoidable when you put a question to someone else's server. IANA learns only that you fetched a public bootstrap file. Requests go out without cookies or a Referer header, and none of them pass through PrivacyKit. If you would rather a registry didn't see your own IP address next to a competitor's domain, run the lookup over a VPN.
