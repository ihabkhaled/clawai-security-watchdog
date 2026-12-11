# Outcome coverage and detectors that cannot fire

The `outcome` field (`rawEvidence.outcome`, values in `src/outcome/attack-outcome.constants.ts`) says what the target answered.
This page says where it is set, and which detectors cannot fire with the readers that ship today.

## Web requests

Every finding from an nginx access log carries an outcome, from the status line. The first matching rule wins.

| Outcome           | Rule                                                                                                   | Content returned |
| ----------------- | ------------------------------------------------------------------------------------------------------ | ---------------- |
| `unknown`         | status is not a whole number from 200 to 599                                                           | not known        |
| `unknown`         | 499 (the client hung up, the application may have acted), unless the line shows it was never forwarded | not known        |
| `served`          | 2xx                                                                                                    | yes              |
| `redirected`      | 3xx                                                                                                    | no               |
| `server-error`    | 5xx                                                                                                    | needs a look     |
| `rate-limited`    | 429                                                                                                    | no               |
| `refused-at-edge` | 444; 403 with `verdict=fake`; 404 on a scanner-probe path                                              | no               |
| `not-found`       | any other 404                                                                                          | no               |
| `refused`         | any other 4xx                                                                                          | no               |

`unknown` is never treated as safe: it is never graded low, grouped as noise or suppressed.

## Everything else

An outcome is set only when the data proves it. A finding with no outcome means "the data does not say", not "it was safe".
No reader below proves that content was returned, so none of them ever says `served`.

"Can fire" means: with the readers that ship in this repository, not with a test fake.

### MCP (`src/watchers/mcp`)

| Kind                           | Outcome                                                      | Can fire                                          |
| ------------------------------ | ------------------------------------------------------------ | ------------------------------------------------- |
| `denied-call-burst`            | `refused` when every counted call was refused before running | Yes, with an activity feed                        |
| `tool-call-spike`              | none                                                         | Yes, with an activity feed                        |
| `mcp-server-registered`        | none                                                         | Yes, with an activity feed                        |
| `suspicious-mcp-server`        | none                                                         | Yes, with an activity feed                        |
| `suspicious-tool-argument`     | none                                                         | **No**: the feed format carries no tool arguments |
| `connection-probing`           | none                                                         | **No**: the feed carries no connection attempts   |
| `unexpected-connection-source` | none                                                         | **No**: the feed carries no connection attempts   |

The MCP watcher needs a feed that your application serves. Without one it is idle.

### Postgres (`src/watchers/db-postgres`)

| Kind                                                                  | Outcome   | Can fire                                                                                                    |
| --------------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------- |
| `repeated-auth-failure`                                               | `refused` | **No**: the live reader returns no failed logins. They exist only in the server log, which no watcher reads |
| `sensitive-table-access`                                              | none      | Yes, once switched on (Watcher status page). Names are read from the statement text                         |
| `injection-shaped-query`                                              | none      | Yes                                                                                                         |
| `connection-spike`, `long-running-query`                              | none      | Yes                                                                                                         |
| `hba-trust`, `hba-weak-method`, `weak-password-hashing`               | none      | Yes (`hba-*` only if the role may read `pg_hba_file_rules`)                                                 |
| `new-role`, `new-superuser`, `role-privilege-gained`, `new-extension` | none      | Yes                                                                                                         |

### Redis (`src/watchers/db-redis-mongo`)

| Kind                                                      | Outcome   | Can fire                                                                 |
| --------------------------------------------------------- | --------- | ------------------------------------------------------------------------ |
| `unauthenticated-access-burst`                            | `refused` | Yes, from `ACL LOG`                                                      |
| `risky-command-from-unexpected-client`                    | none      | Yes                                                                      |
| `no-authentication`, `new-acl-user`, `acl-user-escalated` | none      | Yes                                                                      |
| `memory-spike`, `key-count-spike`                         | none      | Yes                                                                      |
| `internet-exposed`                                        | none      | **No**: the reader cannot probe from outside and always says not exposed |

### MongoDB (`src/watchers/db-redis-mongo`)

| Kind                                                      | Outcome   | Can fire                                                     |
| --------------------------------------------------------- | --------- | ------------------------------------------------------------ |
| `auth-failure-burst`                                      | `refused` | **No** for MongoDB: `$currentOp` does not show failed logins |
| `unexpected-admin-db-access`                              | none      | Yes                                                          |
| `unusually-large-bulk-read`, `unusually-large-bulk-write` | none      | Yes                                                          |
| `auth-disabled`, `new-user`                               | none      | Yes                                                          |
| `internet-exposed`                                        | none      | **No**: same as Redis                                        |

### ssh and OS auth

| Kind                              | Outcome   | Can fire |
| --------------------------------- | --------- | -------- |
| `auth-failure-burst`              | `refused` | Yes      |
| `auth-failure-burst-then-success` | none      | Yes      |

The other host-auth detectors set no outcome.

## Other things that stay quiet

- **Dependency vulnerability findings.** The scanner runs `osv-scanner` or `npm audit` if one is installed. The shipped image has
  neither, so the scan reports nothing. It also scans the directory the watchdog runs in, not your application.
- **nginx config drift** needs a copy of the committed config and a separate copy of the running config. If both settings point at
  the same file, no difference can ever be seen.

These are listed in the [roadmap](ROADMAP.md).
