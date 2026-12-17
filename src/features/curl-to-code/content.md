---
name: Curl to Code Converter
title: 'Curl to Code: Convert curl to fetch, Python, Go, PHP | PrivacyKit'
description: 'Convert a curl command to JavaScript fetch, Node.js axios, Python requests, Go net/http or PHP cURL, with warnings for unsupported flags and secrets. In-browser.'
category: developer
keywords:
  - curl to code
  - convert curl command
  - curl to python
  - curl to fetch
  - curl to javascript
  - curl to go
  - curl to php
  - curl to axios
  - curl converter
  - curl to python requests
  - copy as curl
icon: terminal-2
related:
  - json-formatter
  - url-encoder-decoder
  - base64-encoder-decoder
  - jwt-decoder
  - url-cleaner
  - regex-tester
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: 'How do I convert a curl command to Python requests?'
    a: >-
      To convert a curl command to Python requests, paste it above and press
      **Python requests**. Each `-H` becomes an entry in a `headers` dict, a
      JSON `-d` body becomes a Python dict passed as `json=`, a form body
      becomes `data=`, `-F` uploads become `files=`, `-u` becomes `auth=`,
      `-m 30` becomes `timeout=30` and `-k` becomes `verify=False`. The
      result runs as a standalone script once `pip install requests` is done.
  - q: 'How do I copy a request as cURL from my browser?'
    a: >-
      Copying a request as cURL takes three clicks in any desktop browser.
      Open the developer tools (F12), switch to the **Network** panel, reload
      if needed, then right-click the request. Chrome and Edge offer **Copy >
      Copy as cURL**, with bash and cmd variants on Windows (both paste here);
      Firefox has **Copy Value > Copy as cURL**; Safari has **Copy as cURL**.
      The copied command includes your cookies and session headers, so the
      converter flags them.
  - q: 'What does curl -d do?'
    a: >-
      The curl `-d` option sends data in the request body and switches the
      method to POST, labelled `application/x-www-form-urlencoded` unless you
      add your own Content-Type header. Several `-d` options are joined with
      `&`. A value starting with `@` is read from that file with line breaks
      removed; `--data-binary` keeps the file byte for byte, and `--data-raw`
      treats a leading `@` as plain text.
  - q: 'Does the generated code follow redirects like curl?'
    a: >-
      Redirect handling differs: curl only follows a 3xx redirect when you
      pass `-L`, while fetch, axios, Python requests and Go's `http.Client`
      all follow redirects by default. PHP's cURL extension behaves like the
      curl tool, so `-L` becomes `CURLOPT_FOLLOWLOCATION`. When the command
      has no `-L`, the notes list says which libraries will behave
      differently.
  - q: 'What does curl -k do, and is it safe?'
    a: >-
      The curl `-k` (or `--insecure`) flag skips TLS certificate checks, so
      the connection is encrypted but the server's identity is never
      confirmed, and anyone able to intercept traffic can impersonate it.
      The converter carries it over as `verify=False`, `InsecureSkipVerify`,
      `rejectUnauthorized: false` or `CURLOPT_SSL_VERIFYPEER`, each marked
      with a warning; browser fetch has no equivalent at all. Fix or trust
      the certificate rather than shipping that setting.
  - q: 'Why are some headers missing when I run the fetch code in a browser?'
    a: >-
      Browsers silently drop a fixed list of "forbidden" request headers from
      fetch, including Cookie, Host, Origin, Referer, Accept-Encoding,
      Connection and Content-Length, because the browser itself controls
      them. A command copied from DevTools often contains several. The
      converter names the affected headers under the output; the same code
      sends them unchanged from Node.js 18 or later.
  - q: 'Is it safe to paste a curl command containing an API key here?'
    a: >-
      A curl command pasted here is parsed by JavaScript in this tab and
      never sent anywhere: the converter does not run the request or upload
      the text. The generated code, however, contains any token exactly as
      written, so the tool lists every credential it spots (Authorization and
      Cookie headers, `-u` passwords, key-like query parameters) as a
      reminder to move them into environment variables before committing.
---

Curl to code conversion takes a command copied from API documentation or your browser's network panel and rewrites it as JavaScript fetch, Node.js axios, Python requests, Go net/http or PHP cURL, listing anything that did not carry across.

## How to use

1. Paste the command into the top box. Line continuations in bash (`\`), Windows cmd (`^`) and PowerShell (`` ` ``) styles are all understood, and a leading `$ ` prompt is ignored.
2. Pick a target language. The choice is remembered for your next visit.
3. Read the warnings under the output: options that were skipped, headers a browser will drop, and any credentials found.
4. Press **Copy**, or **Download** to save a ready-named file such as `main.go` or `request.py`.

## How it works

The converter splits the command into words the way a POSIX shell does, maps each curl option onto a request model (method, URL, headers, body, authentication and connection settings), then writes that model out in each library's own idiom. Quoting is resolved first: single quotes keep everything literally, double quotes allow `\"` escapes, and Chrome's `$'…'` strings decode `\n`, `é` and friends.

Take this command:

```
curl -u reports:Tq7x9 https://stats.example.net/api/v2/export -G \
  --data-urlencode 'from=2026-12-01' --data-urlencode 'q=region:apac sales' \
  -H 'Accept: text/csv' -m 30
```

`-G` turns the data into a query string, so the method stays GET and the URL becomes `…/export?from=2026-12-01&q=region%3Aapac%20sales`: `--data-urlencode` percent-encodes only the part after the first `=`. `-u` is [HTTP Basic authentication](https://www.rfc-editor.org/rfc/rfc7617), so fetch receives `Authorization: Basic cmVwb3J0czpUcTd4OQ==`, the Base64 of `reports:Tq7x9`, while requests, axios, Go and PHP use their own auth helpers. `-m 30` is a 30-second limit on the whole transfer. The Python version reads:

```python
response = requests.get(
    'https://stats.example.net/api/v2/export?from=2026-12-01&q=region%3Aapac%20sales',
    headers=headers,
    auth=('reports', 'Tq7x9'),
    timeout=30,
)
```

JSON bodies get special treatment. When the Content-Type mentions JSON and the body parses, it is rebuilt as a native value: a Python dict with `True`, `False` and `None`, an object literal for axios, and a `JSON.stringify()` call for fetch, so you can edit fields as code instead of inside an escaped string. Go and PHP keep the exact bytes, in a raw backtick string or single quotes.

| curl option | Meaning | Python requests | Go net/http |
|---|---|---|---|
| `-X PATCH` | Request method | `requests.patch()` | `http.NewRequest("PATCH", …)` |
| `-H 'K: V'` | Header | `headers` dict | `req.Header.Set` |
| `-d`, `--data-raw` | Form-encoded body | `data=` | `strings.NewReader` |
| `--json` | JSON body and headers | `json=` | body plus two headers |
| `-F name=@file` | Multipart upload | `files=` | `multipart.Writer` |
| `-u user:pass` | Basic auth | `auth=` | `req.SetBasicAuth` |
| `-k` | Skip TLS checks | `verify=False` | `InsecureSkipVerify` |
| `-m 30` | Total timeout | `timeout=30` | `Client.Timeout` |

## Use cases & limitations

Typical moments: turning an example from API docs into the language your service is written in, replaying a request you caught in DevTools inside a test, or handing a teammate a Python snippet in place of a bash one-liner. To inspect a token found in the command, paste it into the [JWT decoder](/tools/jwt-decoder/); to read a JSON response, use the [JSON formatter](/tools/json-formatter/).

Some things cannot be translated. Shell variables and `$(…)` substitutions are copied literally, not evaluated. Browser fetch cannot read local files, so `@file` bodies and uploads appear as clearly marked placeholders there (the other languages read the file). Proxies, client certificates, cookie jars and Digest or NTLM authentication are reported as unsupported rather than half-converted.

## Privacy note

Parsing and code generation run in this tab, and the converter never sends the request it describes.
