---
name: DMARC and SPF Record Generator
title: DMARC Record Generator & SPF Record Builder | PrivacyKit
description: Generate DMARC and SPF TXT records with the exact host names to create, keep SPF under its 10-lookup limit, and paste any record to have it explained.
category: network
keywords:
  - dmarc record generator
  - spf record generator
  - dmarc generator
  - spf record builder
  - create dmarc record
  - spf too many dns lookups
  - dmarc policy
  - spf record syntax
  - v=spf1
  - v=dmarc1
  - email authentication records
icon: mail-check
related:
  - dns-lookup
  - whois-lookup
  - ip-address-converter
  - subnet-calculator
  - privacy-policy-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I create a DMARC record?"
    a: >-
      A DMARC record is created by adding a TXT record at _dmarc on your
      domain (host _dmarc, so the full name is _dmarc.example.com) with a
      value such as v=DMARC1; p=none; rua=mailto:dmarc@example.com. Pick the
      policy and report address in the DMARC tab, copy the value, and paste
      it into your DNS host's control panel. Changes usually take effect
      within an hour, depending on the record's TTL.
  - q: "What is the difference between SPF, DKIM and DMARC?"
    a: >-
      SPF, DKIM and DMARC check different things. SPF lists the servers
      allowed to send mail for a domain; DKIM adds a cryptographic signature
      that proves a message was not altered and names the signing domain;
      DMARC ties them to the address people see in the From line and tells
      receivers what to do when neither SPF nor DKIM passes for that domain.
      DMARC only works once SPF or DKIM, ideally both, are in place.
  - q: "Should I use ~all or -all in SPF?"
    a: >-
      An SPF record should end in ~all while you are still discovering which
      services send mail for you, and -all once the list is complete. ~all
      (soft fail) asks receivers to accept but distrust unlisted servers;
      -all (fail) asks them to reject. With a DMARC policy of quarantine or
      reject in place, many receivers act on the DMARC result anyway, so the
      difference matters most for domains without DMARC.
  - q: "What does SPF “too many DNS lookups” mean?"
    a: >-
      SPF “too many DNS lookups” means evaluating the record needs more than
      the 10 DNS queries RFC 7208 allows, so receivers stop and return a
      permanent error, which counts as a fail. Every include, a, mx, ptr,
      exists and redirect costs one, and includes can contain more includes.
      This builder counts the lookups in your own record; replace includes
      with ip4 and ip6 ranges, or remove unused services, to get under the
      limit.
  - q: "Which DMARC policy should I start with?"
    a: >-
      A new DMARC record should start at p=none with an rua address, which
      blocks nothing but sends daily reports of every server mailing as your
      domain. Once the reports show all legitimate mail passing, move to
      p=quarantine (optionally with pct=25, then 50 and 100) and finally to
      p=reject. Skipping the monitoring stage is the usual way invoices and
      password resets end up in spam.
  - q: "Can a domain have two SPF records?"
    a: >-
      A domain can have only one SPF record: when receivers find two TXT
      records starting v=spf1 they return a permanent error, and SPF fails
      for every message. To add a new service, merge its include into the
      existing record instead. The same applies to DMARC: one TXT record at
      _dmarc, never two.
  - q: "Does this tool check my live DNS records?"
    a: >-
      The generator does not check live DNS records: it makes no DNS lookups at
      all, and the domain you type is used only to print host names. That
      keeps it private, but it also means nested includes are not counted
      and your published records are not compared. To see what is published
      now, query the TXT records with the DNS lookup tool and paste them
      into Explain a record.
---

This DMARC record generator writes the TXT record that belongs at _dmarc on your domain, and its SPF builder writes the one at the domain root, each with the exact host name to create. A third tab takes any SPF or DMARC record you paste and explains it term by term. Everything is string work in your browser: no DNS lookups are made.

## How to use

1. Type your domain into **Your domain** so the host names come out right.
2. In **SPF record**, tick every service that sends email as you (your mailbox provider, newsletter tool, help desk, transactional email service) and add any of your own server addresses. Choose how to treat everything else; ~all is the safe start.
3. Copy the value into a TXT record at the host shown, usually `@`. Keep an eye on **DNS lookups in this record**: the limit is 10, including any inside the includes.
4. In **DMARC record**, start with policy none and an address for aggregate reports, then copy the value into a TXT record at host `_dmarc`. If reports go to another domain, the extra record that domain must publish appears underneath.
5. Use **Explain a record** to check a record you found or inherited: paste it in, quotes and all, and read what each part does and what is wrong with it.

## How it works

SPF and DMARC are plain TXT records: [SPF (RFC 7208)](https://www.rfc-editor.org/rfc/rfc7208) lists the servers allowed to send mail for a domain, and [DMARC (RFC 7489)](https://www.rfc-editor.org/rfc/rfc7489) tells receivers what to do when a message's From domain is not backed by a passing, aligned SPF or DKIM result. Aligned means the domain that passed matches the From domain, either exactly (strict) or within the same organisational domain (relaxed, the default).

Take a small firm at kestrel.example that uses Microsoft 365 and sends from one office server, 203.0.113.25. Its SPF record is `v=spf1 ip4:203.0.113.25 include:spf.protection.outlook.com -all`: the ip4 term costs no lookup, the include costs one plus whatever Microsoft's own record needs. Its first DMARC record, at _dmarc.kestrel.example, is `v=DMARC1; p=none; rua=mailto:dmarc@kestrel.example`. After a few weeks of clean reports it becomes `p=quarantine; pct=25`, then `p=reject`.

The DMARC builder leaves out any tag set to its default, which keeps the record short:

| Tag | Meaning | Default |
|---|---|---|
| p | none, quarantine or reject | required |
| sp | policy for subdomains | same as p |
| pct | share of failing mail the policy applies to | 100 |
| rua | where daily aggregate reports go | no reports |
| ruf | where per-message failure reports go | no reports |
| adkim, aspf | DKIM and SPF alignment, r (relaxed) or s (strict) | r |
| fo | when to send failure reports | 0 |

Since February 2024 Gmail and Yahoo have required anyone sending more than 5,000 messages a day to their users to publish SPF, DKIM and at least a p=none DMARC record, which is why many domains now need these records for the first time.

## Use cases & limitations

Reach for these records when you are configuring mail for a new domain, adding a newsletter or help-desk service, fixing a “too many DNS lookups” error, or locking down a parked domain that sends no mail (`v=spf1 -all` plus `v=DMARC1; p=reject`).

Because nothing is looked up, the tool cannot see your current records or count the lookups hidden inside each include, and provider include names can change, so check a provider's own setup page when adding it. DKIM is not generated here: each provider creates its own key and gives you the record to publish. SPF records are not inherited by subdomains, so a subdomain that sends mail needs its own. To see what is published today, run a TXT query in the [DNS lookup](/tools/dns-lookup/) tool and paste the result into the explainer.
