---
title: Regular Expressions Cheat Sheet
description: "A JavaScript-first regex cheat sheet: anchors, classes, quantifiers, groups, lookarounds and flags, PCRE and Python differences, tested patterns, backtracking traps."
tools:
  - regex-tester
relatedGuides:
  - url-tracking-parameters
  - cidr-subnetting-explained
updated: 2026-12-17
---

A regular expression is a pattern that describes a set of strings: anchors such as `^` and `$` fix where a match may sit, classes such as `\d` and `[a-f]` match one character from a set, quantifiers such as `+` and `{2,4}` repeat what precedes them, and groups capture or combine parts. The tables below use JavaScript syntax, which is what browsers and Node run, and note where PCRE (PHP, nginx, `grep -P`) and Python's `re` module behave differently.

Every pattern and flavour difference on this page was run in Node 24, Python 3.13 and PCRE2 10.49 before it was written down. Paste any of them into the [regex tester](/tools/regex-tester/) to watch the matches and groups update as you edit.

## Anchors and boundaries

| Token | Matches | Flavour notes |
| --- | --- | --- |
| `^` | Start of input, or of each line with `m` | Same everywhere |
| `$` | End of input, or of each line with `m` | Python and PCRE also match just before a final `\n`; JavaScript does not |
| `\b` / `\B` | A word boundary / anywhere that is not one | ASCII-only in JavaScript, even with `u`; Unicode-aware in Python |
| `\A`, `\z` | Absolute start and end of input | PCRE (Python spells the end `\Z`). JavaScript has neither, and without `u` it reads `\A` as a plain letter A |

The `$` difference bites when validating input read from a file or form: `/cat$/.test("cat\n")` is false in JavaScript, while Python's `re.search(r"cat$", "cat\n")` succeeds.

## Character classes

| Token | Matches | Flavour notes |
| --- | --- | --- |
| `.` | Any character except a line break | Add the `s` flag (Python `re.S`) to include line breaks |
| `\d` / `\D` | A digit 0 to 9 / anything else | Python matches any Unicode digit, so `\d` accepts Arabic-Indic `٣` |
| `\w` / `\W` | `[A-Za-z0-9_]` / anything else | Python also counts letters like `é` as word characters |
| `\s` / `\S` | Whitespace / anything else | JavaScript includes no-break space (U+00A0) and the byte-order mark (U+FEFF) |
| `[aeiou]`, `[^aeiou]`, `[a-f]` | One of a set, none of a set, a range | An unescaped `-` is literal only at the start or end of a class |
| `\p{L}`, `\p{Script=Greek}` | A Unicode property | JavaScript needs `u` or `v` (without them `\p{L}` matches the literal text `p{L}`); Python's `re` has no `\p` at all |

## Quantifiers

| Token | Repeats | Notes |
| --- | --- | --- |
| `*`, `+`, `?` | 0 or more, 1 or more, 0 or 1 | Greedy: take as many as possible, give back if needed |
| `{3}`, `{3,}`, `{3,6}` | Exactly 3, at least 3, 3 to 6 | |
| `*?`, `+?`, `{3,6}?` | Same counts, lazy | Take as few as possible |
| `*+`, `++`, `?+` | Same counts, possessive | Never give back. PCRE and Python 3.11+; a SyntaxError in JavaScript |

## Groups, references and lookarounds

| Syntax | Meaning | Flavour notes |
| --- | --- | --- |
| `(abc)` | Capturing group, numbered by its opening bracket | |
| `(?:abc)` | Group without capturing | |
| `(?<year>\d{4})` | Named group | Python only accepts `(?P<year>...)`; PCRE takes both |
| `\1`, `\k<year>` | Backreference to a group | Python writes `(?P=year)` |
| `(?>abc)` | Atomic group: no backtracking into it | PCRE and Python 3.11+; not in JavaScript |
| `a\|b` | Either side | Lowest precedence, so wrap it: `^(?:a\|b)$` |
| `(?=abc)`, `(?!abc)` | Followed by / not followed by | |
| `(?<=abc)`, `(?<!abc)` | Preceded by / not preceded by | JavaScript allows any length. Python needs a fixed width, and PCRE2 a bounded one: `(?<=\$\s*)` fails there, `(?<=\$\s{0,3})` works |

In replacement strings JavaScript uses `$1`, `$<year>` and `$&` for the whole match. Python uses `\1` and `\g<year>`.

## Flags

| Flag | Effect |
| --- | --- |
| `g` | Find every match. The regex keeps a `lastIndex`, so calling `.test()` repeatedly on one `g` regex alternates true and false |
| `i` | Case-insensitive |
| `m` | `^` and `$` match at line breaks |
| `s` | `.` also matches line breaks |
| `u` | Unicode mode: whole code points, `\p{...}`, stricter syntax |
| `v` | Unicode sets (ES2024): class arithmetic such as `[\p{L}--[a-z]]` |
| `y` | Sticky: match only at `lastIndex` |
| `d` | Report start and end indices for every group |

PCRE and Python accept an inline `(?i)` at the start of a pattern. JavaScript rejects that form but, since ES2025, accepts scoped modifiers like `(?i:abc)`, which Node 24 runs.

## Ten patterns, tested

1. **ISO date shape:** `^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$` accepts `2026-12-17` and rejects `2026-13-01` and `2026-1-5`. It also accepts `2026-02-31`, because a regex checks shape, not the calendar; parse the date to be sure.
2. **CSS hex colour:** `^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$` with `i` accepts `#1F7A4D`, `#fff` and the alpha form `#F4F1EA80`, and rejects `#12345`.
3. **IPv4 address:** `^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$` checks each octet's range, so `192.168.10.65` passes while `256.1.1.1` and the leading-zero `192.168.010.1` fail.
4. **Email sanity check:** `^[^\s@]+@[^\s@]+\.[^\s@]+$` catches typos such as `two@@signs.com` without pretending to implement the email RFCs. It rejects `no-dot@localhost`, which is technically valid, so send a confirmation message instead of trusting any pattern.
5. **UUID version 4:** `^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$` with `i` pins the version digit to 4 and the variant digit to 8, 9, a or b.
6. **Semantic version:** `^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\da-z-]+(?:\.[\da-z-]+)*))?$` with `i` accepts `6.4.8` and `2.0.0-rc.1` and rejects `01.2.3`. Build metadata after `+` is left out for brevity.
7. **Trailing whitespace:** replace `/[ \t]+$/gm` with an empty string. Without `m`, only the last line is cleaned.
8. **Thousands separators:** replace `/\B(?=(\d{3})+(?!\d))/g` with `,` and `1797465600` becomes `1,797,465,600`. The lookahead also fires after a decimal point, turning `1234.5678` into `1,234.5,678`, so apply it to whole numbers only.
9. **Doubled words:** `/\b(\w+)\s+\1\b/gi` finds `the the` and `The the` in proofreading passes.
10. **Access log fields:** `^(?<ip>\S+) \S+ \S+ \[(?<time>[^\]]+)\] "(?<method>[A-Z]+) (?<path>\S+)` splits a combined-format log line such as `203.0.113.9 - - [17/Dec/2026:08:45:00 +1100] "GET /tools/regex-tester/ HTTP/2.0" 200 5120` into named groups.

## Catastrophic backtracking

JavaScript, PCRE, Python, Java and .NET all use backtracking engines by default. When part of a pattern fails, the engine steps back and tries a different way to divide the input among the quantifiers. Usually there are only a few alternatives. Nest one quantifier inside another, so that the same characters can be grouped many different ways, and the number of alternatives grows exponentially with the length of the input. The engine only explores them all when the overall match fails.

Here is a pattern that looks harmless, meant to accept a run of words separated by single spaces:

```js
/^(\w+\s?)*$/
```

Because `\s?` is optional, `Mira` can be one `\w+` run or `Mi` + `ra`, or `M` + `i` + `ra`, and so on. On valid input it returns at once. Add one character it cannot match, an exclamation mark, and single runs on Node 24 looked like this:

| Input | Length | Time to fail |
| --- | --- | --- |
| `Mira Okafor Lena Brandt!` | 24 | 2 ms |
| `Mira Okafor Lena Brandt Tomas!` | 30 | 28 ms |
| `Mira Okafor Lena Brandt Tomas Ruiz!` | 35 | 220 ms |
| `Mira Okafor Lena Brandt Tomas Ruiz Ana!` | 39 | 1.1 s |
| Ten names and a `!` | 56 | still running after 60 s |

A web form that checks names with this pattern can be stalled by one pasted line. This is not hypothetical. On 2 July 2019 a single Cloudflare firewall rule containing `.*(?:.*=.*)` pushed CPUs across its network to nearly 100%, and visitors to the sites behind it got 502 errors for 27 minutes.

The fixes, in order of preference:

- **Make every split unambiguous.** `^\w+(?:\s\w+)*$` requires a space between words, so each character has exactly one place to go. It rejects all of the inputs above in under 0.01 ms, and a 100,000-character string in about half a millisecond.
- **Use atomic groups or possessive quantifiers** where the flavour has them: `(?>\w+)` in PCRE or Python 3.11+ cannot be re-split.
- **Cap the input length** before matching anything a stranger can type.
- **Isolate untrusted patterns.** The regex tester runs each pattern in a Web Worker with a two-second watchdog for exactly this reason. Servers that accept patterns from users should use a linear-time engine such as RE2, Go's `regexp` or Rust's `regex`, which give up backreferences and lookarounds in exchange for a guaranteed running time.

## Sources

- [ECMAScript Language Specification: RegExp (Regular Expression) Objects](https://tc39.es/ecma262/#sec-regexp-regular-expression-objects)
- [MDN Web Docs: Regular expressions guide](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Regular_expressions)
- [Python documentation: re, regular expression operations](https://docs.python.org/3/library/re.html)
- [PCRE2 documentation: pcre2pattern](https://www.pcre.org/current/doc/html/pcre2pattern.html)
- [Cloudflare: Details of the Cloudflare outage on July 2, 2019](https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/)
