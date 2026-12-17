---
name: Htpasswd Generator
title: "Htpasswd Generator: bcrypt for Apache & Nginx | PrivacyKit"
description: Htpasswd generator that turns usernames and passwords into .htpasswd lines with bcrypt, APR1-MD5 or {SHA}, for Apache and Nginx basic auth. Hashed in your browser.
category: passwords
keywords:
  - htpasswd generator
  - htpasswd bcrypt
  - htaccess password generator
  - nginx htpasswd
  - apache basic auth password
  - apr1 md5 generator
  - create htpasswd file
  - htpasswd online
  - basic authentication password hash
icon: lock-access
related:
  - bcrypt-generator
  - password-generator
  - hash-identifier
  - argon2-hash-generator
  - hash-generator
  - passphrase-generator
privacy: local
affiliateGroup: passwords
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: "How do I create an .htpasswd file?"
    a: >-
      An .htpasswd file is a plain text file with one `username:hash` line
      per user. Generate the lines here, download them as `.htpasswd`, and
      upload the file to your server outside the web root. On the server
      itself, `htpasswd -B -c /etc/apache2/.htpasswd alice` creates the file
      with a bcrypt line for alice; leave out `-c` when adding more users, or
      it overwrites the file.
  - q: "Which htpasswd hash format should I use?"
    a: >-
      The htpasswd format to use is bcrypt, unless your server cannot read
      it. Apache has supported bcrypt (`$2y$`) since version 2.4, and it is
      the only option here that is deliberately slow. APR1-MD5 (`$apr1$`) is
      for older servers, and `{SHA}` is a single unsalted SHA-1 that should
      only be used when nothing else works.
  - q: "Does Nginx support bcrypt in .htpasswd files?"
    a: >-
      Nginx supports bcrypt lines when the operating system's `crypt()`
      function does, because Nginx passes them to it. Current Linux
      distributions built on libxcrypt, and Alpine with musl, accept `$2y$`.
      Older systems do not, and the login then fails every time; for those,
      choose APR1-MD5, which Nginx implements itself.
  - q: "Where should I put the .htpasswd file?"
    a: >-
      The .htpasswd file belongs outside the document root, for example
      `/etc/apache2/.htpasswd` or `/etc/nginx/.htpasswd`, so it can never be
      downloaded. Make it readable by the web server and nobody else, for
      example `chown root:www-data` and `chmod 640`. Apache's default
      configuration also refuses to serve files starting with `.ht`, but
      relying on that alone is fragile.
  - q: "Is HTTP basic authentication secure?"
    a: >-
      HTTP basic authentication is secure only over HTTPS, because the
      browser sends the username and password Base64-encoded, not encrypted,
      with every request, as [RFC 7617](https://www.rfc-editor.org/rfc/rfc7617)
      describes. Over HTTPS it is a reasonable lock for staging sites, admin
      pages and internal tools, though it has no logout, no lockout after
      failed attempts and no second factor.
  - q: "Why does my htpasswd login keep failing?"
    a: >-
      A failing htpasswd login usually comes down to the path or the format.
      Check that `AuthUserFile` or `auth_basic_user_file` points at the real
      file and that the web server can read it; the error log says so when
      it cannot. Then check the format: bcrypt on an old Nginx host fails
      silently, and a line copied with spaces around the colon will never
      match.
---

This htpasswd generator writes the `username:hash` lines that Apache and Nginx read for HTTP basic authentication, so you can password-protect a staging site or an admin folder without shell access to run `htpasswd` yourself. Add as many users as you need and the file is ready to copy or download.

## How to use

1. Type a username and a password, or press **Random** for a 20-character password. The first row starts with one filled in.
2. Press **Add user** for each extra person; every user gets their own line.
3. Keep **Hash format** on bcrypt unless your server is too old for it, and leave the cost at 10 to 12.
4. Copy the result, or press **Download**. Browsers save the file as `htpasswd` because they drop a leading dot, so rename it to `.htpasswd` when you upload it, and use `ls -a` to see it on the server.

## How it works

An .htpasswd line is the username, a colon, and a password hash whose prefix tells the server which algorithm to run when someone logs in. Take the password `koala-Fjord-312` with the salt `7Kq2Zr9b`:

| Format | Line for user `editor` |
|---|---|
| bcrypt | `editor:$2y$10$` plus 53 characters of salt and hash |
| APR1-MD5 | `editor:$apr1$7Kq2Zr9b$iEw1//bAG0s9p31kN1nPD.` |
| {SHA} | `editor:{SHA}sOhTUSIkNvfsjpjFJ7T7R1UPVxI=` |

APR1 is Apache's copy of the 1994 md5crypt. It hashes the password, the string `$apr1$` and the salt together, then runs 1,000 more rounds of MD5 that mix the password and salt back in, and writes the final 16 bytes in crypt's Base64 alphabet. The `{SHA}` line is just Base64 of one SHA-1 of the password, with no salt at all, so two users with the same password get the same line. bcrypt runs 2^10 = 1,024 rounds of the Blowfish key setup at cost 10, and each step up in cost doubles the work; the [bcrypt generator](/tools/bcrypt-generator/) explains its format in detail.

Salts come from the browser's secure random source, and hashing runs in a Web Worker. The APR1 code was checked against `openssl passwd -apr1` and the lines against Apache's own `htpasswd -v`.

## Apache and Nginx configuration

For Apache, in the site's configuration or an `.htaccess` file:

```apache
AuthType Basic
AuthName "Staging site"
AuthUserFile /etc/apache2/.htpasswd
Require valid-user
```

For Nginx, inside the `server` or `location` block to protect:

```nginx
location /admin/ {
    auth_basic           "Staging site";
    auth_basic_user_file /etc/nginx/.htpasswd;
}
```

Reload the server afterwards (`apachectl graceful` or `nginx -s reload`).

## Use cases & limitations

Basic authentication suits staging environments, internal dashboards, a folder of client files, or keeping search engines out of a site that is not ready. It is not an account system: users cannot reset their own password, there is no lockout after failed attempts, and the browser keeps sending the credentials until it is closed. A strong random password matters more than the hash format for most of these jobs, so pair this with the [password generator](/tools/password-generator/).

One cost trade-off is easy to miss: the server re-checks the bcrypt hash on every request, so a very high cost slows every page behind the login.

## Privacy note

Usernames and passwords never leave this tab. The hashing libraries are served from this site, the work runs in a background worker on your device, and nothing is stored after you close the page.
