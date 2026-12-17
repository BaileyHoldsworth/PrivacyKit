---
name: IBAN Validator
title: IBAN Validator & Checker with Mod 97 Working | PrivacyKit
description: IBAN validator that checks the length, national format and ISO 13616 mod 97 checksum for 89 countries, shows the working and pulls out the bank code, all offline.
category: text
keywords:
  - iban validator
  - iban checker
  - check iban
  - validate iban
  - iban check digit calculator
  - iban format
  - iban length by country
  - mod 97 check
  - iban structure
  - bban
icon: building-bank
related:
  - credit-card-validator
  - barcode-generator
  - text-redactor
  - regex-tester
  - number-to-words
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I check if an IBAN is valid?"
    a: >-
      An IBAN is valid when three checks pass: its length matches its
      country, the national account number (BBAN) has the right mix of
      letters and digits in each position, and the whole number leaves a
      remainder of 1 when divided by 97 after rearranging. Paste it into the
      validator above and all three are run as you type, with the arithmetic
      shown.
  - q: "How are IBAN check digits calculated?"
    a: >-
      IBAN check digits are calculated with ISO 7064 mod 97-10: write the
      BBAN, then the country code, then 00; turn each letter into a number
      (A = 10 to Z = 35); divide by 97 and subtract the remainder from 98.
      For the Dutch BBAN ABNA0417164300 the remainder is 7, so the check
      digits are 98 − 7 = 91, giving NL91 ABNA 0417 1643 00.
  - q: "How long is an IBAN?"
    a: >-
      IBAN length is fixed for each country and ranges from 15 characters in
      Norway to 33 in Russia, with 34 the maximum the standard allows. United
      Kingdom and German IBANs have 22 characters, Spanish 24, French and
      Italian 27, and Dutch 18. The table on this page lists all 89 registry
      countries.
  - q: "Does a valid IBAN mean the account exists?"
    a: >-
      A valid IBAN only proves the number is well formed; it says nothing
      about whether the account is open or who owns it. Only the receiving
      bank knows that. Invoice fraud relies on perfectly valid IBANs
      belonging to the fraudster, so confirm any change of bank details by
      phoning a number you already have.
  - q: "Where is the bank code in an IBAN?"
    a: >-
      The bank code comes straight after the country code and check digits,
      but its length differs by country. In GB29 NWBK 6016 1331 9268 19 the
      bank code is NWBK (the first four letters of the bank's BIC), the sort
      code is 601613 and the account number 31926819. German IBANs carry an
      8-digit Bankleitzahl instead. The validator splits each IBAN using its
      country's registry layout.
  - q: "Is an IBAN the same as a SWIFT or BIC code?"
    a: >-
      An IBAN is not the same as a SWIFT code: the IBAN identifies one
      account, while the BIC (often called the SWIFT code, ISO 9362)
      identifies the bank, in 8 or 11 characters such as NWBKGB2L. Transfers
      inside the SEPA area need only the IBAN; many other international
      transfers ask for both.
  - q: "Do Australia and the United States use IBANs?"
    a: >-
      Australia and the United States do not use IBANs, and neither do
      Canada, New Zealand, China or India. Payments into an Australian account
      use a BSB and account number, and US accounts use an ABA routing number,
      with a SWIFT code added for transfers from overseas. Any IBAN starting
      AU or US is reported here as an unknown country.
---

Paste a number into this IBAN validator before you send money to it: it confirms the length for the country, the pattern of the national account number and the mod 97 checksum, and shows its working at every step. It also splits the IBAN into bank code, branch or sort code and account number.

## How to use

1. Paste or type the IBAN into the box. Spaces, lowercase letters and a leading “IBAN” are all accepted, so `gb29 nwbk 6016 1331 9268 19` works as is.
2. Check the badge beside **Result**. *Valid* needs all three checks to pass; anything else is listed in red with the character position, for instance a letter O typed where a zero belongs.
3. If only the checksum fails, the **Check digits** figure shows the pair that would pass. That points to a typo, or gives you the digits when you are assembling an IBAN from a domestic account number.
4. Read **What the IBAN contains** for the country's fields, then copy the IBAN in print format (groups of four) or electronic format (no spaces), which most payment forms expect.

## How it works

IBAN validation rests on one checksum: move the first four characters to the end, turn letters into numbers, and the resulting integer must leave a remainder of 1 when divided by 97. That is the ISO 7064 mod 97-10 scheme, which [ISO 13616](https://www.iso.org/standard/81090.html) prescribes for IBANs.

Take the Dutch registry example NL91 ABNA 0417 1643 00:

1. Moving NL91 to the end gives `ABNA0417164300NL91`.
2. With A = 10, B = 11, N = 23 and L = 21 that becomes the 24-digit number `101123100417164300232191`.
3. That is too large for a spreadsheet cell, so the division is done in pieces of up to nine digits, carrying each remainder forward: 101123100 mod 97 = 18, then 184171643 mod 97 = 71, then 710023219 mod 97 = 0, and finally 01 mod 97 = 1.

The remainder is 1, so the IBAN passes. Swap two digits so it ends 1640 30 and the remainder becomes 83, which fails. With 97 possible remainders this is far stronger than a single check digit: every single-character mistake is caught, and so is almost every swap of neighbouring characters.

Before the checksum, the tool tests the number against its country's entry in the [SWIFT IBAN Registry](https://www.swift.com/standards/data-standards/iban-international-bank-account-number), which fixes the total length and the type of every BBAN character. One curiosity falls out of the arithmetic: in Portugal, Serbia, Slovenia, Montenegro, Bosnia and Herzegovina, North Macedonia, Tunisia, Mauritania and Timor-Leste the national account number already ends in its own mod 97 check, so every IBAN there has the same check digits, such as PT50 and RS35.

## IBAN length and format by country

In the BBAN column, n is a digit, a is a capital letter and c is a letter or digit, so “4a, 14n” means four letters then fourteen digits. The total length includes the two-letter country code and two check digits.

| Country | Code | Length | BBAN format |
|---|---|---|---|
| Albania | AL | 28 | 8n, 16c |
| Andorra | AD | 24 | 8n, 12c |
| Austria | AT | 20 | 16n |
| Azerbaijan | AZ | 28 | 4a, 20c |
| Bahrain | BH | 22 | 4a, 14c |
| Belarus | BY | 28 | 4c, 4n, 16c |
| Belgium | BE | 16 | 12n |
| Bosnia and Herzegovina | BA | 20 | 16n |
| Brazil | BR | 29 | 23n, 1a, 1c |
| British Virgin Islands | VG | 24 | 4a, 16n |
| Bulgaria | BG | 22 | 4a, 6n, 8c |
| Burundi | BI | 27 | 5n, 5n, 11n, 2n |
| Costa Rica | CR | 22 | 18n |
| Croatia | HR | 21 | 17n |
| Cyprus | CY | 28 | 8n, 16c |
| Czech Republic | CZ | 24 | 20n |
| Denmark | DK | 18 | 14n |
| Djibouti | DJ | 27 | 5n, 5n, 11n, 2n |
| Dominican Republic | DO | 28 | 4c, 20n |
| Egypt | EG | 29 | 25n |
| El Salvador | SV | 28 | 4a, 20n |
| Estonia | EE | 20 | 16n |
| Falkland Islands | FK | 18 | 2a, 12n |
| Faroe Islands | FO | 18 | 14n |
| Finland | FI | 18 | 14n |
| France | FR | 27 | 10n, 11c, 2n |
| Georgia | GE | 22 | 2a, 16n |
| Germany | DE | 22 | 18n |
| Gibraltar | GI | 23 | 4a, 15c |
| Greece | GR | 27 | 7n, 16c |
| Greenland | GL | 18 | 14n |
| Guatemala | GT | 28 | 4c, 20c |
| Honduras | HN | 28 | 4a, 20n |
| Hungary | HU | 28 | 24n |
| Iceland | IS | 26 | 22n |
| Iraq | IQ | 23 | 4a, 15n |
| Ireland | IE | 22 | 4a, 6n, 8n |
| Israel | IL | 23 | 19n |
| Italy | IT | 27 | 1a, 10n, 12c |
| Jordan | JO | 30 | 4a, 4n, 18c |
| Kazakhstan | KZ | 20 | 3n, 13c |
| Kosovo | XK | 20 | 4n, 10n, 2n |
| Kuwait | KW | 30 | 4a, 22c |
| Latvia | LV | 21 | 4a, 13c |
| Lebanon | LB | 28 | 4n, 20c |
| Libya | LY | 25 | 21n |
| Liechtenstein | LI | 21 | 5n, 12c |
| Lithuania | LT | 20 | 16n |
| Luxembourg | LU | 20 | 3n, 13c |
| Malta | MT | 31 | 4a, 5n, 18c |
| Mauritania | MR | 27 | 23n |
| Mauritius | MU | 30 | 4a, 19n, 3a |
| Moldova | MD | 24 | 2c, 18c |
| Monaco | MC | 27 | 10n, 11c, 2n |
| Mongolia | MN | 20 | 4n, 12n |
| Montenegro | ME | 22 | 18n |
| Netherlands | NL | 18 | 4a, 10n |
| Nicaragua | NI | 28 | 4a, 20n |
| North Macedonia | MK | 19 | 3n, 10c, 2n |
| Norway | NO | 15 | 11n |
| Oman | OM | 23 | 3n, 16c |
| Pakistan | PK | 24 | 4a, 16c |
| Palestine | PS | 29 | 4a, 21c |
| Poland | PL | 28 | 24n |
| Portugal | PT | 25 | 21n |
| Qatar | QA | 29 | 4a, 21c |
| Romania | RO | 24 | 4a, 16c |
| Russia | RU | 33 | 14n, 15c |
| Saint Lucia | LC | 32 | 4a, 24c |
| San Marino | SM | 27 | 1a, 10n, 12c |
| São Tomé and Príncipe | ST | 25 | 21n |
| Saudi Arabia | SA | 24 | 2n, 18c |
| Serbia | RS | 22 | 18n |
| Seychelles | SC | 31 | 4a, 20n, 3a |
| Slovakia | SK | 24 | 20n |
| Slovenia | SI | 19 | 15n |
| Somalia | SO | 23 | 4n, 3n, 12n |
| Spain | ES | 24 | 20n |
| Sudan | SD | 18 | 14n |
| Sweden | SE | 24 | 20n |
| Switzerland | CH | 21 | 5n, 12c |
| Timor-Leste | TL | 23 | 19n |
| Tunisia | TN | 24 | 20n |
| Turkey | TR | 26 | 5n, 1n, 16c |
| Ukraine | UA | 29 | 6n, 19c |
| United Arab Emirates | AE | 23 | 3n, 16n |
| United Kingdom | GB | 22 | 4a, 14n |
| Vatican City | VA | 22 | 3n, 15n |
| Yemen | YE | 30 | 4a, 4n, 18c |

## Use cases & limitations

Accounts payable teams check the IBAN on a new supplier invoice before the first payment, payroll staff catch typing slips in employee details, and developers use the registry examples as test data. For card numbers, the [credit card validator](/tools/credit-card-validator/) does the equivalent Luhn check.

Know what it does not do. National check digits inside the BBAN, such as the French RIB key or the Spanish control digits, are shown but not verified; the mod 97 check catches the same slips in almost every case. The tool does not look up the bank's name or BIC, because that needs a bank directory and would mean sending the IBAN somewhere. Most importantly, a valid IBAN is not proof of who owns the account: payment-redirection scams use genuine, valid IBANs, and only a phone call to a known contact catches them.

## Privacy note

An IBAN belonging to a person counts as personal data under the GDPR, so this page keeps it local. Validation is plain JavaScript in this tab: the number is not sent, stored or logged, and no bank directory is queried. To share a statement or spreadsheet with account numbers in it, mask them first with the [text redactor](/tools/text-redactor/).
