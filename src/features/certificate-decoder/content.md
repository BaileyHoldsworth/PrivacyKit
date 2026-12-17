---
name: SSL Certificate Decoder
title: "SSL Certificate Decoder: Read PEM, CRT & DER Files | PrivacyKit"
description: SSL certificate decoder for PEM, CRT, CER and DER files. Shows subject, SANs, expiry, key size, extensions, fingerprints and chain signatures, in your browser.
category: crypto
keywords:
  - ssl certificate decoder
  - certificate decoder
  - decode pem certificate
  - x509 certificate viewer
  - crt file viewer
  - check certificate expiry
  - certificate chain checker
  - ssl certificate fingerprint
  - pem decoder
  - der certificate viewer
icon: certificate
related:
  - rsa-key-generator
  - hash-generator
  - base64-encoder-decoder
  - jwt-decoder
  - dns-lookup
  - key-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: "How do I decode an SSL certificate?"
    a: >-
      You decode an SSL certificate by parsing its DER structure, which is
      what this page does when you paste the PEM text or drop a .crt, .cer,
      .pem or .der file. It shows the same fields as `openssl x509 -in
      cert.pem -noout -text`: subject, issuer, validity dates, alternative
      names, public key, extensions and fingerprints, laid out for reading
      rather than as a text dump.
  - q: "How do I check when an SSL certificate expires?"
    a: >-
      An SSL certificate's expiry is its **Valid until** date (the `notAfter`
      field), and this decoder shows it with a count of days left. On the
      command line, `openssl x509 -enddate -noout -in cert.pem` prints the
      same date. For a live site, fetch the certificate first with
      `openssl s_client -connect example.com:443 -servername example.com`
      and paste what it prints.
  - q: "What is the difference between PEM, CRT, CER and DER files?"
    a: >-
      PEM and DER are the two encodings; CRT and CER are just file
      extensions. DER is the raw binary certificate. PEM is the same bytes in
      Base64 between `-----BEGIN CERTIFICATE-----` and `-----END
      CERTIFICATE-----` lines. A .crt or .cer file can hold either, which is
      why this tool checks the first byte: binary DER always starts with
      0x30.
  - q: "How long can an SSL certificate be valid?"
    a: >-
      A publicly trusted TLS certificate issued on or after 15 March 2026 can
      be valid for at most 200 days, under a CA/Browser Forum rule that
      drops the limit to 100 days in March 2027 and 47 days in March 2029.
      Before 2026 the limit was 398 days. Certificates from a private CA,
      such as the demo chain on this page, are not bound by these limits;
      the **Lifetime** row shows each certificate's total span.
  - q: "What is a certificate fingerprint?"
    a: >-
      A certificate fingerprint is a hash of the certificate's DER bytes,
      usually SHA-256, used to compare two certificates or to pin one. It
      changes whenever anything in the certificate changes, including on
      renewal. The **public key pin** hashes only the SubjectPublicKeyInfo,
      so it stays the same across renewals that keep the same key.
  - q: "What are SCTs in an SSL certificate?"
    a: >-
      SCTs (Signed Certificate Timestamps) are receipts from public
      Certificate Transparency logs proving the certificate was published
      before use, as defined in [RFC 6962](https://www.rfc-editor.org/rfc/rfc6962).
      Chrome and Safari require two or three embedded SCTs, depending on the
      certificate's lifetime. The decoder counts them and shows when each log
      recorded the certificate.
  - q: "Why does the chain say the issuer is not in what I pasted?"
    a: >-
      The chain message means the top certificate you pasted was signed by a
      CA whose certificate is missing, which is normal for a root: servers
      send the leaf and intermediates and leave the root to the client's
      trust store. If an intermediate is missing instead, some clients will
      fail to connect, so fix the server's chain file.
---

An SSL certificate decoder turns the block of Base64 in a `.pem` or `.crt` file into the facts you actually need: who it was issued to, which names it covers, when it expires, what key it holds and who signed it. Paste one certificate or a whole chain, and each one is decoded field by field, with the chain's signatures checked in your browser.

## How to use

1. Paste PEM text into the box, or drop a `.pem`, `.crt`, `.cer` or `.der` file on the drop area. A demo chain is loaded to start with.
2. Read the big number on each card first: days left before expiry, or days since it lapsed.
3. Check **Subject alternative names**; browsers match the hostname against these, not the common name.
4. With several certificates, read **Chain** to see who issued whom and whether each signature verifies.
5. Copy a fingerprint, the public key pin, or the certificate as clean PEM with the buttons on each card.

## How it works

An X.509 certificate is a DER-encoded ASN.1 structure, and the decoder walks it field by field: every field is a tag byte, a length and a value, defined in [RFC 5280](https://www.rfc-editor.org/rfc/rfc5280). The demo leaf certificate begins with these bytes:

```
30 82 03 76   SEQUENCE, 886 bytes: the whole certificate
30 82 02 fd   SEQUENCE, 765 bytes: the part the issuer signs
a0 03 02 01 02   [0] version, INTEGER 2, meaning version 3
02 12 03 a1 b2 c3 …   INTEGER, 18 bytes: the serial number
```

`0x82` says the length takes the next two bytes, so `03 76` is 886. After the serial come the signature algorithm, issuer, validity, subject and public key, then the extensions. Each extension is named by an object identifier:

| Object identifier | Extension |
|---|---|
| 2.5.29.17 | Subject Alternative Name |
| 2.5.29.19 | Basic Constraints (is it a CA?) |
| 2.5.29.15 / 2.5.29.37 | Key Usage / Extended Key Usage |
| 2.5.29.14 / 2.5.29.35 | Subject / Authority Key Identifier |
| 1.3.6.1.5.5.7.1.1 | Authority Information Access (OCSP) |
| 1.3.6.1.4.1.11129.2.4.2 | Certificate Transparency SCTs |

Fingerprints come from `crypto.subtle.digest` over the raw DER bytes. To check a chain, the decoder matches each certificate's issuer name (and key identifier) to another certificate's subject, then verifies the signature over the signed portion with the issuer's public key through the Web Crypto API: RSA, RSA-PSS, ECDSA on P-256, P-384 and P-521, and Ed25519 where the browser supports it.

## Use cases & limitations

Typical jobs: checking a renewed certificate before deploying it, confirming a certificate covers every hostname, finding which intermediate a server should send, reading the expiry of a file someone emailed you, or getting a SHA-256 fingerprint or SPKI pin for configuration. To create a key pair for a new certificate, the [RSA key generator](/tools/rsa-key-generator/) makes one in the same way, and the [DNS lookup](/tools/dns-lookup/) helps confirm where a hostname points.

What it does not do: it does not fetch certificates from a website, so use `openssl s_client` and paste the output. It cannot tell you whether a browser trusts the chain, because that depends on a trust store, and it does not check revocation, which needs the network. Certificate signing requests and private keys are recognised but not decoded. Signatures on rare curves such as secp256k1 or Brainpool cannot be checked, because browsers do not support them.

## Privacy note

Certificates are public documents, but the files you hold may not be. Everything here runs in the page: the parser is plain JavaScript, hashing and signature checks use the browser's Web Crypto API, and nothing is uploaded or stored.
