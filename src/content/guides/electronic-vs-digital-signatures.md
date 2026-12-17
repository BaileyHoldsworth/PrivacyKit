---
title: Electronic vs Digital Signatures
description: What US, EU and Australian law means by an electronic signature, what a certificate-based digital signature adds in cryptography, and when each is enough.
tools:
  - sign-pdf
relatedGuides:
  - pdf-hidden-metadata
  - are-online-pdf-tools-safe
  - how-password-hashing-works
updated: 2026-12-17
---

An electronic signature is any electronic mark a person adopts with the intent to sign, from a typed name to a drawn image pasted onto a PDF. A digital signature is a specific cryptographic technique: a private key signs a hash of the document, so anyone can check which certificate signed it and whether a single byte has changed since. Every digital signature used to sign a document is an electronic signature in the legal sense, but most electronic signatures are not digital signatures, and for many everyday contracts in the US, the EU and Australia the simpler kind is legally effective. This guide explains both; it is not legal advice.

## The legal idea: intent, not technology

The laws that made electronic signing routine are technology-neutral at their base level. They ask whether a person meant to sign, not how the mark was made.

**United States.** The federal ESIGN Act says a signature or contract "may not be denied legal effect, validity, or enforceability solely because it is in electronic form" (15 U.S.C. § 7001). It defines an electronic signature as "an electronic sound, symbol, or process, attached to or logically associated with a contract or other record and executed or adopted by a person with the intent to sign the record" (§ 7006). State law runs in parallel through the Uniform Electronic Transactions Act, adopted in 49 states plus Washington DC, Puerto Rico and the US Virgin Islands; New York relies on its own Electronic Signatures and Records Act. ESIGN's exceptions include wills and testamentary trusts, adoption, divorce and other family law, court orders and pleadings, and notices such as utility shut-offs, foreclosure or eviction on a primary residence, and cancellation of health or life insurance (§ 7003).

**European Union.** eIDAS, Regulation (EU) No 910/2014, defines three tiers:

| Tier | What it requires | Legal effect |
|---|---|---|
| Electronic signature (SES) | Data "attached to or logically associated with" other electronic data and used by the signatory to sign | May not be denied effect or admissibility as evidence just because it is electronic (Art. 25(1)) |
| Advanced (AES) | Uniquely linked to and capable of identifying the signatory, made with signing data under the signatory's sole control, and linked to the data so "any subsequent change in the data is detectable" (Art. 26) | As above, with much stronger evidence |
| Qualified (QES) | An AES made on a qualified signature creation device with a qualified certificate from a qualified trust service provider | "Equivalent legal effect of a handwritten signature" and recognised in every member state (Art. 25(2) and (3)) |

The AES requirement that any change be detectable is, in practice, a requirement for cryptography.

**Australia.** Section 10 of the Electronic Transactions Act 1999 (Cth) says a Commonwealth requirement for a signature is met electronically when a method is used to identify the person and indicate their intention about the information, the method is either "as reliable as appropriate" for the purpose in light of all the circumstances or proven in fact to have done that job, and (between private parties) the recipient consents to that method. Each state and territory has its own Electronic Transactions Act in similar terms for state law. Wills, deeds, documents that must be witnessed and some property dealings have rules of their own, and those differ from state to state.

None of the three frameworks demands a certificate for ordinary commercial signing. What they leave open is proof: if a signature is disputed, someone has to show who made it and that the document was not altered afterwards.

## What the cryptography adds

A certificate-based PDF signature answers those two questions inside the file itself. The structure is defined in ISO 32000 and profiled for Europe as PAdES (ETSI EN 319 142):

1. The signing app reserves a gap in the file for the signature value (the `/Contents` entry) and records the byte ranges either side of it in `/ByteRange`.
2. It hashes every byte outside the gap, so the signature covers the whole file apart from the slot that will hold it.
3. It builds a CMS `SignedData` structure containing that hash as a `message-digest` attribute, a reference to the signing certificate, and the certificate itself, then signs those attributes with the private key.
4. The DER-encoded result is written into the gap as hex.

A validator repeats step 2, compares the digest, checks the signature against the public key in the certificate, and then, as a separate question, decides whether to trust that certificate. PAdES adds levels on top: B-B is the basic signature, B-T adds a trusted timestamp, and B-LT and B-LTA embed revocation data and archive timestamps so the signature can still be checked after the certificate expires.

## A signature that catches a one-byte edit

To see it work, a one-page purchase order reading "14 oak benchtops, NZD 9,870.00" was signed with a self-signed test certificate for "Aroha Ngata, Kowhai Joinery Ltd", using OpenSSL to produce a CAdES detached signature with SHA-256. The finished file is 17,479 bytes:

```
/ByteRange [0 695 17081 398]
signed bytes:   0 to 694, and 17,081 to 17,478   (1,093 bytes)
gap:            695 to 17,080                    (16,386 bytes: 8,192 bytes as hex, plus < >)
CMS signature:  1,533 bytes, zero-padded inside the gap
SHA-256 of the signed bytes:
  52d0da1931ffa49f307be52fa4323bc0a09228ad1060f3cd87e2b8eced930f72
```

Dumping the CMS structure shows that same digest in its `messageDigest` attribute. Poppler's `pdfsig` checks it:

```
Signature Validation: Signature is Valid.
Certificate Validation: Certificate issuer is unknown.
```

The two lines are the two questions. The bytes are exactly what was signed; the certificate, though, was issued by nobody a validator trusts, so the name in it proves nothing. A certificate from a public certification authority, or a qualified one under eIDAS, is what turns "this key signed it" into "this person signed it".

Now change one byte by editing the raw file, turning `9,870.00` into `9,970.00`. The page renders the new figure without complaint, but the signed ranges no longer hash to the value inside the signature:

```
SHA-256 of the signed bytes after the edit:
  418a4fdfb05c461c5a6b57ab279ecd22f3522040e7a04ca51bb6f23f7bf57289
Signature Validation: Digest Mismatch.
```

A drawn signature image has nothing to compare. Place one with [Sign PDF](/tools/sign-pdf/) and make the same edit, and the signed copy and the altered copy are equally convincing. The image is page content, and anyone holding a copy can lift it onto a different document. Its weight comes from context instead: the email thread, the platform's audit log, the fact that both sides acted on the agreement.

## Choosing between them

- **Everyday agreements.** Supplier terms, freelance contracts, NDAs, school and club forms, internal approvals: a simple electronic signature is normally what was asked for. Keep the email that carried the document and your reply. Recording the SHA-256 of the file you returned with the [hash generator](/tools/hash-generator/) and quoting it in that reply gives you a cheap integrity record.
- **When the other side specifies a method.** Government agencies can set technology requirements (in the Australian Act, paragraph 10(1)(c) covers exactly this), and banks, insurers and many EU public bodies ask for AES or QES through their own platforms. Use what they name.
- **When the document travels among strangers or must last.** Compliance certificates, signed engineering drawings, published reports and anything that may be checked years later benefit from a certificate-based signature with a timestamp (PAdES B-T or higher), because the proof is inside the file rather than in someone's inbox.
- **When the law wants formality.** Wills, deeds, statutory declarations, family law matters and court documents are the usual exceptions to the electronic signing laws, or carry witnessing rules of their own. Some jurisdictions now allow electronic execution of some of these under conditions. Check before signing anything in this group.

One practical point applies to both kinds. A digital signature covers the exact bytes, so any change made after signing (stripping metadata, merging, even re-saving in some editors) breaks it. Finish editing first and sign last.

## Sources

- [15 U.S.C. § 7001, General rule of validity (ESIGN)](https://www.law.cornell.edu/uscode/text/15/7001), with [§ 7003, Specific exceptions](https://www.law.cornell.edu/uscode/text/15/7003) and [§ 7006, Definitions](https://www.law.cornell.edu/uscode/text/15/7006)
- [New York City Bar: Modernising New York's electronic signature law (ESRA and UETA)](https://www.nycbar.org/reports/modernizing-new-york-electronic-signatures-esra-ueta/)
- [Regulation (EU) No 910/2014 (eIDAS), Articles 3, 25 and 26](https://eur-lex.europa.eu/eli/reg/2014/910/oj)
- [Electronic Transactions Act 1999 (Cth), section 10](https://www.legislation.gov.au/C2004A00553/latest/text)
- [ETSI EN 319 142-1 V1.1.1: PAdES digital signatures, building blocks and baseline signatures](https://www.etsi.org/deliver/etsi_en/319100_319199/31914201/01.01.01_60/en_31914201v010101p.pdf)
- [ISO 32000-1:2008, section 12.8, Digital Signatures (Adobe's free copy)](https://opensource.adobe.com/dc-acrobat-sdk-docs/pdfstandards/PDF32000_2008.pdf)
- [RFC 5652: Cryptographic Message Syntax](https://www.rfc-editor.org/rfc/rfc5652)
