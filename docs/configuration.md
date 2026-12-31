# Configuration reference

Every setting. All are environment variables, normally set in `.env` (see `.env.example`). Apply a change with
`docker compose up -d`.

- A list is comma separated. `_MS` values are milliseconds.
- "Default" is what the code uses when the variable is unset. Where Docker Compose sets something else, it is noted.
- An empty source or list usually means that check is idle and says so on the dashboard.
- Which one to turn when alerts are noisy: [tuning guide](tuning-guide.md).

## Docker Compose only

These are read by `docker-compose.yml`, not by the service.

| Variable                  | Default                           | Meaning                                                  |
| ------------------------- | --------------------------------- | -------------------------------------------------------- |
| `WATCHDOG_MONGO_PASSWORD` | none, **required**                | Password of the bundled MongoDB. Letters and digits only |
| `HOST_NGINX_LOG_DIR`      | `/var/log/nginx`                  | Folder with `access.log` and `error.log`                 |
| `HOST_LOG_GID`            | `4`                               | Group allowed to read those logs and the auth log copy   |
| `HOST_COLLECTOR_DIR`      | `/var/lib/security-watchdog/host` | Where the host collector writes                          |
| `HOST_IP_DATA_DIR`        | `/var/lib/security-watchdog/ip`   | Offline address files                                    |
| `DASHBOARD_PORT`          | `8080`                            | Dashboard port on `127.0.0.1`                            |

## Core

| Variable                       | Default             | Meaning                                                         |
| ------------------------------ | ------------------- | --------------------------------------------------------------- |
| `WATCHDOG_MONGO_URI`           | none, **required**  | The watchdog's own MongoDB. Compose builds it from the password |
| `WATCHDOG_MONGO_DB`            | `security_watchdog` | Database name                                                   |
| `WATCHDOG_ALERTING_HTTP_PORT`  | `4100`              | Port of the health and admin API. Never publish it              |
| `WATCHDOG_LOG_LEVEL`           | `info`              | Log detail                                                      |
| `WATCHDOG_AUTO_ACTION_ENABLED` | `false`             | Only the text `true` turns it on. No effect today. Leave it off |

## Admin authentication

| Variable                     | Default | Meaning                                                                              |
| ---------------------------- | ------- | ------------------------------------------------------------------------------------ |
| `WATCHDOG_AUTH_MODE`         | `token` | `token` or `jwt`. Anything else refuses every request                                |
| `WATCHDOG_ADMIN_TOKEN`       | none    | `token` mode: at least 32 characters. Unset or shorter: the admin API answers 503    |
| `WATCHDOG_JWT_SECRET`        | none    | `jwt` mode: HS256 secret, at least 32 characters. Unset or shorter: 503              |
| `WATCHDOG_JWT_ROLE_CLAIM`    | `role`  | Claim that holds the role                                                            |
| `WATCHDOG_JWT_ADMIN_ROLE`    | `ADMIN` | Value that means admin                                                               |
| `WATCHDOG_JWT_ISSUER`        | none    | If set, the token's issuer must match                                                |
| `WATCHDOG_JWT_AUDIENCE`      | none    | If set, the token's audience must match                                              |
| `WATCHDOG_SESSION_CHECK_URL` | none    | `jwt` mode: called with `GET` and the same token. 200 is live; anything else refuses |

## Email, webhook and messages

| Variable                            | Default                 | Meaning                                                                      |
| ----------------------------------- | ----------------------- | ---------------------------------------------------------------------------- |
| `WATCHDOG_PUBLIC_URL`               | `http://localhost:8080` | Address of the dashboard, used for links in messages                         |
| `WATCHDOG_EMAIL_ENABLED`            | off                     | Must be `true`                                                               |
| `WATCHDOG_EMAIL_PROVIDER`           | none                    | Must be `smtp`                                                               |
| `WATCHDOG_EMAIL_FROM`               | none                    | Sender                                                                       |
| `WATCHDOG_EMAIL_TO`                 | none                    | Who receives alerts                                                          |
| `WATCHDOG_SMTP_HOST`                | none                    | SMTP server                                                                  |
| `WATCHDOG_SMTP_PORT`                | `587`                   | Port `465` uses TLS from the start, others STARTTLS                          |
| `WATCHDOG_SMTP_SECURE`              | port is `465`           | `true` TLS from the start, `false` STARTTLS                                  |
| `WATCHDOG_SMTP_USER`                | none                    | SMTP user                                                                    |
| `WATCHDOG_SMTP_PASS`                | none                    | SMTP password                                                                |
| `WATCHDOG_WEBHOOK_URL`              | none (off)              | Also POSTs every message here. `https` and a public address only             |
| `WATCHDOG_WEBHOOK_SECRET`           | none                    | Signs each webhook (`x-watchdog-signature`)                                  |
| `WATCHDOG_ALERT_DIGEST_INTERVAL_MS` | `86400000` (1 day)      | How often low alerts are sent together                                       |
| `WATCHDOG_QUIET_HOURS_UTC`          | none                    | For example `22-07`: the digest and weekly report wait. High alerts still go |
| `WATCHDOG_RENOTIFY_AFTER_MINUTES`   | `60`                    | One reminder for an unacknowledged high alert. `0` is off                    |
| `WATCHDOG_CAMPAIGN_WINDOW_MINUTES`  | `10` (1 to 1440)        | Quiet time after which an attack run becomes a new alert                     |

## Retention

| Variable                         | Default                                                                             | Meaning                                         |
| -------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| `WATCHDOG_RETENTION_DAYS`        | `90`                                                                                | Age at which records are archived, then deleted |
| `WATCHDOG_RETENTION_BATCH_SIZE`  | `500`                                                                               | Records per archive file                        |
| `WATCHDOG_RETENTION_INTERVAL_MS` | `86400000`                                                                          | How often the job runs                          |
| `WATCHDOG_OFFSITE_ARCHIVE_PATH`  | `/var/lib/security-watchdog/offsite-archive` (Compose: `/var/lib/watchdog/archive`) | Where archives go. Sync it off the host         |

## Log watcher

Paths are as seen inside the container.

| Variable                                 | Default                                                              | Meaning                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `WATCHDOG_NGINX_ACCESS_LOG_PATHS`        | `/var/log/nginx/access.log` (Compose: `/host/nginx-logs/access.log`) | Access logs. Also read by the nginx watcher                             |
| `WATCHDOG_NGINX_ERROR_LOG_PATHS`         | `/var/log/nginx/error.log` (Compose: `/host/nginx-logs/error.log`)   | Error logs                                                              |
| `WATCHDOG_OS_AUTH_LOG_PATHS`             | `/var/log/auth.log` (Compose: `/host/collector/auth.log`)            | ssh, sudo, account and cron lines                                       |
| `WATCHDOG_APP_LOG_PATHS`                 | empty                                                                | Application logs, JSON lines                                            |
| `WATCHDOG_AUTH_ALLOWED_SSH_USERS`        | empty (not checked)                                                  | A successful ssh login by anyone else is a confirmed threat             |
| `WATCHDOG_AUTH_ALLOWED_SUDO_USERS`       | the ssh list                                                         | Users expected to use sudo or su                                        |
| `WATCHDOG_AUTH_FAILURE_BURST_THRESHOLD`  | `5`                                                                  | Failed logins from one source that raise an event                       |
| `WATCHDOG_AUTH_FAILURE_BURST_WINDOW_MS`  | `60000`                                                              | Window for the count                                                    |
| `WATCHDOG_AUTH_SUDO_FAILURE_THRESHOLD`   | `3`                                                                  | Sudo password failures that raise an event                              |
| `WATCHDOG_AUTH_SUDO_FAILURE_WINDOW_MS`   | `300000`                                                             | Window for the count                                                    |
| `WATCHDOG_AUTH_DEDUPE_WINDOW_MS`         | `600000`                                                             | One auth event per kind, user and source in this time                   |
| `WATCHDOG_AUTH_LEARN_WINDOW_MS`          | `3600000`                                                            | First start only: new ssh sources of allowed users are learned silently |
| `WATCHDOG_AUTH_MAX_KNOWN_SOURCES`        | `500`                                                                | Cap on remembered logins                                                |
| `WATCHDOG_ADMIN_ROUTE_PREFIXES`          | `/api/admin,/api/v1/admin`                                           | Paths where a 401 or 403 is watched. Setting it replaces the default    |
| `WATCHDOG_LOGIN_PATHS`                   | `/api/v1/auth/login,/api/auth/login,/auth/login,/login`              | Paths a `POST` signs in on. Setting it replaces the default             |
| `WATCHDOG_ADMIN_ROUTE_EXEMPT_PREFIXES`   | empty                                                                | Paths under those where a 401 is just a signed-out browser              |
| `WATCHDOG_ERROR_RATE_WINDOW_MS`          | `60000`                                                              | Short window for error spikes                                           |
| `WATCHDOG_ERROR_RATE_BASELINE_WINDOW_MS` | `600000`                                                             | Compared against this window                                            |
| `WATCHDOG_ERROR_RATE_MIN_COUNT`          | `10`                                                                 | Fewer errors are never a spike                                          |
| `WATCHDOG_ERROR_RATE_MULTIPLIER`         | `3`                                                                  | How far above the baseline is a spike                                   |
| `WATCHDOG_TAMPER_GAP_MS`                 | `900000`                                                             | A silent gap this long in a log is suspicious                           |
| `WATCHDOG_PATH_SWEEP_THRESHOLD`          | `20`                                                                 | Different missing paths from one address                                |
| `WATCHDOG_PATH_SWEEP_WINDOW_MS`          | `300000`                                                             | Window for the count                                                    |
| `WATCHDOG_SLOW_SCAN_THRESHOLD`           | `5`                                                                  | Different scanner paths over a long time                                |
| `WATCHDOG_SLOW_SCAN_WINDOW_MS`           | `86400000`                                                           | Window for the count                                                    |
| `WATCHDOG_SLOW_SCAN_MIN_SPAN_MS`         | `3600000`                                                            | The paths must be spread over at least this long                        |
| `WATCHDOG_ATTACK_MEMORY_MS`              | `900000`                                                             | How long an address counts as having attacked                           |
| `WATCHDOG_LARGE_RESPONSE_BYTES`          | `1048576`                                                            | API response size reported after an attack                              |

## nginx watcher

Nothing about your nginx is assumed: drift, the certificate and internal paths are idle until set.

| Variable                                           | Default                      | Meaning                                                       |
| -------------------------------------------------- | ---------------------------- | ------------------------------------------------------------- |
| `WATCHDOG_NGINX_INTERNAL_ONLY_PATH_PREFIXES`       | empty (not checked)          | Paths that must answer 404 from outside                       |
| `WATCHDOG_NGINX_TLS_CERT_PATH`                     | none                         | Certificate file (public part only)                           |
| `WATCHDOG_NGINX_TLS_EXPIRY_WARNING_DAYS`           | `14`                         | Warn this many days before expiry                             |
| `WATCHDOG_NGINX_TLS_CHECK_INTERVAL_MS`             | `21600000`                   | How often                                                     |
| `WATCHDOG_NGINX_COMMITTED_CONFIG_DIR`              | none                         | Folder with the config you committed                          |
| `WATCHDOG_NGINX_RUNNING_CONFIG_DIR`                | none                         | Folder with the config nginx serves. Must be a different copy |
| `WATCHDOG_NGINX_COMMITTED_NGINX_CONF_PATH`         | `<committed>/nginx.conf`     | Override one file                                             |
| `WATCHDOG_NGINX_COMMITTED_LOCATIONS_CONF_PATH`     | `<committed>/locations.conf` | Override one file                                             |
| `WATCHDOG_NGINX_RUNNING_NGINX_CONF_PATH`           | `<running>/nginx.conf`       | Override one file                                             |
| `WATCHDOG_NGINX_RUNNING_LOCATIONS_CONF_PATH`       | `<running>/locations.conf`   | Override one file                                             |
| `WATCHDOG_NGINX_CONFIG_DRIFT_DEBOUNCE_MS`          | `2000`                       | Minimum time between drift checks                             |
| `WATCHDOG_NGINX_CONFIG_DRIFT_CONFIRM_AFTER_CHECKS` | `2`                          | Drift seen this often becomes a confirmed threat              |
| `WATCHDOG_NGINX_CONTAINER_NAME`                    | `nginx`                      | Name shown in findings                                        |
| `WATCHDOG_NGINX_TRAFFIC_CHECK_INTERVAL_MS`         | `30000`                      | How often traffic is evaluated                                |
| `WATCHDOG_NGINX_TRAFFIC_WINDOW_MS`                 | `60000`                      | Window for per-address counts                                 |
| `WATCHDOG_NGINX_TRAFFIC_BASELINE_WINDOW_MS`        | `600000`                     | The address's normal rate                                     |
| `WATCHDOG_NGINX_TRAFFIC_SPIKE_ABSOLUTE_THRESHOLD`  | `600`                        | Requests per window before a spike is possible                |
| `WATCHDOG_NGINX_TRAFFIC_SPIKE_MULTIPLIER`          | `5`                          | Must also be this many times the baseline                     |
| `WATCHDOG_NGINX_ERROR_RATE_MIN_COUNT`              | `20`                         | Requests before the error share is judged                     |
| `WATCHDOG_NGINX_ERROR_RATE_THRESHOLD_RATIO`        | `0.5`                        | Share of 4xx and 5xx that is an anomaly                       |

## Certificates and dependencies

| Variable                                 | Default    | Meaning                                            |
| ---------------------------------------- | ---------- | -------------------------------------------------- |
| `WATCHDOG_MONITORED_DOMAINS`             | empty      | Domains whose certificate expiry is checked        |
| `WATCHDOG_CERT_CHECK_INTERVAL_MS`        | `21600000` | How often                                          |
| `WATCHDOG_VULN_SCAN_INTERVAL_MS`         | `86400000` | Dependency scan. Does nothing in the shipped image |
| `WATCHDOG_EXPLOIT_CORRELATION_WINDOW_MS` | `3600000`  | Match a new advisory with events this recent       |

## Host collector

| Variable                            | Default                                        | Meaning                                 |
| ----------------------------------- | ---------------------------------------------- | --------------------------------------- |
| `WATCHDOG_HOST_COLLECTOR_DIR`       | `/host-collector` (Compose: `/host/collector`) | Where the snapshots are read            |
| `WATCHDOG_HOST_INTERVAL_MS`         | `30000`                                        | How often host health is read           |
| `WATCHDOG_HOST_DISK_MEDIUM_PERCENT` | `85`                                           | Disk use: medium finding                |
| `WATCHDOG_HOST_DISK_HIGH_PERCENT`   | `95`                                           | Disk use: high finding                  |
| `WATCHDOG_HOST_MEMORY_PERCENT`      | `90`                                           | Memory use finding                      |
| `WATCHDOG_HOST_LOAD_PER_CPU`        | `2`                                            | Load above CPUs times this is a finding |
| `WATCHDOG_HOST_MAX_LOGIN_SOURCES`   | `500`                                          | Cap on remembered logins                |

A snapshot, or the auth log copy, older than 2 minutes makes the watcher idle. That limit is fixed.

The collector itself runs on the host, so these are **not** `.env` lines. Set them with
`sudo systemctl edit security-watchdog-collector` ([INSTALL step 5](../INSTALL.md#5-auth-log-and-your-sign-in-routes)).

| Collector variable               | Default               | Meaning                         |
| -------------------------------- | --------------------- | ------------------------------- |
| `SECURITY_WATCHDOG_AUTH_LOG`     | `/var/log/auth.log`   | The sign-in log to copy         |
| `SECURITY_WATCHDOG_AUTH_LOG_GID` | the group of that log | Group id that may read the copy |

## Containers

Names are compose service names. While a list is empty, its check is off. A listed service is reported as missing only after it was seen running; one that never ran on this host (an optional service) raises nothing.

| Variable                                    | Default  | Meaning                                                            |
| ------------------------------------------- | -------- | ------------------------------------------------------------------ |
| `WATCHDOG_EXTRA_KNOWN_CONTAINERS`           | empty    | Services you expect. Anything else is `unknown-container`          |
| `WATCHDOG_CONTAINER_PROJECT_PREFIXES`       | empty    | Compose project names removed from `<project>-<service>-1`         |
| `WATCHDOG_BACKEND_CONTAINERS`               | empty    | Services you build: root-user and image checks apply to them       |
| `WATCHDOG_EXPECTED_BACKEND_IMAGE_PREFIXES`  | empty    | Their image name (after the last `/`) must start with one of these |
| `WATCHDOG_EXTRA_ROOT_ALLOWED_CONTAINERS`    | empty    | Allowed to run as root                                             |
| `WATCHDOG_EXTRA_PRIVILEGED_CONTAINERS`      | empty    | Allowed to be privileged                                           |
| `WATCHDOG_EXTRA_HOST_NETWORK_CONTAINERS`    | empty    | Allowed on the host network                                        |
| `WATCHDOG_EXTRA_SENSITIVE_MOUNT_CONTAINERS` | empty    | All dangerous mounts ignored, including the Docker socket          |
| `WATCHDOG_ALLOWED_READ_ONLY_BINDS`          | empty    | `container:/host/path` pairs that are expected while read-only     |
| `WATCHDOG_CONTAINER_INTERVAL_MS`            | `20000`  | How often                                                          |
| `WATCHDOG_CONTAINER_CRASH_LOOP_THRESHOLD`   | `3`      | Restarts that count as a crash loop                                |
| `WATCHDOG_CONTAINER_CRASH_LOOP_WINDOW_MS`   | `300000` | Window for the count                                               |
| `WATCHDOG_CONTAINER_MISSING_SNAPSHOTS`      | `3`      | Snapshots without a container before it is missing                 |

## Network

| Variable                                     | Default     | Meaning                                                                    |
| -------------------------------------------- | ----------- | -------------------------------------------------------------------------- |
| `WATCHDOG_NETWORK_EXPECTED_PORTS`            | `22,80,443` | Public ports that should be open. Any other is reported                    |
| `WATCHDOG_NETWORK_PROCESS_BOUND_PORTS`       | empty       | `port=process`: that port is expected only while that process holds it     |
| `WATCHDOG_NETWORK_MONITORED_CONTAINERS`      | empty       | Containers that should not connect out. Empty: outbound is not checked     |
| `WATCHDOG_NETWORK_EGRESS_ALLOWED_CONTAINERS` | empty       | Names allowed to connect anywhere (substring match)                        |
| `WATCHDOG_NETWORK_EGRESS_HOSTS`              | empty       | `container=host1\|host2`: that container may reach those hosts on port 443 |
| `WATCHDOG_NETWORK_INTERVAL_MS`               | `30000`     | How often                                                                  |
| `WATCHDOG_NETWORK_BAN_SPIKE_THRESHOLD`       | `10`        | New bans between two checks that are a spike                               |

## fail2ban

| Variable                                     | Default | Meaning                                              |
| -------------------------------------------- | ------- | ---------------------------------------------------- |
| `WATCHDOG_FAIL2BAN_INTERVAL_MS`              | `5000`  | How often                                            |
| `WATCHDOG_FAIL2BAN_MAX_INDIVIDUAL_PER_POLL`  | `25`    | Bans recorded one by one; the rest are summarised    |
| `WATCHDOG_FAIL2BAN_SSHD_FAILURES_SUSPICIOUS` | `10`    | An sshd ban after this many failures is `suspicious` |

## Databases

`deploy/db-provision/provision.sh` writes the three URLs. It also keeps `WATCHDOG_DB_MONITOR_PASSWORD` in `.env`; the service
does not read that one.

| Variable                                       | Default                                                                                                                           | Meaning                                                                                   |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `WATCHDOG_POSTGRES_URL`                        | empty (idle)                                                                                                                      | `postgres://` URLs of the read-only role, comma separated                                 |
| `WATCHDOG_REDIS_URL`                           | empty (idle)                                                                                                                      | Redis monitoring user                                                                     |
| `WATCHDOG_MONGO_TARGETS_URL`                   | empty (idle)                                                                                                                      | MongoDB monitoring URLs, comma separated                                                  |
| `WATCHDOG_DB_POLL_INTERVAL_MS`                 | `15000`                                                                                                                           | How often Redis and MongoDB are polled                                                    |
| `WATCHDOG_POSTGRES_SPIKE_MIN_CONNECTIONS`      | `40`                                                                                                                              | A spike needs this many and 2.5 times the baseline                                        |
| `WATCHDOG_POSTGRES_LONG_QUERY_MS`              | `300000`                                                                                                                          | A query running longer is reported                                                        |
| `WATCHDOG_POSTGRES_ROW_LEVEL_FLAGGING_ENABLED` | `false`                                                                                                                           | Flag queries naming sensitive tables or columns. Only until the dashboard switch is saved |
| `WATCHDOG_REDIS_RISKY_COMMANDS`                | `CONFIG,FLUSHALL,FLUSHDB,SHUTDOWN,DEBUG,MONITOR,SCRIPT,MODULE,REPLICAOF,SLAVEOF,CLUSTER,SAVE,BGSAVE,BGREWRITEAOF,SWAPDB,ACL,KEYS` | Commands that raise a finding                                                             |
| `WATCHDOG_REDIS_INTERNAL_CLIENT_PREFIXES`      | `127.0.0.1,::1,172.,10.`                                                                                                          | Expected client addresses                                                                 |
| `WATCHDOG_REDIS_UNAUTH_BURST_THRESHOLD`        | `3`                                                                                                                               | Failed logins that raise a finding                                                        |
| `WATCHDOG_REDIS_UNAUTH_BURST_WINDOW_MS`        | `60000`                                                                                                                           | Window for the count                                                                      |
| `WATCHDOG_REDIS_MEMORY_SPIKE_MULTIPLIER`       | `3`                                                                                                                               | Memory growth that is a spike                                                             |
| `WATCHDOG_REDIS_MEMORY_SPIKE_MIN_BYTES`        | `52428800`                                                                                                                        | Smaller growth is ignored                                                                 |
| `WATCHDOG_REDIS_KEYCOUNT_SPIKE_MULTIPLIER`     | `3`                                                                                                                               | Key count growth that is a spike                                                          |
| `WATCHDOG_REDIS_KEYCOUNT_SPIKE_MIN_COUNT`      | `10000`                                                                                                                           | Smaller growth is ignored                                                                 |
| `WATCHDOG_MONGO_ADMIN_DB_NAMES`                | `admin,config,local`                                                                                                              | Admin databases                                                                           |
| `WATCHDOG_MONGO_INTERNAL_CLIENT_PREFIXES`      | `127.0.0.1,::1,172.,10.`                                                                                                          | Expected admin-database clients                                                           |
| `WATCHDOG_MONGO_AUTH_FAILURE_BURST_THRESHOLD`  | `5`                                                                                                                               | Cannot fire for MongoDB today                                                             |
| `WATCHDOG_MONGO_AUTH_FAILURE_BURST_WINDOW_MS`  | `60000`                                                                                                                           | Window for the count                                                                      |
| `WATCHDOG_MONGO_BULK_OP_DOC_THRESHOLD`         | `10000`                                                                                                                           | Documents in one operation that is "large"                                                |

## MCP activity feed (optional)

For applications that run MCP servers and can serve their own activity feed. Idle unless both URL and token are set. The format
is what `src/watchers/mcp/feed/` parses: metadata only, never arguments or results.

| Variable                                    | Default   | Meaning                                   |
| ------------------------------------------- | --------- | ----------------------------------------- |
| `WATCHDOG_MCP_FEED_URL`                     | none      | Your activity endpoint                    |
| `WATCHDOG_MCP_FEED_TOKEN`                   | none      | Token sent to it                          |
| `WATCHDOG_MCP_POLL_INTERVAL_MS`             | `5000`    | How often                                 |
| `WATCHDOG_MCP_FEED_TIMEOUT_MS`              | `5000`    | Request timeout                           |
| `WATCHDOG_MCP_FEED_MAX_BYTES`               | `2097152` | A larger answer is refused                |
| `WATCHDOG_MCP_FEED_PAGE_SIZE`               | `200`     | Rows per request                          |
| `WATCHDOG_MCP_FEED_MAX_PAGES`               | `5`       | Requests per poll                         |
| `WATCHDOG_MCP_FEED_LOOKBACK_MS`             | `600000`  | How far back the first read looks         |
| `WATCHDOG_MCP_SPIKE_THRESHOLD`              | `60`      | Tool calls per server or user per window  |
| `WATCHDOG_MCP_SPIKE_WINDOW_MS`              | `60000`   | Window                                    |
| `WATCHDOG_MCP_DENIED_BURST_THRESHOLD`       | `10`      | Denied or failed calls per window         |
| `WATCHDOG_MCP_DENIED_BURST_WINDOW_MS`       | `60000`   | Window                                    |
| `WATCHDOG_MCP_REGISTRATION_BURST_THRESHOLD` | `3`       | Servers registered by one user per window |
| `WATCHDOG_MCP_REGISTRATION_WINDOW_MS`       | `600000`  | Window                                    |
| `WATCHDOG_MCP_EXTRA_BLOCKED_HOSTS`          | empty     | More host names to treat as unexpected    |
| `WATCHDOG_MCP_PROBING_FAILURE_THRESHOLD`    | `5`       | Cannot fire with the feed today           |
| `WATCHDOG_MCP_PROBING_WINDOW_MS`            | `60000`   | Window                                    |

## Self-test and address data

| Variable                         | Default                     | Meaning                                                                   |
| -------------------------------- | --------------------------- | ------------------------------------------------------------------------- |
| `WATCHDOG_SELF_TEST_URL`         | none (off)                  | Your site, as the watchdog reaches it. Sends a harmless bad request to it |
| `WATCHDOG_SELF_TEST_INTERVAL_MS` | `3600000`, at least `60000` | How often                                                                 |
| `WATCHDOG_IP_DATABASE_FILE`      | none                        | [Address database](address-database.md) file                              |
| `WATCHDOG_TOR_EXIT_FILE`         | none                        | Tor exit list                                                             |

## Self-protection

| Variable                                          | Default                                                                              | Meaning                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------- |
| `WATCHDOG_SELF_PROTECTION_EXPECTED_WATCHERS`      | `log,network,container,db-postgres,db-redis-mongo,mcp,cert-vuln,nginx,fail2ban,host` | Watchers that must report, or count as silenced |
| `WATCHDOG_SELF_PROTECTION_MAX_WATCHER_SILENCE_MS` | `600000`                                                                             | Silence longer than this raises an alert        |
| `WATCHDOG_SELF_THROTTLE_HEARTBEAT_WINDOW_MS`      | `60000`                                                                              | Rate limit window of the two health checks      |
| `WATCHDOG_SELF_THROTTLE_HEARTBEAT_MAX_REQUESTS`   | `30`                                                                                 | Calls allowed per window                        |
| `WATCHDOG_SELF_THROTTLE_ADMIN_WINDOW_MS`          | `60000`                                                                              | Rate limit window of the admin API              |
| `WATCHDOG_SELF_THROTTLE_ADMIN_MAX_REQUESTS`       | `120`                                                                                | Per address without a valid token; 10x with one |
| `WATCHDOG_SELF_FAIL2BAN_THRESHOLD`                | `5`                                                                                  | Wrong tokens that refuse an address             |
| `WATCHDOG_SELF_FAIL2BAN_WINDOW_MS`                | `600000`                                                                             | Window for that count                           |
| `WATCHDOG_SELF_FAIL2BAN_BAN_DURATION_MS`          | `3600000`                                                                            | How long the address is refused                 |

## Auto-block

Off until an admin turns it on. See [the runbook](runbooks/auto-block.md).

| Variable                       | Default                                                 | Meaning                                                                   |
| ------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------- |
| `HOST_BLOCK_DIR`               | `/var/lib/security-watchdog/blocks`                     | Compose only: host directory the block list is written to                 |
| `WATCHDOG_BLOCK_OUTBOX_DIR`    | `/block-outbox`                                         | The same directory as the watchdog sees it                                |
| `WATCHDOG_CRAWLER_RANGES_FILE` | Compose: `/host/ip-data/crawler-ranges.conf`; else none | Verified search crawler ranges. Missing or empty: nothing is ever blocked |

`WATCHDOG_MONITORED_DOMAINS` is also read: the addresses those names resolve to are never blocked.

## Account blocking

Off until both are set. Then, when an address is blocked automatically, your application is asked to block its accounts too.

| Variable                       | Default    | Meaning                                                                      |
| ------------------------------ | ---------- | ---------------------------------------------------------------------------- |
| `WATCHDOG_ACCOUNT_BLOCK_URL`   | none (off) | Base URL. The watchdog sends `POST <url>/attack-block` and `/attack-unblock` |
| `WATCHDOG_ACCOUNT_BLOCK_TOKEN` | none       | Sent as `Authorization: Bearer <token>`                                      |

`attack-block` receives `{ ip, attackKind, blockDays: 7, lookbackDays: 30 }` and must answer
`{ blockedUserIds: [], accountIds: [], markedDevices: 0 }`. `attack-unblock` receives
`{ ip, blockedAt, actorUserId, accountIds? }`; any 2xx answer is success, and it must be safe to repeat. Never block an
administrator account.

## Log evidence

Saves the log rows around each new high threat alert. Off by default. Your log service answers
`GET <url>/window?from&to&services&requestId` with `{ rows, truncated }`.

| Variable                            | Default    | Meaning                                                    |
| ----------------------------------- | ---------- | ---------------------------------------------------------- |
| `WATCHDOG_EVIDENCE_ENABLED`         | `false`    | `true` turns it on                                         |
| `WATCHDOG_LOG_WINDOW_URL`           | none (off) | Base URL of the log service                                |
| `WATCHDOG_LOG_WINDOW_TOKEN`         | none       | Sent as `Authorization: Bearer <token>`                    |
| `WATCHDOG_LOG_SERVICES`             | none       | Service names to read, comma separated. Others are dropped |
| `WATCHDOG_EVIDENCE_DELAY_SECONDS`   | `60`       | Wait for late lines, 10 to 600                             |
| `WATCHDOG_EVIDENCE_WINDOW_SECONDS`  | `60`       | Time read each side of the event, 10 to 240                |
| `WATCHDOG_EVIDENCE_MAX_ROWS`        | `100`      | Rows per alert, 10 to 200                                  |
| `WATCHDOG_EVIDENCE_MAX_KILOBYTES`   | `64`       | Text per alert, 8 to 128                                   |
| `WATCHDOG_EVIDENCE_MAX_PER_HOUR`    | `20`       | Alerts given evidence in an hour, 0 to 100                 |
| `WATCHDOG_EVIDENCE_TIMEOUT_SECONDS` | `5`        | Longest wait for one read, 1 to 30                         |
| `WATCHDOG_EVIDENCE_MAX_ATTEMPTS`    | `3`        | Tries after a stopped collection, 1 to 10                  |

## AI analysis

Off until an admin turns it on in the dashboard, where the provider and model are set. A new model is checked against the
provider's model list (`GET /models`) when it is saved.

| Variable                      | Default            | Meaning                                            |
| ----------------------------- | ------------------ | -------------------------------------------------- |
| `WATCHDOG_AI_GEMINI_API_KEY`  | none               | Your key. Without it Gemini is not usable          |
| `WATCHDOG_AI_OPENAI_API_KEY`  | none               | Your key. Without it OpenAI is not usable          |
| `WATCHDOG_AI_GEMINI_BASE_URL` | the provider's own | An OpenAI-compatible gateway instead. `https` only |
| `WATCHDOG_AI_OPENAI_BASE_URL` | the provider's own | An OpenAI-compatible gateway instead. `https` only |

At most 3 model calls a minute and 30 an hour, failed ones included. The limit is fixed in code. There is no spend limit: set a
budget on the provider account.

## Signals

| Variable                       | Default         | Meaning                                                                |
| ------------------------------ | --------------- | ---------------------------------------------------------------------- |
| `WATCHDOG_AUTH_ACTIVITY_URL`   | none (off)      | Your application's [sign-in feed](sign-in-feed.md)                     |
| `WATCHDOG_AUTH_ACTIVITY_TOKEN` | none (off)      | Sent as `Authorization: Service <token>`                               |
| `WATCHDOG_DECOY_LOGIN_PATHS`   | none (off)      | Bait sign-in pages, comma-separated                                    |
| `WATCHDOG_DECOY_FILE_PATHS`    | none (off)      | Bait file addresses, comma-separated                                   |
| `WATCHDOG_RESPONSE_SCAN_PATHS` | `/,/robots.txt` | Pages scanned for keys. Runs only when `WATCHDOG_SELF_TEST_URL` is set |
| `WATCHDOG_RATE_LIMIT_ROUTES`   | none            | `name=/path/prefix` pairs, to name the limit a 429 came from           |

## Operations

| Variable                           | Default    | Meaning                                                                                    |
| ---------------------------------- | ---------- | ------------------------------------------------------------------------------------------ |
| `WATCHDOG_MONITORED_DOMAINS`       | none (off) | The outside check looks at the first name only. List only a host you own                   |
| `WATCHDOG_DEPLOY_HISTORY_PATH`     | none (off) | A file with one line per release: `<UTC time> <40 hex commit> <services...>`               |
| `WATCHDOG_APP_LOCKFILE_PATH`       | none       | Your application's `package-lock.json`. Without it package weaknesses are shown as unknown |
| `WATCHDOG_PROMETHEUS_URL`          | none (off) | Read once a minute; each new firing alert becomes a watchdog alert (`critical` is high)    |
| `WATCHDOG_METRIC_ALERT_COMPONENTS` | all        | Forward only these `component` labels, comma separated                                     |

## Only for code that is not started

`WATCHDOG_PRODUCTION_HOST_FRAGMENTS` belongs to the sandbox module.

## Only for tests

`WATCHDOG_IT_POSTGRES_URL`, `WATCHDOG_IT_REDIS_URL`, `WATCHDOG_IT_MONGO_URL` and their `_ADMIN_URL` forms, see
[CONTRIBUTING](../CONTRIBUTING.md).
