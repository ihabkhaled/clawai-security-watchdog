# Roadmap: known gaps

What does not work yet, in rough order of value. None of this has a date. Pick one and open an issue first if it is large.

## Built but not running

| Gap                         | State today                                                                                                                                                                            | What it needs                                                                                                 |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Deep AI analysis            | `src/ai-analysis` exists; `src/main.ts` never starts it. (Short AI advice on alerts is separate: `src/ai-alerts`)                                                                      | A model provider interface (the admin settings store `connector`, the reader expects `provider`), then wiring |
| Safe reproduction (sandbox) | `src/sandbox` exists, not started                                                                                                                                                      | Depends on AI analysis                                                                                        |
| Other automatic actions     | `src/auto-action` exists, not started. Only address blocking (`src/response`) runs                                                                                                     | A review of every action, an approval step, then wiring                                                       |
| Tamper-evident hash chain   | Hashing and verification exist; nothing appends to the chain, and an empty chain verifies                                                                                              | Call the chaining helpers (`src/self-protection/chain-logging.ts`) where events and actions are written       |
| Admin API rate limit        | `src/self-protection/self-throttle.ts` and `self-fail2ban.ts` are not applied to admin routes. The `WATCHDOG_SELF_THROTTLE_ADMIN_*` and `WATCHDOG_SELF_FAIL2BAN_*` settings do nothing | Wire them into the HTTP server                                                                                |
| Admin settings switches     | Stored in MongoDB, but the watchers read environment variables instead                                                                                                                 | Read the stored value                                                                                         |

## Detectors that cannot fire with the shipped readers

Details: [outcome coverage](outcome-coverage.md).

| Detector                                                 | Why                                                                                      | What it needs                                       |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Postgres `repeated-auth-failure`                         | Failed logins are only in the server log                                                 | A Postgres log reader                               |
| MongoDB `auth-failure-burst`                             | `$currentOp` does not show failed logins                                                 | A MongoDB log reader                                |
| Postgres `sensitive-table-access`                        | The reader sends no table or column names                                                | Parse them from the statement                       |
| Redis and MongoDB `internet-exposed`                     | The watcher cannot probe from outside                                                    | Derive it from the host collector's listening ports |
| MCP `suspicious-tool-argument`                           | The feed carries no arguments                                                            | Decide whether to send a redacted sample            |
| MCP `connection-probing`, `unexpected-connection-source` | The feed carries no connection attempts                                                  | Add them to the feed                                |
| Dependency vulnerabilities                               | The image has no `osv-scanner` or `npm`, and the scan looks at the watchdog's own folder | Scan a mounted lockfile or accept a report file     |
| nginx config drift                                       | Needs two different copies of the config                                                 | Read the running config from nginx itself           |

## Missing coverage

- Request bodies and headers other than `Referer` and `User-Agent`. Options: your application reports rejected input, or a web
  application firewall that logs its verdict.
- Log formats other than nginx (Caddy, Traefik, Apache, load balancer logs).
- File integrity monitoring, kernel and rootkit checks, backup success checks.
- Decoy credentials. (Decoy addresses exist.)
- A sign-in feed adapter for common frameworks, so nobody has to write the endpoint.
- Crawler ranges for Mistral and Ahrefs in `deploy/auto-block/update-crawler-ranges.py`.
- Monitoring more than one host from one dashboard.

## Operations

- A real offsite archiver (S3-compatible). The shipped one writes to a local folder.
- Per-user accounts for the dashboard. `token` mode is one shared secret.
- A route to expose only the heartbeat to an external uptime monitor.
- Published container images and versioned releases.

When you close a gap, delete its row here and update the [README](../README.md).
