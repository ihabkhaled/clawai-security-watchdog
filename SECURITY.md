# Security policy

## Reporting a vulnerability

Report it privately through
[GitHub security advisories](https://github.com/ihabkhaled/clawai-security-watchdog/security/advisories/new).
Do not open a public issue or pull request that describes it.

Say what version or commit you used, how to reproduce it, and what an attacker gets. Do not include real credentials, real IP
addresses or other people's data. Never test against a system you do not own.

This is a small project with no paid support and no promised response time. Reports are handled as fast as the maintainer can.

## Supported versions

Only the latest commit on `main`.

## What the watchdog can reach

It reads sensitive things: server logs, auth logs, container metadata and database activity. Treat the host it runs on, its
database and its dashboard as high-value targets.

What it deliberately does not have:

- no Docker socket and no root in the containers;
- no write access to your application or databases (monitoring users are read-only);
- no automatic action unless you turn auto-block on. Even then the container only writes a list of addresses; a root helper on
  the host checks every entry again and can do nothing but ban and unban in its own fail2ban jail;
- no outbound calls except to your SMTP server, your webhook, the domains you list, any feed or session-check URL you
  configure, and the AI provider if you turn AI advice on.

## Hardening checklist

- **Never publish the admin API (port 4100) or MongoDB.** The shipped compose publishes only the dashboard, on `127.0.0.1`.
  Reach it through an SSH tunnel or a VPN. If you must put it on a public name, put TLS and a second layer of authentication
  (VPN, mutual TLS or an identity-aware proxy) in front.
- **Use a long random admin token** (`openssl rand -hex 32`). In `token` mode, anyone with it is an admin: there are no separate
  users. Use `jwt` mode if you need per-person identity.
- In `jwt` mode, set an issuer and audience, and set `WATCHDOG_SESSION_CHECK_URL` if you can revoke sessions.
- Do not reuse the admin token, JWT secret or MongoDB password anywhere else.
- Keep `.env` readable only by its owner (`chmod 600 .env`).
- The host collector runs as root. Read `deploy/host-collector/` before you install it, and keep its files root-owned.
- So does the optional block helper: read `deploy/auto-block/` too, and put your own addresses in fail2ban's `ignoreip`.
- AI advice sends alert text to a third party, after removing what looks like a secret. Redaction is pattern based.
- It copies the auth log into its folder with mode `0640`. Only root and one group (`adm` by default) can read the copy.
- Monitoring database users get metadata access only. Never give the watchdog an application or superuser login.
- Sync the retention archive off the host.
- Point an external uptime monitor at the [public check](INSTALL.md#watch-the-watchdog-from-outside). It answers only ok or
  not ok. That does tell an outsider whether silencing the watchdog worked; leave it unpublished if you would rather not.
- Keep `WATCHDOG_AUTO_ACTION_ENABLED` off.

## Known limits that matter for security

These are not vulnerabilities to report, they are documented gaps ([roadmap](docs/ROADMAP.md)):

- The hash chain shows that stored events were edited or removed, but not when whoever did it rewrote both the chain and its
  marks in the database. Fail2ban and automatic-action records are not chained.
- The admin API's request limit and the ban of token guessers live in memory. A restart clears them, and they are not a
  firewall rule.
- Request bodies are not visible, so attacks inside them are not detected.
- The auth log is plain text: a local user can write forged `sshd` lines that pre-teach the "known source" baseline.

## Data handling

Log lines contain visitor IP addresses and user agents, which may be personal data where you operate. Request text is redacted
for tokens and passwords before it is stored, but redaction is pattern based: assume stored events may contain sensitive text.
Retention is 90 days by default.
