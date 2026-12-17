---
name: Gitignore Generator
title: 'Gitignore Generator: Build a .gitignore File Online | PrivacyKit'
description: 'Gitignore generator with 35 hand-written templates for languages, frameworks, editors and operating systems, merged with no duplicate lines. Copy or download.'
category: developer
keywords:
  - gitignore generator
  - gitignore template
  - create gitignore
  - .gitignore file
  - gitignore for node
  - python gitignore
  - unity gitignore
  - gitignore example
  - what to put in gitignore
  - gitignore maker
icon: brand-git
related:
  - curl-to-code
  - regex-tester
  - text-diff
  - json-to-yaml
  - key-generator
  - hash-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: 'How do I create a .gitignore file?'
    a: >-
      To create a .gitignore file, tick the templates that match your
      project above, then download the result or copy it into a new file
      named exactly `.gitignore` in the root of your repository, next to the
      `.git` folder. Code editors save the name without complaint. In
      Windows File Explorer, type `.gitignore.` with a trailing dot and the
      dot is dropped, leaving the correct name. Commit the file so everyone
      on the project shares it.
  - q: 'Why is git still tracking a file that is in .gitignore?'
    a: >-
      Git keeps tracking a file that was committed before its pattern was
      added, because .gitignore only applies to untracked files. Remove it
      from the index with `git rm --cached path/to/file` (add `-r` for a
      folder), then commit. The file stays on your disk, and from then on
      the pattern keeps it out. A secret that was already pushed should be
      rotated as well, since it remains in the history.
  - q: 'What should I put in a .gitignore file?'
    a: >-
      A .gitignore file should list everything a tool can regenerate or that
      belongs to one machine: dependency folders such as `node_modules/` or
      `.venv/`, build output like `dist/` and `target/`, caches, logs, editor
      settings, operating system clutter such as `.DS_Store`, and secrets in
      `.env` files. Lock files (`package-lock.json`, `Cargo.lock`,
      `poetry.lock`) are the usual exception: commit them so every install
      resolves the same versions.
  - q: 'How do I ignore everything in a folder except one file?'
    a: >-
      To ignore a folder's contents but keep one file, write `folder/*` and
      then `!folder/keep.txt` on a later line. Writing `folder/` instead does
      not work, because git never looks inside an excluded directory, so the
      `!` rule is never reached. The VS Code template here uses that pattern
      (`.vscode/*` plus `!.vscode/settings.json`), as does the Rails one with
      `/log/*` and `!/log/.keep`.
  - q: 'Should .env files be in .gitignore?'
    a: >-
      A .env file belongs in .gitignore, because it normally holds API keys,
      database passwords and tokens that should never reach a shared
      repository. Commit a `.env.example` with placeholder values instead, so
      others know which variables to set. The secrets template ignores `.env`
      and `.env.*`, then re-includes `.env.example`, `.env.sample` and
      `.env.template`.
  - q: 'What does a slash mean in a .gitignore pattern?'
    a: >-
      A slash changes where a .gitignore pattern can match. A trailing slash
      limits it to directories, so `build/` ignores any folder named build at
      any depth. A leading or middle slash anchors it to the folder holding
      the .gitignore: `/build` matches only the top-level one, and
      `docs/build` only that path. Without any slash, `*.log` matches files
      in every folder.
  - q: 'Can a repository have more than one .gitignore?'
    a: >-
      A repository can hold a .gitignore in any folder, each applying to its
      own folder and everything below it. Git also reads
      `.git/info/exclude` for patterns you do not want to commit, and a
      personal global file set with `git config --global core.excludesFile
      ~/.gitignore_global`, which is a tidy home for editor and operating
      system patterns that apply to every project.
---

This gitignore generator assembles a .gitignore file from 35 short templates, each written for this page, covering languages, frameworks, editors, operating systems and secrets, and merges them so no pattern appears twice.

## How to use

1. Tick every template that applies. A typical web app needs its language (Node.js), its framework (Vite or Next.js), the editors the team uses and the operating systems they work on, plus **.env files and secrets**.
2. Type in **Filter templates** to find one quickly; it matches names and related words, so "pycharm" finds JetBrains IDEs.
3. Add anything specific to your project under **Your own patterns**, such as an uploads folder or a local database file.
4. Leave **Label each section with a comment** ticked to keep the file readable, then press **Copy** or **Download**. Your selection is remembered for next time.

## How it works

A .gitignore file is a list of glob patterns that git tests against every untracked path, top to bottom, with the last matching line deciding; the generator writes the chosen templates in a fixed order and drops any pattern that an earlier section already wrote. The full syntax is in the [gitignore documentation](https://git-scm.com/docs/gitignore).

Pick Node.js, Vite, macOS and the secrets template. Node.js contributes 14 patterns ending in `dist/`. Vite's list starts with `dist/` too, so that line is skipped and counted as a duplicate, leaving `dist-ssr/`, `*.local` and `vite.config.*.timestamp-*`. macOS adds 10 and the secrets template 12, for 39 patterns and 1 duplicate merged. Now follow one path through the secrets section: `.env.production` matches `.env.*`, so it is ignored. `.env.example` matches `.env.*` as well, but the later line `!.env.example` matches it too, and because the last match wins, the example file stays visible to git.

| Pattern | What it matches |
|---|---|
| `*.log` | Files ending in .log, in any folder |
| `build/` | Folders named build, at any depth |
| `/build` | Only the build at the top level |
| `docs/*.md` | Markdown files directly inside docs |
| `**/cache` | cache at any depth |
| `logs/**` | Everything inside logs |
| `*.py[cod]` | .pyc, .pyo and .pyd files |
| `!keep.log` | Re-include something an earlier line ignored |
| `\#notes` | A file whose name really starts with # |

## Use cases & limitations

It is handy when starting a repository, when a project picks up a second stack (a Python service beside a Node front end), or when tidying a repo that has been committing `.DS_Store` files for years. If you are checking a pattern of your own, the [regex tester](/tools/regex-tester/) helps with the logic, though gitignore globs are simpler than regular expressions.

The templates cover each tool's default output locations. A build configured to write elsewhere needs its own line. Ignoring a file does not untrack one that is already committed (see the FAQ for `git rm --cached`). Some teams commit parts of `.idea/` or `Pods/`; those choices are left as comments or whole-folder rules you can edit. Editor and operating system patterns are partly a matter of taste, too: some maintainers ask each contributor to keep them in a personal global excludes file, so the shared .gitignore lists only what the project itself produces.
