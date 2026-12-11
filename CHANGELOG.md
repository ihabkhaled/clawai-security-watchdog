# Changelog

All notable changes to this project are written here. The project follows [semantic versioning](https://semver.org/) once it has
releases. Until 1.0, anything may change between versions.

## 0.1.0 (unreleased)

First standalone version. The code moved here from the private repository where it was built.

### Upgrading from an earlier checkout

1. `git pull`, then `sudo bash deploy/host-collector/install.sh`: the collector now supplies the auth log.
2. `docker compose up -d --build`.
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

See the [roadmap](docs/ROADMAP.md): AI analysis and automatic actions are not started, the hash chain is not written, and some
detectors have no reader that can feed them.
