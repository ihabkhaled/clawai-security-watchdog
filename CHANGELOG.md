# Changelog

All notable changes to this project are written here. The project follows [semantic versioning](https://semver.org/) once it has
releases. Until 1.0, anything may change between versions.

## 0.1.0 (unreleased)

First standalone version. The code moved here from the private repository where it was built.

### Fixes

- Syslog lines carry no year: a December line read in January is no longer dated a year ahead.

### Own work and hand blocks

- A signed, short-lived pass names your own deploys, backups and server work on the alerts they raise, and the automatic
  blocker leaves that work alone. Nothing is hidden. No key is trusted until you add one.
  [Runbook](docs/runbooks/own-work-pass.md).
- `tools/own-pass/`: make a key, sign and send a pass, a server-side signer for deploy and backup scripts, and a command
  to block or unblock one address.
- New route `POST response/blocks`: block one address for 24 hours, under every never-block rule.
- Security fix: an IPv4-mapped source (`::ffff:a.b.c.d`) is now covered by the never-block and admin rules.

### Accounts, log evidence, metric alerts and alert detail

- Optional account blocking: your application is asked to block the accounts behind a blocked address, and Unblock frees them.
- Optional log evidence: the log rows around a high alert are saved. Off by default.
- Optional: firing Prometheus alerts become watchdog alerts.
- The alert detail answer carries the caught database query and what else was seen from the same source.
- Our own `pg_dump` over the database's local socket no longer raises an injection alert.

### Dependencies

- Updated in one batch: eslint 10.17, `@eslint/js` 10, typescript-eslint 8.77, eslint-plugin-unicorn 81, eslint-plugin-import-x,
  prettier, mongodb 7.10.1, nodemailer 10.6.10 and `@types/node` 26. In the dashboard: TypeScript 7.1, Vite, jsdom,
  `@types/react`, and the web server image moves to nginx 1.31.
- The new lint rules found four values that were assigned and never read and one condition that optional chaining says
  shorter. All five are fixed; behaviour is unchanged.
- Not taken: TypeScript 7 for the service (typescript-eslint does not support it yet) and MongoDB 9 (a database upgrade
  has to go through MongoDB 8 first).
- The MongoDB driver is now version 8. No setting, stored data or behaviour changes.

### One place for the Node version

- `.nvmrc` (26.15.1, which carries the December 2026 Node security fixes) is now the only place the version is written. Before,
  the service image and CI used whatever `26` meant that day and the dashboard was built on 22.
- `docker compose up -d --build` needs no change: `node-runtime.yml` passes the version to both images. A plain `docker build`
  needs `--build-arg NODE_VERSION="$(cat .nvmrc)"` and fails without it.
- Running outside Docker needs Node 22.24.0+, 24.24.0+ or 26.15.1+.

### Every change is documented, by every agent

- The Akinator pass now runs on every change with no command. It is in `skills/akinator`, and every agent file points at it.
- A commit that changes code without a document is refused by CI (`tools/docs-with-code.mjs`).
- New [decision log](docs/decisions/README.md) and [lessons](memory/README.md).

### A container that never ran is not "missing"

- `container-missing` is now raised only for a known container that was **seen running** and then left the host snapshot. One
  that was never seen at all, or only ever seen `created` (never started), no longer raises it when it goes. This lets you list
  optional services (a feature you switch on later) in `WATCHDOG_EXTRA_KNOWN_CONTAINERS` without alarms on hosts that do not
  run them.

### Spreadsheet exports guard hidden formula starts

- A CSV cell that starts with `=`, `+`, `-` or `@` already got a leading quote. It now also does so when the sign is in its
  full-width, small or raised form, or sits behind characters nobody sees (zero-width, direction marks, control characters).

### AI advice runs by itself, and two false alarms

- **AI advice has one fixed limit instead of a spend cap:** at most 3 model calls a minute and 30 an hour. The daily cap and
  the prices are gone, so set a budget on your provider account.
- **No button or route runs an analysis any more** (`POST ai/analyses/:alertId` was removed). Only the watchdog does.
- A new model is checked against the provider's model list when saved. Your key is only sent over `https`, so a gateway set in
  `WATCHDOG_AI_*_BASE_URL` must use it.
- Reading a sudoers file (`cat`, `ls`, `grep` and the like at their system path) is no longer reported as editing it, unless
  the sudo line sets `ENV=` or `CHROOT=`.
- A container left running under compose's temporary name stays a confirmed threat (anyone with Docker can fake the name
  and the image); the alert now says to check that the deploy finished.

### Self-protection, an outside check and AI advice in email

- **Alert emails carry the AI explanation** (when AI advice is on), marked as advice, with secrets, addresses and links
  neutralised. The email waits at most 10 seconds for it.
- **The hash chain is written now.** Every stored event is chained and the chain is re-verified every minute. Edited, removed or
  truncated entries raise `log-chain-broken`. [Runbook](docs/runbooks/broken-hash-chain.md).
- **The admin API has a request limit**, and five wrong tokens in 10 minutes refuse that address for an hour
  (`watchdog-admin-forged-token`). The right token is never refused. The `WATCHDOG_SELF_THROTTLE_ADMIN_*` and
  `WATCHDOG_SELF_FAIL2BAN_*` settings now do what they say.
- **Public ok / not-ok check** for an outside uptime monitor: `/watchdog-check` on the dashboard.
  [Publish it](INSTALL.md#watch-the-watchdog-from-outside).
- **Sensitive name flagging works** and has a switch on the Watcher status page. The Postgres watcher reads the table and column
  names from the statement text.
- Fixed: the timer and a manual request could analyse the same alert twice.

To upgrade: `git pull && docker compose up -d --build`.

### Blocking, AI advice, new signals and operations

Everything that acts or leaves your server is off until you set it up. [INSTALL, optional extras](INSTALL.md#optional-extras).

- **Block confirmed attackers** for 24 hours through fail2ban, with undo. A new host helper (`deploy/auto-block/`) applies the
  blocks, so the container gets no new privileges. At most 20 an hour and 100 at once; search crawlers, your admins and your
  own server are never blocked. [Runbook](docs/runbooks/auto-block.md).
- **AI advice on alerts** with your own Gemini or OpenAI key, a daily spend cap and secrets removed first. Advice only.
- **New signals:** decoy addresses, secrets appearing in logs or public pages, rate-limit pressure, fake search crawlers,
  outbound connections right after an attack, and (through a [sign-in feed](docs/sign-in-feed.md)) guessed accounts and moved
  sessions.
- **Operations:** an On call page, a monthly posture score, a check of your site from outside, a watch for probed CVEs in
  versions you run, deployment markers, and CEF and OCSF export.
- Dashboard pages: On call, Signals, Blocks, Posture, AI analysis.
- `tools/attack-replay.mjs` replays attack shapes against a local copy of your site.
- Fixed: a test of fail2ban log rotation that could fail on Linux.

### Upgrading from an earlier checkout

1. `git pull`, then `sudo bash deploy/host-collector/install.sh`: the collector now supplies the auth log.
2. `docker compose up -d --build`. Compose now also mounts `/var/lib/security-watchdog/blocks` (empty unless you install
   auto-block).
3. In `.env`, delete `HOST_AUTH_LOG` and any `WATCHDOG_OS_AUTH_LOG_PATHS` line. If your log is not `/var/log/auth.log`, see
   [INSTALL step 5](INSTALL.md#5-auth-log-and-your-sign-in-routes).
4. Delete the logrotate `postrotate` line that recreated the watchdog, if you added it.

### Log rotation, Redis restarts and more signatures

- The auth log survives logrotate: the host collector (1.1.0) copies its new lines into the collector folder, and the container no
  longer mounts the file. A copy that stops being refreshed shows as `host-collector-stale`.
- New `deploy/db-provision/redis-monitor-entrypoint.sh` declares the Redis monitoring user on every start, so a Redis restart no
  longer leaves the Redis watcher blind. The provisioning script says when a user will be lost at the next restart.
- More attack shapes are recognised: command injection, SSRF to internal hosts in other spellings, Text4Shell, template
  injection, PHP wrappers and code, NoSQL operators, header injection and prototype pollution. See the
  [signature reference](docs/signature-reference.md).
- JSON `\u00HH` escapes and full-width or look-alike dots and slashes are decoded before matching.

### Reliability and noise

- A message that fails to send is retried with growing gaps; a self-test that keeps failing raises its own alert.
- At most 20 immediate messages an hour; the rest arrive in one summary. A campaign lasts at most 24 hours.
- Log files are followed like `tail -F`: rotation, truncation and a file that appears later all work.
- Many failed sign-ins from one address are reported (`login-failure-flood`). Set `WATCHDOG_LOGIN_PATHS`.
- Fewer false alarms from ordinary pages and searches: the scanner patterns, nginx snippet and fail2ban filter match whole path
  segments.
- Container names are matched exactly, after your own project prefixes (`WATCHDOG_CONTAINER_PROJECT_PREFIXES`).
- Every fail2ban web jail sets `backend = auto`, so it reads its log file on distributions that default to the journal.

### Added

- Watchers: nginx and OS auth logs, nginx health, network, containers, host health, fail2ban, Postgres, Redis, MongoDB, TLS
  certificates, dependency advisories and an optional MCP activity feed.
- Attack detection with the server's answer on every web finding (refused, not found, served, ...). A served traversal is an
  incident.
- Alerts with deduplication and campaign grouping, email and webhook delivery, daily digest, reminders and a weekly report.
- Triage: notes, snooze, resolve, bulk acknowledge, suppression rules that can never hide a served request.
- Search, filters, export (CSV, JSON, Markdown report) and an address profile from an offline database file.
- A web dashboard in its own container.
- Docker Compose setup, a host collector, nginx and fail2ban files, and a script for read-only database users.
- Admin authentication by a static token (default) or an HS256 JWT.

### Security

- `jwt` mode refuses a token without `exp`, and a secret shorter than 32 characters (503).
- The `/health/heartbeat` rate limit counts the connecting address, not `X-Forwarded-For`, and remembers at most 10,000.
- A request target that is not a URL is answered `400` instead of never being answered.
- The database script no longer puts passwords on command lines.

### Not working yet

See the [roadmap](docs/ROADMAP.md): the deeper AI analysis and the other automatic actions are not started, and some detectors
have no reader that can feed them.
