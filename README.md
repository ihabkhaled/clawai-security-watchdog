# Security Watchdog

Self-hosted security monitoring for one production server running your SaaS. It reads your nginx and auth logs, watches your
containers, ports, databases and certificates, and tells you what happened in plain words: **what was tried, what your server
answered, and what to check.**

![Status: early](https://img.shields.io/badge/status-early-orange) ![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)

## Why

Most intrusions on a small production server are found after the fact. The signals were in the logs; nobody was reading them.
This reads them all the time, and answers the first question you have about an attack: did it work?

## What it does

| Watches                    | Finds, for example                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| nginx access and error log | SQL injection, path traversal, secret-file probes, scans, a sign-in right after guessing, error spikes |
| OS auth log                | ssh brute force, root or unknown-user logins, sudoers edits, new accounts, cron edits                  |
| Containers                 | unknown or privileged containers, Docker socket mounts, crash loops                                    |
| Network and host           | unexpected open ports and outbound connections, disk, memory, load, failed services                    |
| fail2ban                   | records every ban                                                                                      |
| Postgres, Redis, MongoDB   | new superusers and accounts, weak authentication settings, risky commands, long queries                |
| TLS certificates           | expiry                                                                                                 |
| nginx itself               | internal routes answering from outside, traffic spikes, config drift                                   |
| Traffic                    | rate-limit pressure, bots posing as search crawlers, outbound connections right after an attack        |
| Your keys                  | a secret or API key showing up in a log or on a public page                                            |
| Decoy addresses (optional) | anyone who asks for a bait sign-in page or bait file you named                                         |
| Sign-ins (optional)        | one account guessed from many addresses, a session that moved to another browser and country           |
| Your site from outside     | open database ports, missing security headers, weak TLS, `.env` or `.git` being served                 |
| Known weaknesses           | someone probing for a CVE in a version you run                                                         |
| Releases (optional)        | each deployment, and whether alerts rose after it                                                      |

- Every web attack says what the server answered. A refused one is low. One that was **served** is an incident and messages you
  at once.
- One scan run is one alert, not two hundred. Background noise is grouped, never silently dropped.
- Email and webhook, with a daily digest for low alerts.
- It guards itself: every stored event goes into a hash chain that shows later edits, the admin API limits requests and refuses
  token guessers for an hour, and an outside uptime monitor can ask one public question,
  [is the watchdog ok?](INSTALL.md#watch-the-watchdog-from-outside)
- A dashboard with search, triage, export (also CEF and OCSF for a SIEM) and guidance for every kind of alert.
- An **On call** page that shows only what needs a person now, and a monthly **posture score** that names every point lost.
- Least privilege: no Docker socket, no root containers, read-only database users, nothing published to the internet.

## Optional, and off until you turn them on

- **Block confirmed attackers** for 24 hours, through fail2ban, with one-click undo. It never signs anyone out, never blocks
  search crawlers or your admins' addresses, and blocks nothing when unsure.
  [How it works and how to install it](docs/runbooks/auto-block.md).
- **AI advice on alerts**, with your own Gemini or OpenAI key, at most 30 model calls an hour. Secrets are removed before
  anything is sent. It only writes text: it can never block, change or close anything. The explanation is also printed in the alert
  email. [Set it up](INSTALL.md#ai-advice-on-alerts).

Until then it blocks nobody and sends nothing to any model.

## What does not work yet

Read this before you rely on it.

- **All detection is rules.** AI only comments on an alert, when you turn it on. The deeper analysis in `src/ai-analysis`
  is never started.
- **Blocking an address is the only automatic action.** The other actions in `src/auto-action` are not started.
- **Sign-in and session checks need your application** to serve a [small feed](docs/sign-in-feed.md).
- **Auto-block is new here.** Its code is tested, but the installer in this repository has had no run on a real server yet.
  Run it with `--check` and watch the first blocks.
- **The tamper-evident log has a limit.** An edited, removed or truncated event is noticed. Someone who can write to the
  watchdog's database and rewrites both the chain and its marks is not. Actions (such as fail2ban bans) are not chained.
- **Some detectors cannot fire** with the readers that ship: failed Postgres and MongoDB logins, "database exposed to the
  internet", and several MCP checks.
- **Dependency vulnerability scanning does nothing** in the shipped container (no scanner is installed in it). The known
  weakness watch only covers the CVEs it can recognise a probe for.
- **The admin API limit and ban are kept in memory** and a restart clears them. Keep the API private anyway.
- **Request bodies are not seen.** An attack inside a POST body is invisible.
- **Run it on Linux.** Log folders mounted from the Docker host work, also after rotation. A Windows folder mounted through
  Docker Desktop has not been tested.
- **The auth log is mounted as one file**, so the watchdog has to be recreated after it is rotated
  ([install step 5](INSTALL.md#5-auth-log-and-your-sign-in-routes)).
- **The CI workflow in `.github/workflows` has never run.**
- The dashboard is in English only.
- One server per installation. nginx logs only. No releases or published images yet.

The full list, with what each needs: [roadmap](docs/ROADMAP.md).

## Quick start

You need a Linux server with Docker and nginx.

```bash
git clone https://github.com/ihabkhaled/clawai-security-watchdog.git
cd clawai-security-watchdog
cp .env.example .env
# set WATCHDOG_MONGO_PASSWORD   (openssl rand -hex 24)
# set WATCHDOG_ADMIN_TOKEN      (openssl rand -hex 32)
docker compose up -d --build
```

The dashboard listens on `127.0.0.1:8080` only. From your own machine:

```bash
ssh -L 8080:127.0.0.1:8080 you@your-server
```

Open <http://127.0.0.1:8080> and paste the admin token.

That starts the service; it sees little until you give it inputs. Follow [INSTALL.md](INSTALL.md) for the nginx log format, the
host collector, fail2ban, database users, email and the self-test.

## How it fits together

```
your nginx logs ───────────────────┐
host collector (host, auth log) ───┼─> watchdog (:4100, private) ──> email / webhook
database monitor users ────────────┘          │         │
                                           MongoDB   dashboard (127.0.0.1:8080)
```

## Documentation

| Read                                                   | When                                   |
| ------------------------------------------------------ | -------------------------------------- |
| [INSTALL.md](INSTALL.md)                               | Setting it up                          |
| [Configuration](docs/configuration.md)                 | Every setting                          |
| [Tuning guide](docs/tuning-guide.md)                   | Too many or too few alerts             |
| [Alert triage](docs/runbooks/alert-triage.md)          | You got an alert                       |
| [Automatic blocking](docs/runbooks/auto-block.md)      | Blocking attackers, or undoing a block |
| [Sign-in feed](docs/sign-in-feed.md)                   | Watching accounts and sessions         |
| [An attack was served](docs/runbooks/served-attack.md) | It worked                              |
| [Detector catalog](src/catalog/detector-catalog.md)    | What an alert kind means               |
| [All documentation](docs/README.md)                    | Everything else                        |
| [CONTRIBUTING.md](CONTRIBUTING.md)                     | Changing the code                      |

## Security

Report vulnerabilities privately, see [SECURITY.md](SECURITY.md).

## License

[Apache License 2.0](LICENSE).
