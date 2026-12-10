# Tuning guide

Too many alerts, or too few. Every setting and its default is in the [configuration reference](configuration.md); this page says
which one to turn.

## Before you change anything

- Settings are read from `.env`. Apply with `docker compose up -d`; a restart alone does not reload them.
- A list is comma separated. `_MS` values are milliseconds.
- Raising a threshold hides things. Change one value at a time and write down why.
- First try the dashboard: **resolve** an alert as a false positive, or add a **suppression rule** with an expiry. A rule can
  never hide a served, server-error or unknown request.

## First week

These make the biggest difference, because the defaults know nothing about your setup.

| Set                                                                   | Why                                                          |
| --------------------------------------------------------------------- | ------------------------------------------------------------ |
| `WATCHDOG_AUTH_ALLOWED_SSH_USERS`                                     | A successful ssh login by anyone else is a confirmed threat  |
| `WATCHDOG_EXTRA_KNOWN_CONTAINERS`                                     | Turns on the unknown-container check                         |
| `WATCHDOG_CONTAINER_PROJECT_PREFIXES`                                 | Lets `myapp-web-1` count as `web`                            |
| `WATCHDOG_BACKEND_CONTAINERS`, `WATCHDOG_EXPECTED_BACKEND_IMAGE_PREFIXES` | Turns on the root-user and unexpected-image checks       |
| `WATCHDOG_NETWORK_MONITORED_CONTAINERS`                               | Containers that should never connect to the internet         |
| `WATCHDOG_NETWORK_EXPECTED_PORTS`                                     | Public ports beyond 22, 80 and 443 are reported              |
| `WATCHDOG_ADMIN_ROUTE_PREFIXES`, `WATCHDOG_ADMIN_ROUTE_EXEMPT_PREFIXES` | Your admin routes, so refused calls to them are noticed    |
| `WATCHDOG_LOGIN_PATHS`                                                  | Your sign-in routes, so password guessing is noticed       |
| `WATCHDOG_NGINX_INTERNAL_ONLY_PATH_PREFIXES`                          | Routes that must never answer from outside                   |
| `WATCHDOG_MONITORED_DOMAINS`                                          | Certificate expiry                                           |

## Too many alerts

| You see                                      | Turn                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Many low web alerts                          | Nothing, that is the internet. Use the digest, and fail2ban to ban scanners                        |
| One scan split into several campaigns        | `WATCHDOG_CAMPAIGN_WINDOW_MINUTES` up                                                              |
| Digest too often                             | `WATCHDOG_ALERT_DIGEST_INTERVAL_MS` up                                                             |
| Messages at night                            | `WATCHDOG_QUIET_HOURS_UTC` (high alerts still go)                                                  |
| Reminders                                    | `WATCHDOG_RENOTIFY_AFTER_MINUTES` (`0` is off)                                                     |
| Traffic spikes from real users or monitors   | `WATCHDOG_NGINX_TRAFFIC_SPIKE_ABSOLUTE_THRESHOLD` or `..._MULTIPLIER` up                           |
| Path sweeps caused by broken links           | `WATCHDOG_PATH_SWEEP_THRESHOLD` up                                                                 |
| Slow-scan alerts                             | `WATCHDOG_SLOW_SCAN_THRESHOLD` up                                                                  |
| Large downloads reported after an attack     | `WATCHDOG_LARGE_RESPONSE_BYTES` up                                                                 |
| Sign-in bursts from real users               | `WATCHDOG_AUTH_FAILURE_BURST_THRESHOLD` up                                                         |
| Sudo mistypes                                | `WATCHDOG_AUTH_SUDO_FAILURE_THRESHOLD` up                                                          |
| "Log gap" on a quiet server                  | `WATCHDOG_TAMPER_GAP_MS` up                                                                        |
| App log error spikes                         | `WATCHDOG_ERROR_RATE_MIN_COUNT` or `WATCHDOG_ERROR_RATE_MULTIPLIER` up                             |
| A public port you opened on purpose          | Add it to `WATCHDOG_NETWORK_EXPECTED_PORTS`, or `WATCHDOG_NETWORK_PROCESS_BOUND_PORTS`             |
| A monitored container that must call an API  | `WATCHDOG_NETWORK_EGRESS_HOSTS=container=host` (port 443 only)                                     |
| Containers "missing" during deploys          | `WATCHDOG_CONTAINER_MISSING_SNAPSHOTS` up                                                          |
| A service that restarts by design            | `WATCHDOG_CONTAINER_CRASH_LOOP_THRESHOLD` up                                                       |
| Disk, memory or load on a busy host          | `WATCHDOG_HOST_DISK_*_PERCENT`, `WATCHDOG_HOST_MEMORY_PERCENT`, `WATCHDOG_HOST_LOAD_PER_CPU`       |
| Postgres connection spikes from a pool       | `WATCHDOG_POSTGRES_SPIKE_MIN_CONNECTIONS` up                                                       |
| Long-running query alerts from known jobs    | `WATCHDOG_POSTGRES_LONG_QUERY_MS` up                                                               |
| Redis commands your app uses on purpose      | Remove them from `WATCHDOG_REDIS_RISKY_COMMANDS`                                                   |
| Database clients on another internal network | Add the prefix to `WATCHDOG_REDIS_INTERNAL_CLIENT_PREFIXES` or `WATCHDOG_MONGO_INTERNAL_CLIENT_PREFIXES` |
| Too many fail2ban ssh entries                | `WATCHDOG_FAIL2BAN_SSHD_FAILURES_SUSPICIOUS` up                                                    |

## Too few alerts, or a blind spot

| Check                                          | How                                                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Is the watcher active?                         | Heartbeats page. Idle watchers say why                                                    |
| Is the whole web chain working?                | Set `WATCHDOG_SELF_TEST_URL`                                                              |
| Slow password guessing is missed               | `WATCHDOG_AUTH_FAILURE_BURST_WINDOW_MS` up                                                |
| Attackers wait before using what they got      | `WATCHDOG_ATTACK_MEMORY_MS` up                                                            |
| Certificate warnings come too late             | `WATCHDOG_NGINX_TLS_EXPIRY_WARNING_DAYS` up                                               |
| Is it a detector that cannot fire?             | [Outcome coverage](outcome-coverage.md)                                                   |

## Settings that do nothing today

`WATCHDOG_SELF_THROTTLE_ADMIN_WINDOW_MS`, `WATCHDOG_SELF_THROTTLE_ADMIN_MAX_REQUESTS` and the three
`WATCHDOG_SELF_FAIL2BAN_*` settings are read but not applied. `WATCHDOG_AUTO_ACTION_ENABLED` has no effect because the executor
is not started; leave it off.

## Allow-lists

An allow-list hides things. The `WATCHDOG_EXTRA_*` container settings add to the built-in lists:

| Setting                                     | Allows                                                    | Care                                      |
| ------------------------------------------- | --------------------------------------------------------- | ----------------------------------------- |
| `WATCHDOG_EXTRA_KNOWN_CONTAINERS`           | A service that should be running                          | Normal                                    |
| `WATCHDOG_EXTRA_ROOT_ALLOWED_CONTAINERS`    | Running as root                                           | Only with a reason                        |
| `WATCHDOG_EXTRA_HOST_NETWORK_CONTAINERS`    | The host network                                          | Avoid                                     |
| `WATCHDOG_EXTRA_PRIVILEGED_CONTAINERS`      | Privileged mode, which is full control of the host        | Avoid                                     |
| `WATCHDOG_ALLOWED_READ_ONLY_BINDS`          | One host path for one container, only while it is read-only (`container:/host/path`) | Prefer this to the next one |
| `WATCHDOG_EXTRA_SENSITIVE_MOUNT_CONTAINERS` | All dangerous mounts of that service, including the Docker socket | Avoid                             |

Before you add an entry:

1. Prove it is normal. Find the line in your config that causes it.
2. Pick the narrowest setting that covers it.
3. Never allow a name an attacker could choose.
4. Only someone with access to the server should be able to change the list. Never build one from data a visitor can write.
