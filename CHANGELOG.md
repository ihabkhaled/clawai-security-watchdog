# Changelog

All notable changes to this project are written here. The project follows [semantic versioning](https://semver.org/) once it has
releases. Until 1.0, anything may change between versions.

## 0.1.0 (unreleased)

First standalone version. The code moved here from the private repository where it was built.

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

### Not working yet

See the [roadmap](docs/ROADMAP.md): AI analysis and automatic actions are not started, the hash chain is not written, and some
detectors have no reader that can feed them.
