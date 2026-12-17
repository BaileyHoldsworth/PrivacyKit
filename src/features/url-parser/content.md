---
name: URL Parser
title: 'URL Parser: Split a URL and Edit Its Query String | PrivacyKit'
description: URL parser that splits any link into scheme, host, port, path and fragment, and turns the query string into an editable table that rebuilds the URL as you type.
category: developer
keywords:
  - url parser
  - query string parser
  - parse url online
  - url breakdown
  - url components
  - query parameter editor
  - decode query string
  - split url into parts
  - punycode domain decoder
icon: list-details
related:
  - url-cleaner
  - url-encoder-decoder
  - dns-lookup
  - whois-lookup
  - slug-generator
  - json-formatter
  - curl-to-code
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What are the parts of a URL?"
    a: >-
      A URL has up to eight parts: scheme (`https`), username and password,
      host (`shop.example`), port (`8443`), path (`/cart/items`), query
      (`?id=7&qty=2`) and fragment (`#total`). Only the scheme is always
      present; `mailto:` and `data:` URLs have an opaque path instead of a
      host. The parser shows every part that is present, plus the port a
      browser would use when none is written.
  - q: "What is a query string in a URL?"
    a: >-
      A query string is the part of a URL between `?` and `#`, a list of
      `name=value` pairs joined by `&`, such as `?page=3&sort=price`. Servers
      and scripts read it as input. Names can repeat (`tag=a&tag=b` is how
      many sites send a list), and a pair can have no `=` at all, as in a bare
      flag like `?debug`. The table here keeps duplicates, flags and the
      original order exactly as written.
  - q: "Should spaces in a query string be + or %20?"
    a: >-
      Spaces in a query string can be written as either `+` or `%20`, because
      HTML form encoding decodes `+` to a space, and that is what most servers
      apply to queries. `%20` is the safer choice since it means a space
      everywhere, while `+` is a literal plus sign in a path and in some APIs.
      Untick **Treat + as a space** when a service expects a real plus, such
      as a timezone offset like `+10:00`.
  - q: "Why does the host show xn-- characters?"
    a: >-
      An `xn--` host is a domain name written in Punycode, the ASCII encoding
      that the DNS uses for letters outside A to Z. `münchen.example` travels
      as `xn--mnchen-3ya.example`, and browsers convert it back for display.
      The parser shows both forms, which also helps spot lookalike domains
      that mix Cyrillic and Latin letters to imitate a well-known site.
  - q: "What is the default port for https?"
    a: >-
      The default port for https is 443, and for http it is 80; `ws` and
      `wss` WebSockets use the same two, and ftp uses 21. Browsers leave a
      default port out of the URL, so `https://example.com:443/` and
      `https://example.com/` are the same address. When the port is omitted
      the parser shows the one that will actually be used.
  - q: "How do I read query parameters in JavaScript?"
    a: >-
      Query parameters in JavaScript come from `new URL(href).searchParams`:
      `get('page')` returns the first value, `getAll('tag')` returns every
      value of a repeated name, and both decode percent escapes and `+`
      automatically. On the current page, use
      `new URLSearchParams(location.search)`. **Copy as JSON** here gives the
      same data as an object, with repeated names collected into arrays.
  - q: "Is the URL fragment sent to the server?"
    a: >-
      The URL fragment, everything after `#`, is never sent to the server in
      an HTTP request; the browser keeps it to scroll to an anchor or to hand
      to the page's own scripts. That is why single-page apps once used
      `#/route` paths, and why some services put access tokens there. Server
      logs and analytics see the path and query, but not the fragment.
---

A URL parser takes a link that is too long to read, like a tracking-laden marketing URL or an OAuth redirect full of escapes, and lays it out part by part. The query string becomes a table you can edit, reorder and extend, and the rebuilt URL updates with every change.

## How to use

1. Paste a URL into the box. A bare domain such as `example.com/page` is read as `https://`, a protocol-relative `//cdn.example.net/x.js` likewise, and a lone query string like `?a=1&b=2` works too.
2. Read the **Parts** list. Percent-encoded usernames, hosts and fragments are shown decoded, and each part has its own copy button.
3. In **Query parameters**, edit a name or value, use **Up** and **Down** to reorder, **Remove** to drop a pair, or **Add parameter** for a new one.
4. Switch between **Decoded** and **Encoded** to edit plain text or the exact escaped form, and untick **Treat + as a space** if `+` means a literal plus in your API.
5. Copy the **Rebuilt URL**, or press **Copy as JSON** to get the parameters as an object.

## How it works

The parser hands your text to the browser's built-in `URL` class, which implements the [WHATWG URL Standard](https://url.spec.whatwg.org/), so each part is split exactly as a browser would split it before making a request. The query string is then cut at every `&` and at the first `=` of each pair, keeping the original escaped text. Only a row you edit gets re-encoded, using `encodeURIComponent`, so untouched parameters are rebuilt byte for byte.

Here is the sample URL, part by part:

| Part | Value |
|---|---|
| Scheme | `https` |
| Username, password | `maps`, `s3cret` |
| Host | `münchen.example` (sent as `xn--mnchen-3ya.example`) |
| Port | `8443` (the https default would be 443) |
| Path | `/routes/caf%C3%A9-tour/day-2`, segments `routes`, `café-tour`, `day-2` |
| Query | `from=Marienplatz`, `to=English Garden`, `stop=a`, `stop=b`, `avoid=` (empty), `ferry` (no value) |
| Fragment | `map` |

`%C3%A9` is the two UTF-8 bytes of "é", which is why the decoded segment reads `café-tour`. The host's `xn--` form comes from [Punycode (RFC 3492)](https://www.rfc-editor.org/rfc/rfc3492), decoded here by a small built-in routine so you see the name as people type it.

## Use cases & limitations

Use it to check what a redirect or OAuth callback URL actually carries, to debug an API call whose parameters arrive mangled, to edit one value in a long link without breaking its escapes, or to confirm a lookalike domain is not the one it claims to be. Two related tools do narrower jobs: the [URL cleaner](/tools/url-cleaner/) strips tracking parameters such as `utm_source` and `fbclid` automatically, and the [URL encoder and decoder](/tools/url-encoder-decoder/) converts any text to and from percent-encoding.

The parser shows URLs the way browsers normalise them. Hosts are lowercased, `/a/../b` collapses to `/b`, default ports disappear and spaces become `%20`, so the rebuilt URL can differ in spelling from what you pasted while meaning the same thing. Empty pairs from `&&` and a trailing `?` with nothing after it are dropped. Nothing is fetched or opened: the tool never contacts the host in the URL.
