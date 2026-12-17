---
name: YAML Validator
title: "YAML Validator: Check Syntax and Common Traps | PrivacyKit"
description: "Validate YAML in your browser: see each error's line and column in context, view the parsed data as JSON, and catch traps such as tabs, the Norway problem and 3.10."
category: developer
keywords:
  - yaml validator
  - yaml lint
  - yaml checker
  - validate yaml online
  - yaml syntax checker
  - yaml linter
  - check yaml file
  - yaml parser online
  - yaml norway problem
  - yaml multiple documents
icon: file-check
related:
  - json-to-yaml
  - json-formatter
  - json-diff
  - xml-formatter
  - text-diff
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I check if my YAML is valid?"
    a: >-
      Paste the YAML into the box above, or open the file. The validator
      parses it with js-yaml as you type and either shows "Valid YAML" with
      the parsed structure as JSON, or the line and column of the first error
      with the surrounding lines and a caret under the spot. Valid files can
      still carry traps, such as an unquoted `no` or `3.10`, and those are
      listed as warnings with a button that jumps to each line.
  - q: "What is the Norway problem in YAML?"
    a: >-
      The Norway problem is YAML 1.1's rule that unquoted `yes`, `no`, `on`
      and `off` are booleans, so a list of country codes containing `NO`
      (Norway) loads `false` instead of the string. YAML 1.2, from 2009, keeps
      only `true` and `false` as booleans, and js-yaml follows 1.2, but
      PyYAML and other 1.1 parsers are still common. Quoting the value
      (`"NO"`) reads the same in both, which is why the validator flags it.
  - q: "Why can't I use tabs to indent YAML?"
    a: >-
      YAML forbids tab characters in indentation because tab width varies
      between editors, and YAML structure depends entirely on exact
      indentation. js-yaml stops with "tab characters must not be used in
      indentation" at the offending line. Tabs are fine inside values and
      quoted strings. Set your editor to insert spaces for `.yml` and
      `.yaml` files; two spaces per level is the common style.
  - q: "Why does my YAML value turn into null after a # sign?"
    a: >-
      A `#` that follows a space starts a comment in YAML, so `color: #ff8800`
      is a key with an empty value (null) and a comment. Colour codes, issue
      numbers and channel names such as `#general` all hit this. Put the value
      in quotes, `color: "#ff8800"`, and it loads as a string. A `#` with no
      space before it, as in `url: https://site/page#top`, stays part of the
      value.
  - q: "Why did version 3.10 become 3.1?"
    a: >-
      Version 3.10 becomes 3.1 because an unquoted `3.10` is a floating-point
      number in YAML, and the trailing zero means nothing to a number. This
      bites GitHub Actions matrices that list Python `3.10`, which then
      ask for a Python 3.1 that does not exist. Quote version strings (`"3.10"`). The same logic
      turns `0755` into 755 and a postcode like `0800` into 800 under YAML
      1.2, and makes `0755` the octal value 493 under YAML 1.1.
  - q: "Can one YAML file hold several documents?"
    a: >-
      One YAML file can hold several documents separated by lines of three
      dashes (`---`), which is how Kubernetes manifests bundle a Deployment
      and a Service together. The validator reads every document in the
      stream, reports how many it found, and shows them as a JSON array with
      one entry per document. Anchors defined in one document cannot be used
      in the next.
  - q: "Are duplicate keys allowed in YAML?"
    a: >-
      Duplicate keys are not allowed: the YAML specification requires every
      key in a mapping to be unique, and js-yaml rejects the file at the second
      occurrence. Several popular parsers, PyYAML among them, accept the file
      anyway and keep the last value, so a duplicated `image:` or `replicas:`
      can silently override the first. The validator stops at the parser's
      error and also lists every duplicate it finds as a warning.
  - q: "Does it check my file against Kubernetes, Docker Compose or GitHub Actions rules?"
    a: >-
      No: this is a YAML syntax validator, not a schema validator, so it
      confirms the file parses and shows the data a program would receive,
      but not whether a Deployment is missing `spec.selector` or a workflow
      misspells `runs-on`. Use the platform's own tools for that, such as
      `kubectl apply --dry-run=server`, `docker compose config` or
      actionlint. Unknown tags like CloudFormation's `!Ref` are accepted when
      the custom tags option is on.
---

## How to use

1. Paste YAML into the box, drop a `.yml` file onto it, or press **Open file**. **Sample** loads a two-document config with six deliberate traps.
2. Results appear as you type. A green badge means the YAML parsed cleanly; an amber one means it parsed but has warnings; a red one means it failed.
3. On failure, read the line and column under the button, the lines leading up to the error with a caret under the column, and the plain-English hint below them. **Validate** (or Ctrl/Cmd+Enter) also moves the cursor to the error.
4. Work through **Warnings**: each entry names the problem, and its **Line** button selects that line in the input.
5. Check **Parsed structure (JSON)** to see the data exactly as a program will get it. **Copy** it or **Download** it as `parsed.json`.

## How it works

The YAML validator runs two passes over your text: a full parse with js-yaml, and a line-by-line lint for valid YAML that likely means something else. The parse follows the [YAML 1.2 specification](https://yaml.org/spec/1.2.2/) with js-yaml's default schema, which adds timestamps and `<<` merge keys to the core types. It reads every document in the stream and stops at the first fatal error, giving its line and column. The lint pass skips comments and block scalars (`|` and `>`), then checks each plain, unquoted value against a list of known traps.

Here is what the sample's first document loads as:

```json
{"service": "harbour-cam", "version": 3.1, "country": "NO",
 "ports": ["22:22", "8080:80"],
 "palette": {"primary": null, "accent": "#f4a259"}, "mode": 755}
```

Four values are not what the author typed: `3.10` lost its zero, `#0b6e4f` became a comment, `0755` became 755, and `NO` survived only because js-yaml follows YAML 1.2. The table shows how the same unquoted values load under each version:

| Unquoted value | YAML 1.2 (js-yaml, this tool) | YAML 1.1 (PyYAML and similar) |
|---|---|---|
| `NO`, `no`, `off` | string | `false` |
| `yes`, `on` | string | `true` |
| `3.10` | `3.1` | `3.1` |
| `0755` | `755` | `493` (octal) |
| `22:22` | string `"22:22"` | `1342` (base 60) |
| `#0b6e4f` after a space | `null` (comment) | `null` (comment) |
| `2026-04-02` | timestamp | date |

Quoting the value gives the same string under both versions, which is the fix every warning suggests.

## Use cases & limitations

Run a file through this before committing a CI workflow, a Helm values file, a Docker Compose file or an Ansible playbook, or when a deploy fails with a parser message that names a line you cannot spot the problem on. To convert between formats rather than check one, use the [JSON to YAML converter](/tools/json-to-yaml/); to see what changed between two configs once both are loaded as JSON, the [JSON diff checker](/tools/json-diff/) compares them by path.

The lint is a heuristic that reads one line at a time. It does not look inside flow collections (`{ }` and `[ ]`) or multi-line quoted strings, and its duplicate-key check follows block indentation only. The parser reports one error at a time, so a badly broken file is fixed in rounds. Dates load as timestamps and show in the JSON as UTC strings, and `.inf` and `.nan` show as `null` because JSON cannot hold them.

## Privacy note

Configuration files often hold hostnames, credentials and internal URLs, so nothing pasted here leaves the device. js-yaml is part of this page's own script, and the parse, the lint and the JSON download all run in the tab.
