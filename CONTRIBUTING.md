# Contributing

Thank you for helping. Small, tested pull requests are the easiest to merge.

For a security vulnerability, do not open a public issue. See [SECURITY.md](SECURITY.md).

## Setup

You need Node 22.24.0+, 24.24.0+ or 26.15.1+ (`.nvmrc` names the one the images and CI use). MongoDB is needed only to run the service, not for the unit tests.

```bash
git clone https://github.com/ihabkhaled/clawai-security-watchdog.git
cd clawai-security-watchdog
npm ci
npm run build
npm test
```

| Command                | Does                                  |
| ---------------------- | ------------------------------------- |
| `npm run build`        | Compiles `src/` to `dist/`            |
| `npm start`            | Runs `dist/main.js`                   |
| `npm test`             | Unit tests (Vitest)                   |
| `npm run test:cov`     | Tests with coverage thresholds        |
| `npm run typecheck`    | TypeScript, no output                 |
| `npm run lint`         | ESLint, zero warnings allowed         |
| `npm run format:check` | Prettier                              |

To run the service locally:

```bash
docker run -d --name watchdog-dev-mongo -p 127.0.0.1:27017:27017 mongo:7
WATCHDOG_MONGO_URI=mongodb://127.0.0.1:27017 \
WATCHDOG_ADMIN_TOKEN=$(openssl rand -hex 32) \
npm start
```

The dashboard is a separate project in `dashboard/` with its own `package.json`.

Some tests talk to real databases and are skipped unless you set `WATCHDOG_IT_POSTGRES_URL`, `WATCHDOG_IT_REDIS_URL` or
`WATCHDOG_IT_MONGO_URL` (the read-only monitoring user) plus the matching `*_ADMIN_URL` (a superuser, used to create test
conditions). Point them only at throwaway databases.

The host collector has its own tests:

```bash
python3 -I -m unittest discover -s deploy/host-collector -p 'test_*.py'
```

## Node version

`.nvmrc` is the only place the Node version is edited. To change it, follow [skills/update-node.md](skills/update-node.md).
No Dockerfile, compose file or workflow names a version; `node tools/node-runtime.mjs --check` (run in CI) refuses one that does.

## Code rules

- Strict TypeScript, ES modules. No `any`, no `!`, explicit return types, named exports only.
- No framework. A watcher is a plain module.
- Log through `src/shared/logger.ts`, never `console`.
- Read environment variables in a `config.ts` file, not scattered through logic.
- Wrap each third-party library in one file.
- Every regular expression applied to input an attacker controls must be linear. Cap input length first.
- Request text, log lines and database values are hostile. Redact and length-cap before storing or showing them.
- Per-source maps in memory must be bounded (`src/watchers/bounded-map.ts`).
- A detector fails toward alerting: an error or an unknown value is never "safe".
- A watcher that cannot read its input says so (`reportWatcherIdle`). It never reports "all fine".
- No secret-shaped strings in tests or docs. Use documentation addresses (`192.0.2.x`, `198.51.100.x`).

## How to add a detector

1. Write the failing test first: one case that must fire, and the near misses that must not.
2. Add the detector next to the watcher that has the input, for example `src/watchers/log/detectors/`. Keep it pure: input in,
   findings out.
3. Call it from the watcher, and emit with `emitWatchdogEvent`. `rawEvidence.kind` is required and is the detector's name.
4. For a web-request finding, build the evidence through `src/outcome/http-evidence.ts` so it carries an outcome and is redacted.
5. Add a catalog entry in `src/catalog/` (title, meaning, false positives, what to check, when to act). A test fails without it.
6. Regenerate the [detector catalog](src/catalog/detector-catalog.md):
   `UPDATE_CATALOG_DOC=1 npx vitest run src/catalog` (on PowerShell: `$env:UPDATE_CATALOG_DOC='1'; npx vitest run src/catalog`).
7. Set the verdict in `src/explorer/verdict.constants.ts`. If it needs a non-default severity class, change
   `src/explorer/classify-severity.ts` and `severity-expression.ts` together; a test keeps them equal.
8. New setting? Add it to the watcher's `config.ts`, `.env.example` and [configuration](docs/configuration.md).

## How to add a watcher

1. Create `src/watchers/<name>/index.ts` that exports `start()`. Do not edit `src/main.ts`: it lists the folder and starts every
   one.
2. On every pass call `reportWatcherActive('<name>')` or `reportWatcherIdle('<name>', reason, message)` from
   `src/self-protection/watcher-reporter.ts`, even when nothing was found. A new idle reason goes in `WatcherIdleReason`.
3. Add the watcher to `src/self-protection/watcher-domains.constants.ts` and to the default of
   `WATCHDOG_SELF_PROTECTION_EXPECTED_WATCHERS`.
4. A new domain also goes in `WatchdogDomain` (`src/shared/event-bus.ts`) and the dashboard.
5. Read and write Mongo only through `src/shared/mongo-client.ts`.
6. Needs something from the host? Prefer a new file from the host collector over a new privilege for the container. Never mount
   the Docker socket.
7. Document it in [architecture](docs/architecture.md), [INSTALL](INSTALL.md) and [configuration](docs/configuration.md).

## How to add an API route

1. Add the matcher in `src/alerting/http/match-route.utility.ts` and the handler, or add it to the router of the module that owns
   it (`src/triage`, `src/dashboard`, `src/ip-intel`).
2. **Authenticate before anything else**, including before validating parameters. Use the same admin check as the existing
   handlers.
3. Validate every parameter against an allow-list or a bound. Never put user text into a regular expression or a Mongo operator.
4. Keep it under `/api/admin/watchdog/`. The dashboard's nginx proxies only that prefix.
5. Test: no token, wrong token, bad input, and the happy path.
6. Add it to the [API reference](docs/api-reference.md).

## Allow-list entries

An allow-list hides things, so keep each entry as narrow as possible: an exact name, one path, read-only, one port. Never build
one from data a visitor can write. Test both sides: the allowed case is quiet, the near miss still alerts. Say why in a comment.

## Pull requests

- Run `npm run lint && npm run typecheck && npm test && npm run format:check` first.
- One change per pull request. Say what you tested.
- Update the docs your change makes wrong, and add a line to [CHANGELOG.md](CHANGELOG.md).
- By contributing you agree your work is licensed under [Apache-2.0](LICENSE).

Looking for something to do? See the [roadmap](docs/ROADMAP.md).
