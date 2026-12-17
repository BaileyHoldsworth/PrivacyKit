---
name: String Escape & Unescape
title: 'Escape String Online: JSON, JS, HTML, SQL & CSV | PrivacyKit'
description: Escape a string online or unescape it for JSON, JavaScript, HTML, XML, URLs, regex, SQL, CSV, shell, C and Java, with a note on each format's limits. Runs locally.
category: encoding
keywords:
  - escape string online
  - string escape
  - unescape string
  - json escape
  - javascript string escape
  - sql escape single quote
  - csv escape quotes
  - regex escape
  - shell escape single quote
  - java string escape
  - xml escape
icon: backslash
related:
  - html-entities
  - url-encoder-decoder
  - json-formatter
  - regex-tester
  - sql-formatter
  - json-to-csv
  - base64-encoder-decoder
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: 'How do I escape a string for JSON?'
    a: >-
      To escape a string for JSON, put a backslash before every double quote
      and backslash, and write control characters as escapes: a line break
      becomes `\n`, a tab `\t`, and the remaining controls below U+0020 become
      `\b`, `\f` or `\u00XX`. Nothing else has to change, because JSON strings may hold any
      other Unicode character as is. Tick **Escape non-ASCII characters** if
      the consumer only accepts ASCII; `é` then becomes `\u00E9` and an emoji
      becomes a surrogate pair such as `\uD83D\uDE00`.
  - q: 'How do you escape a single quote in SQL?'
    a: >-
      A single quote in a SQL string literal is escaped by doubling it, so
      `O'Brien` is written `'O''Brien'`. That rule is in the SQL standard and
      works in PostgreSQL, SQLite, SQL Server and Oracle; MySQL also accepts
      `\'`. Escaping by hand is the fallback, not the fix: a parameterised
      query sends the value separately from the SQL text, so no quoting
      mistake can turn data into code.
  - q: 'How do I put a single quote inside a single-quoted shell string?'
    a: >-
      A single-quoted shell string cannot contain a single quote at all, so
      you close the quotes, add a backslash-escaped quote and reopen them:
      `it's` becomes `'it'\''s'`. The shell joins the three adjacent pieces
      into one argument. Inside single quotes nothing else is special, not
      `$`, not backticks and not backslashes, which is why this form is the
      safest way to pass arbitrary text to sh, bash or zsh.
  - q: 'Which characters need escaping in a regular expression?'
    a: >-
      Fourteen characters need a backslash to match literally in most regex
      flavours: `. ^ $ * + ? ( ) [ ] { } |` and the backslash itself.
      JavaScript regex literals also need `/` escaped, and this tool does
      that too, which other flavours accept harmlessly. Inside a character
      class the rules shrink: only `]`, `\`, `^` and `-` matter there. POSIX
      basic regex (grep and sed without `-E`) is the exception, because there
      `\(` and `\{` switch grouping on.
  - q: 'How do I escape a comma or double quote in a CSV file?'
    a: >-
      To escape a comma or double quote in CSV, wrap the whole field in
      double quotes and write each double quote inside it twice. The value
      `5" pipe, steel` becomes `"5"" pipe, steel"`. Fields containing a line
      break follow the same rule. Backslash escapes such as `\"` are not part
      of the CSV format, and Excel, Google Sheets and Python's csv module will
      show the backslash as a literal character.
  - q: 'Is escaping enough to prevent XSS or SQL injection?'
    a: >-
      Escaping prevents injection only when it matches the exact context the
      value lands in. HTML-escaping stops `<script>` in text between tags but
      does nothing for a `javascript:` URL in an `href`, and SQL quote
      doubling does nothing for a table name or a `LIKE` pattern. Templates
      that escape automatically and parameterised queries are the dependable
      defences; use manual escaping for generated config, test data and
      one-off scripts.
  - q: 'Is it safe to escape a string online with this page?'
    a: >-
      Escaping a string online with this page is safe because the
      conversion runs as JavaScript inside your browser tab and the text is
      never sent anywhere. HTML unescaping uses the bundled he library, and
      every other format is a few dozen lines of code in the page itself, so
      SQL snippets, connection strings or file paths you paste stay on your
      device.
---

Most people looking for an escape string online tool need one particular syntax right now, and this page covers twelve of them, in both directions, with a note under the menu on what each format's escaping does and does not protect against.

## How to use

1. Choose the **Format**: a code string literal (JSON, JavaScript, C, Java), markup (HTML text, HTML attribute, XML), or a web, data or shell format.
2. Leave **Direction** on *Escape* to turn raw text into its escaped form, or switch to *Unescape* to read an escaped value back. Wrapping quotes on pasted input are removed automatically when unescaping.
3. Set any options that appear for that format: surrounding quotes, ASCII-only output, the JavaScript quote character, `+` for spaces in URLs, the SQL dialect, or CSV quoting rules.
4. Type or paste into the input box. The output updates as you type, and anything the format cannot represent, such as a raw line break inside a JSON string, is reported with its position.
5. Copy the result, download it as a text file, or press **Swap** to run it back the other way and confirm it round-trips.

## How it works

String escaping replaces every character that a syntax treats as special with a sequence the parser reads back as that literal character. Take the 26-character line `Ana's "50%" deal, C:\files` and escape it as a JSON string. JSON (defined in [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259)) reserves two characters inside strings: the double quote, which would end the string, and the backslash, which starts an escape. Each of the two quotes becomes `\"` and the backslash becomes `\\`, three insertions in all, giving `Ana's \"50%\" deal, C:\\files` at 29 characters. The apostrophe, percent sign and comma are ordinary characters in JSON and stay as they are. Unescaping walks the text left to right, and every backslash consumes the character after it.

The same line comes out differently in each format, because each parser has different special characters:

| Format | Escaped output |
|---|---|
| JavaScript (single quotes) | `Ana\'s "50%" deal, C:\\files` |
| HTML attribute | `Ana&#39;s &quot;50%&quot; deal, C:\files` |
| XML | `Ana&apos;s &quot;50%&quot; deal, C:\files` |
| URL component | `Ana's%20%2250%25%22%20deal%2C%20C%3A%5Cfiles` |
| SQL (standard) | `Ana''s "50%" deal, C:\files` |
| SQL (MySQL) | `Ana\'s \"50%\" deal, C:\\files` |
| CSV field | `"Ana's ""50%"" deal, C:\files"` |
| POSIX shell | `'Ana'\''s "50%" deal, C:\files'` |

Note how the backslash is special in JSON, JavaScript and MySQL but plain text in standard SQL, HTML, CSV and shell single quotes. Copying a value escaped for one format into another is the most common source of doubled or missing backslashes.

## Use cases & limitations

Typical jobs: pasting a multi-line error message into a JSON fixture, putting a Windows path into a C# string, building a `grep -E` pattern from a literal file name, quoting a value for a [CSV file per RFC 4180](https://www.rfc-editor.org/rfc/rfc4180), or reading back the `\u` soup in a log line. For full documents, the [JSON formatter](/tools/json-formatter/) validates whole JSON and the [HTML entity encoder](/tools/html-entities/) covers every named entity; for a whole URL rather than one component, the [URL encoder / decoder](/tools/url-encoder-decoder/) follows [RFC 3986](https://www.rfc-editor.org/rfc/rfc3986) part by part.

Limits: each format treats the whole input as a single value, so the CSV mode quotes one field rather than a file, and the shell mode quotes one argument. Python, Go and Rust string literals are not separate modes; JSON-mode output (without the non-ASCII option) also reads correctly as a Python or Go string literal, while Rust is stricter and wants `\u{41}` rather than `\u0041`. Bash's `$'…'` ANSI-C quoting and PostgreSQL's `E'…'` strings are not produced.
