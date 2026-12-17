---
name: Docker Run to Docker Compose Converter
title: 'Docker Run to Docker Compose Converter (YAML) | PrivacyKit'
description: "Convert docker run to Docker Compose in your browser: ports, volumes, env vars, networks, healthchecks and limits become compose.yaml, with skipped flags listed."
category: developer
keywords:
  - docker run to docker compose
  - docker run to compose
  - convert docker run to docker-compose
  - docker compose generator
  - docker-compose.yml from docker run
  - compose.yaml generator
  - docker compose converter
  - docker run command to yaml
icon: container
related:
  - json-to-yaml
  - chmod-calculator
  - subnet-calculator
  - url-parser
  - cron-builder
  - json-formatter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I convert a docker run command to Docker Compose?"
    a: >-
      To convert a docker run command to Docker Compose, map each option to
      its Compose key under one service: the image to `image`, `-p` to
      `ports`, `-v` to `volumes`, `-e` to `environment`, `--name` to
      `container_name` and anything after the image to `command`. Paste the
      command above and the tool does this for about 80 docker run options,
      then lists any option it could not carry over.
  - q: "Does a compose.yaml file need a version line?"
    a: >-
      A compose.yaml file no longer needs a `version:` line. The Compose
      Specification, which Docker Compose v2 implements, ignores the field,
      and current releases print a warning that it is obsolete. The converter
      therefore starts straight at `services:`. Only the retired Python
      `docker-compose` v1 tool used the version number to pick a file format.
  - q: "Why are my networks marked external: true?"
    a: >-
      Networks are marked `external: true` because a network used with
      `docker run --network` must already exist, made earlier with
      `docker network create`. External tells Compose to join that network
      instead of creating a new one prefixed with the project name. Delete
      the line if you want Compose to create and own the network, which also
      lets containers find each other by service name.
  - q: "Why did a dollar sign in my value turn into $$?"
    a: >-
      A dollar sign becomes `$$` because Compose substitutes `$VAR` and
      `${VAR}` from your shell and `.env` file, and `$$` is how a compose
      file writes a literal dollar. The converter follows the shell: text in
      single quotes, like `'harbour$42'`, was never expanded, so it becomes
      `harbour$$42`. An unquoted `$HOME` was meant to be expanded, so it stays
      `$HOME` for Compose to fill in.
  - q: "What happens to -d and --rm when converting?"
    a: >-
      The `-d` and `--rm` options are dropped with a note, because both
      describe how one container is started rather than what it is. Detaching
      is chosen when you start the stack, with `docker compose up -d`, and
      Compose has no auto-remove setting; `docker compose down` removes the
      containers instead. `-it` is kept as `stdin_open: true` and `tty: true`.
  - q: "How do I start the containers from the new compose.yaml?"
    a: >-
      To start the converted containers, save the file as `compose.yaml` and
      run `docker compose up -d` in the same directory. Remove the old
      containers first with `docker rm -f` and their names, since
      `container_name` refuses to start a second container with a name that
      is already taken. Named volumes keep their data, so a database reuses
      the volume it had under docker run.
---

Converting docker run to Docker Compose turns a command you keep in a shell history or a README into a `compose.yaml` file you can version, review and start with one command. Paste one command or several, and each becomes a service in the same file, with shared volumes and networks declared once at the bottom.

## How to use

1. Paste your `docker run` commands into the top box. Multi-line commands work with bash `\`, PowerShell backtick or cmd `^` line endings, and `sudo`, `docker container run` and `podman run` are accepted.
2. Separate several commands with blank lines, `;` or `&&`. Lines that are not `docker run`, such as `docker pull`, are skipped with a note.
3. Read the notes under the input. They list options with no Compose equivalent, options that were deliberately dropped, and anything to check, such as command substitution like `$(cat token.txt)`.
4. Copy the YAML or download it as `compose.yaml`, then run `docker compose up -d` beside it.

## How it works

Each command is tokenised with POSIX shell quoting rules, after which the converter looks every option up in a table of docker run flags and writes the matching key from the [Compose Specification](https://github.com/compose-spec/compose-spec/blob/main/spec.md). Quotes, escapes and bundled short options such as `-it` or `-p8080:80` are handled first, so a quoted value with spaces stays one value.

For example, this command:

```sh
docker run -d --name kiosk -p 8090:80 -e TZ=Australia/Hobart -e MOTD='Back at $9' \
  -v kiosk-data:/usr/share/nginx/html --restart always nginx:1.27-alpine
```

becomes:

```yaml
services:
  kiosk:
    image: "nginx:1.27-alpine"
    container_name: "kiosk"
    restart: "always"
    ports:
      - "8090:80"
    environment:
      TZ: "Australia/Hobart"
      MOTD: "Back at $$9"
    volumes:
      - "kiosk-data:/usr/share/nginx/html"
volumes:
  kiosk-data: {}
```

`kiosk-data` has no slash or dot, so it is a named volume and is declared under the top-level `volumes:`. The single-quoted `$9` was literal text to the shell, so it is written as `$$9` to stop Compose treating it as a variable. Every string is double-quoted, which avoids YAML surprises such as `22:22` being read as a number or `no` as false. `-d` is dropped with a note.

| docker run option | compose.yaml key |
|---|---|
| `-p`, `--publish` | `ports` |
| `-v`, `--volume`, `--mount` | `volumes` (short or long syntax) |
| `-e`, `--env`, `--env-file` | `environment`, `env_file` |
| `--network`, `--network-alias`, `--ip` | `networks` or `network_mode` |
| `--health-cmd`, `--health-interval` | `healthcheck.test`, `healthcheck.interval` |
| `-m`, `--cpus`, `--shm-size` | `mem_limit`, `cpus`, `shm_size` |
| `--gpus all` | `deploy.resources.reservations.devices` |
| `--log-driver`, `--log-opt` | `logging.driver`, `logging.options` |

## Use cases & limitations

Use it to turn the run command from a project's README into a file you can commit, to combine a database and an app container into one stack, or to read what a long command actually configures. If you need the same file as JSON, the [JSON to YAML converter](/tools/json-to-yaml/) converts it either way.

A docker run command describes one container, so some things cannot be inferred. The converter does not add `depends_on`, because start order is not in the commands. `$(pwd)` becomes `.`, which is only correct if `compose.yaml` sits where you ran the command. Compose reads `--env-file` files with slightly different quoting rules from docker run, so check values that contain quotes. A handful of options, such as `-P` (publish all) and `--label-file`, have no Compose equivalent and are listed rather than guessed at.
