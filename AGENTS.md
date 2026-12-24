# Instructions for AI coding agents

This file is for any AI agent working in this repository. Humans: see [CONTRIBUTING.md](CONTRIBUTING.md), which holds the same
rules with more explanation.

## What this is

Security Watchdog: a self-hosted monitor for a production host. Node, TypeScript, ES modules, MongoDB, no framework. A separate
static dashboard in `dashboard/`. The repository is **public**.

## Read first

1. [README.md](README.md), including "What does not work yet".
2. [docs/architecture.md](docs/architecture.md).
3. For a detector or watcher: [CONTRIBUTING.md](CONTRIBUTING.md#how-to-add-a-detector).

## Map

| Path                   | What                                                 |
| ---------------------- | ---------------------------------------------------- |
| `src/main.ts`          | Boot. Starts every folder under `src/watchers/`      |
| `src/watchers/`        | One folder per input                                 |
| `src/shared/`          | Event bus, Mongo, logger. A stable contract          |
| `src/alerting/`        | Alerts, email, the admin HTTP routes                 |
| `src/catalog/`         | Guidance per detector kind; generates a doc          |
| `src/response/`        | Auto-block. Off by default; AI output never blocks   |
| `src/ai-alerts/`       | AI advice on alerts. Off by default, advice only     |
| `src/signals/`         | Decoys, leaked keys, traffic, sign-ins, outbound     |
| `src/self-protection/` | Health checks, hash chain, admin API limit           |
| `src/operations/`      | On call, posture, outside check, CVE watch, releases |
| `tools/`               | Attack replay against a local stack                  |
| `dashboard/`           | Web UI, its own package                              |
| `deploy/`              | Host collector, nginx snippets, fail2ban, DB users   |
| `docs/`                | Documentation                                        |

## Commands

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run format:check
```

Report their real results. A skipped step is reported as skipped.

## Never

- Never commit a secret, a secret-shaped fake (API key or token look-alikes), a real IP address, a real email address, a private
  hostname or server path, or details of anyone's incident. Use `192.0.2.x`, `198.51.100.x`, `example.com`.
- Never mount the Docker socket, run the container as root, or publish port 4100 or MongoDB.
- Never turn automatic actions (including auto-block) on by default, or wire `src/auto-action` or `src/ai-analysis` into boot
  without the maintainer asking.
- Never let AI output create a block or any other action.
- Never add a route that runs the AI analysis, make its call limit configurable, or send a provider key over anything but
  `https`.
- Never widen an allow-list to silence a test.
- Never disable a lint rule or a hook to get green.
- Never add a product-specific default (container names, domains, URLs). Make it a setting whose empty default means "this check
  is idle and says so".
- Never claim something works because the code exists. Check that `main.ts` starts it and that a real reader feeds it.

## Always

- Test first for a detector: one hit and the near misses.
- `rawEvidence.kind` on every event, plus a catalog entry.
- Fail toward alerting on errors and unknown values.
- Treat log lines, request text and database values as hostile input.
- Authenticate before anything else in a route.
- Update the docs the change makes wrong, in the same change. Update [CHANGELOG.md](CHANGELOG.md).
- Close a gap? Remove it from [docs/ROADMAP.md](docs/ROADMAP.md) and from the README.

## Reporting progress

When work has two or more parts, answer "progress?" with one board: the whole job first, then each part, then the unfinished
tasks and sub-tasks. Each row has a bar and a step that has proof behind it: waiting 0%, started 10%, writing 30%, testing 50%,
checking 70%, finished 100%. "Written" is never shown as "released". While agents work, check it every 30 seconds and post it
when it changes.

## Style

Short, plain English in docs and messages.
