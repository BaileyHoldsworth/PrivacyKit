---
name: SRI Hash Generator
title: 'SRI Hash Generator: Subresource Integrity Tags | PrivacyKit'
description: SRI hash generator for scripts and stylesheets. Get SHA-384, SHA-256 or SHA-512 integrity values and ready tags from a file, pasted code or URL, and check old ones.
category: crypto
keywords:
  - sri hash generator
  - subresource integrity
  - integrity attribute generator
  - sri hash
  - sha384 integrity hash
  - generate integrity hash for script
  - crossorigin anonymous integrity
  - sri checker
  - verify integrity hash
icon: file-certificate
related:
  - hash-generator
  - base64-encoder-decoder
  - base64-file
  - hmac-generator
  - key-generator
privacy: external-api
apiNote: >-
  Only the URL option touches the network: your browser fetches that file
  directly from the server you name, exactly as any page using it would.
  Pasted code and dropped files are hashed on this device and never sent.
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: 'What is a subresource integrity (SRI) hash?'
    a: >-
      A subresource integrity hash is a Base64-encoded SHA-256, SHA-384 or
      SHA-512 digest of a file, written into the `integrity` attribute of a
      `<script>` or `<link>` tag with the algorithm as a prefix, such as
      `sha384-iAJgrja…`. Before running the file, the browser hashes what it
      downloaded and compares. If one byte differs, because a CDN was
      compromised or the file was swapped, the browser refuses to use it and
      reports an error in the console.
  - q: 'Should I use SHA-256, SHA-384 or SHA-512 for SRI?'
    a: >-
      SHA-384 is the conventional choice for SRI and the one this tool ticks
      by default; it is what most CDNs and documentation publish. All three
      are supported by every current browser and none has a practical
      collision attack. If a value lists several algorithms, browsers check
      only the strongest one present, so adding SHA-256 next to SHA-512 does
      not add protection.
  - q: 'Why does SRI need crossorigin="anonymous"?'
    a: >-
      A file from another origin can only be integrity-checked if it is
      fetched in CORS mode, and the `crossorigin` attribute is what switches
      CORS mode on. Without it, the browser gets an opaque response it is not
      allowed to inspect, the check fails and the file is blocked. The server
      must also send an `Access-Control-Allow-Origin` header; public CDNs
      such as cdnjs, jsDelivr and unpkg do. Use `use-credentials` only when
      the file sits behind cookies on a server you control.
  - q: 'Why is my SRI hash not matching?'
    a: >-
      An SRI mismatch means the bytes served differ from the bytes that were
      hashed. The usual causes are a URL that floats to the newest version
      (such as `@latest` or a branch name), a minified build hashed instead
      of the full one or the other way round, Windows line endings, or a
      byte order mark added by an editor. Gzip and Brotli do not matter,
      because the hash covers the file after the browser has decompressed
      it. Paste the published value into the check box to compare.
  - q: 'How do I generate an SRI hash on the command line?'
    a: >-
      To generate an SRI hash with OpenSSL, run `openssl dgst -sha384 -binary
      lib.js | openssl base64 -A` and put `sha384-` in front of the output.
      On macOS without OpenSSL, `shasum -b -a 384 lib.js | awk '{print $1}' |
      xxd -r -p | base64` gives the same string. Both hash the file's raw
      bytes, so they agree with this page's File option exactly.
  - q: 'Does SRI work for images, fonts or iframes?'
    a: >-
      Subresource integrity is enforced only on scripts and on `<link>` tags
      with `rel="stylesheet"`, `rel="preload"` (for scripts and styles) or
      `rel="modulepreload"`. An `integrity` attribute on an image, iframe or
      video is ignored, and fonts loaded through CSS `@font-face` cannot
      carry one. For those, serve the files from your own origin or limit
      where they may load from with a Content Security Policy.
---

This SRI hash generator produces the `integrity` value and the complete `<script>` or `<link>` tag that make a browser refuse a CDN file if even one byte of it changes.

## How to use

1. Pick where the file comes from: **Paste contents** for code you have open, **File** to drop the exact `.js` or `.css` you will serve, or **URL** to fetch a published file straight from its CDN.
2. Leave **SHA-384** ticked, or choose other algorithms. The integrity value lists each one you tick, separated by spaces.
3. Put the address the page will load in **URL to put in the tag**. The tag type follows the extension (`.css` gives a stylesheet link, `.mjs` a module script), or set it yourself, along with the `crossorigin` mode.
4. Copy the **integrity attribute value** or the whole **HTML tag** into your page.
5. To audit a tag you already have, paste its integrity value, or the entire tag, into the check box. It reports whether a browser would accept or block the file you loaded.

## How it works

[Subresource Integrity](https://www.w3.org/TR/SRI/) is a W3C standard in which the page declares a cryptographic digest of each third-party file, and the browser recomputes that digest over the downloaded bytes before using them. This page does the same computation with the Web Crypto API's `crypto.subtle.digest`.

Take a 24-byte script that contains exactly `document.title='Hobart';` with no trailing newline. Its SHA-384 digest is 48 bytes, written in hex as `880260ae36bf…11a9c342`. SRI wants those bytes in Base64 rather than hex, which gives 64 characters, and the algorithm name goes in front:

```html
<script src="https://cdn.example.com/title.js"
  integrity="sha384-iAJgrja/hT/igvoPMCRK5tJ864xgzmVsKZobyYJcSoDHt7PBgxvXQ4VKiAsRqcNC"
  crossorigin="anonymous"></script>
```

Save the same file with a newline at the end, 25 bytes, and the value becomes `sha384-SQcfA4UxOczD…`, completely different. That is the point: there is no partial match, so any change at all is caught.

| Algorithm | Digest size | Base64 length | Example prefix |
|---|---|---|---|
| SHA-256 | 32 bytes | 44 characters (one `=`) | `sha256-` |
| SHA-384 | 48 bytes | 64 characters (no padding) | `sha384-` |
| SHA-512 | 64 bytes | 88 characters (two `=`) | `sha512-` |

## Use cases & limitations

SRI earns its keep when a page loads libraries from a CDN: a version-pinned file plus its hash means a hijacked CDN cannot inject code into your site. The same Base64 digest format is used for hashes in a Content Security Policy `script-src`, although for an inline script the hashed text is the code between the tags. For other digests of a file, such as SHA-1, MD5 or SHA-3, the [hash generator](/tools/hash-generator/) shows them in hex.

Limits: the URL option only works for servers that allow cross-origin reads, and it reports when one does not, because that same server would also fail an SRI tag with `crossorigin` set. Pasted text is hashed with LF line endings, since browsers normalise text boxes that way. SRI cannot protect a file that changes on purpose, so it suits versioned URLs only; a hash on an analytics snippet that updates weekly will start blocking it the day it changes.

## Privacy note

Pasted code and dropped files are hashed in this tab and never leave your device. The URL option is the one exception by design: your browser requests that file from its own server, the same request any page using it would make, and nothing is sent to PrivacyKit.
