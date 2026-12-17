---
name: Chmod Calculator
title: 'Chmod Calculator: Octal and Symbolic Permissions | PrivacyKit'
description: Chmod calculator for Linux and macOS permissions. Tick boxes or type 755 or rwxr-xr-x, see setuid, setgid and sticky, and copy the chmod command. Works offline.
category: developer
keywords:
  - chmod calculator
  - chmod 755
  - chmod 644
  - linux file permissions calculator
  - unix permissions calculator
  - octal permissions
  - rwxr-xr-x
  - chmod command generator
  - setuid setgid sticky bit
  - symbolic permissions
icon: lock-access
related:
  - docker-run-to-compose
  - number-base-converter
  - subnet-calculator
  - cron-builder
  - hash-generator
  - regex-tester
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What does chmod 755 mean?"
    a: >-
      chmod 755 gives the owner read, write and execute (7 = 4 + 2 + 1) and
      gives the group and everyone else read and execute (5 = 4 + 1), which
      `ls -l` shows as `rwxr-xr-x`. Anyone can open or run the item, but only
      the owner can change it. That makes 755 the usual mode for directories,
      shell scripts and compiled programs, and the default most systems give
      a new directory under a umask of 022.
  - q: "What is the difference between chmod 644 and chmod 755?"
    a: >-
      chmod 644 and chmod 755 differ only in the execute bit: 644
      (`rw-r--r--`) has none, 755 (`rwxr-xr-x`) grants it to all three
      classes. Use 644 for ordinary files such as HTML, images and config, and
      755 for directories and anything meant to be run. A directory at 644 is
      broken in practice, because without execute nobody can open the files
      inside it, even though they can list the names.
  - q: "How do I chmod directories to 755 and files to 644 recursively?"
    a: >-
      Recursive chmod with one number cannot tell files from folders, so run
      two `find` commands instead: `find site -type d -exec chmod 755 {} +`
      and `find site -type f -exec chmod 644 {} +`. A one-line alternative is
      `chmod -R u=rwX,go=rX site`, where the capital X grants execute only to
      directories and to files that are already executable for someone.
      Avoid `chmod -R 755`, which marks every file as a program.
  - q: "What do s, S, t and T mean in ls -l output?"
    a: >-
      The letters s, S, t and T replace the execute column when a special bit
      is set. In the owner column, `s` means setuid plus execute and `S`
      means setuid without execute; the group column uses the same letters
      for setgid. In the others column, `t` is the sticky bit plus execute and
      `T` is sticky without execute. A capital letter almost always signals a
      mistake, since the special bit has nothing to act on.
  - q: "What is the extra leading digit in modes like 4755 or 2775?"
    a: >-
      The leading digit of a four-digit chmod mode holds the special bits:
      4 for setuid, 2 for setgid and 1 for sticky, added together like the
      other digits. So 4755 is 755 plus setuid (as on `/usr/bin/passwd`),
      2775 is a group-shared directory whose new files inherit its group, and
      1777 is the world-writable but owner-protected mode of `/tmp`. A
      three-digit mode such as 755 means that leading digit is 0.
  - q: "Why is chmod 777 considered dangerous?"
    a: >-
      chmod 777 lets every account on the machine, including the web server
      and any compromised service, modify or replace the file. On a web host
      that turns one bug in any site into a way to plant code in yours. When
      777 "fixes" an error, the real problem is usually ownership: `chown`
      the file to the user the service runs as and use 755 or 775 instead.
  - q: "Why does chmod 755 not clear the setgid bit on a directory?"
    a: >-
      GNU chmod, the version on most Linux systems, deliberately keeps a
      directory's setuid and setgid bits when given a numeric mode of up to
      four digits, so `chmod 755` leaves an existing setgid in place. Clear it
      explicitly with `chmod g-s dir`, or give an extra leading zero, as in
      `chmod 00755 dir`. macOS chmod has no such exception and applies the
      number as written.
---

A chmod calculator turns the three ways of writing Unix permissions into one another: ticks in a grid, an octal number like `750`, and the `rwxr-x---` string that `ls -l` prints. Change any of them and the other two, plus a ready-to-paste `chmod` command, update at once.

## How to use

1. Tick or untick boxes in the grid. Each row is a class of user (owner, group, others) and each column a permission worth 4, 2 or 1.
2. Or type straight into **Octal** (`640`, `2775`) or **Symbolic** (`rwsr-xr-x`). Pasting a full column from `ls -l`, such as `drwxrwsr-x+`, works too; the type letter and the trailing ACL marker are read and dropped.
3. Use the special row for setuid, setgid and sticky, or click one of the common modes to start from a known value.
4. Enter the path you want to change, choose **File** or **Directory** so the plain-English summary uses the right meanings, and tick **Recursive** if you need `-R`.
5. Copy either command. Paths with spaces or quotes are shell-quoted for you, and a name beginning with a dash gets `--` in front.

## How it works

A Unix permission mode is a 12-bit number, and this tool shows those bits in three notations. Nine bits are read, write and execute for the owner, the group and others; the top three are setuid, setgid and sticky. Each group of three bits is one octal digit, which is why read is 4, write 2 and execute 1.

Take a directory a team shares, mode 2750:

- **2** is the special digit: setgid only, so files created inside inherit the directory's group.
- **7** = 4 + 2 + 1: the owner gets `rwx`.
- **5** = 4 + 1: the group gets `r-x`, and because setgid is on, its execute column shows `s`.
- **0**: others get nothing.

So 2750 is `rwxr-s---`, and the symbolic command is `chmod u=rwx,g=rxs,o= shared`. Classes that end up with identical letters are merged (`go=rx`), a mode where all three match becomes `a=...`, and sticky is written as a separate `+t` because macOS ignores `t` when it is attached to `o` alone. The rules come from the [POSIX chmod specification](https://pubs.opengroup.org/onlinepubs/9699919799/utilities/chmod.html), which both GNU and BSD chmod follow.

| Mode | Symbolic | Typical use |
|---|---|---|
| 600 | `rw-------` | SSH private keys, `.env` files, anything only you should read |
| 644 | `rw-r--r--` | Ordinary files: HTML, images, most config |
| 664 | `rw-rw-r--` | Files a group edits together |
| 700 | `rwx------` | Private directories such as `~/.ssh` |
| 750 | `rwxr-x---` | Directories a group can read but outsiders cannot see |
| 755 | `rwxr-xr-x` | Directories, scripts and programs |
| 775 | `rwxrwxr-x` | Directories a group writes to |
| 777 | `rwxrwxrwx` | Almost never; see the FAQ below |
| 400 | `r--------` | Read-only secrets, such as AWS `.pem` keys |
| 1777 | `rwxrwxrwt` | Shared scratch directories like `/tmp` |
| 2775 | `rwxrwsr-x` | Team project directories where new files keep the group |

## Use cases & limitations

Reach for it when a deploy guide says "set 640" and you want to know what that grants, when SSH refuses a key because its permissions are "too open", or when you need to read an `ls -l` listing with an unfamiliar `S` or `T` in it. The octal digits are just base 8, and the [number base converter](/tools/number-base-converter/) shows the same value in binary if you want to see every bit.

Permission bits are only part of the access picture. The calculator does not cover ownership (`chown`), the umask that sets defaults for new files, POSIX ACLs added with `setfacl` (the `+` in `ls -l`), or SELinux and AppArmor rules, any of which can allow or deny access regardless of the mode. Windows NTFS permissions work on a different model entirely and do not map to these digits.
