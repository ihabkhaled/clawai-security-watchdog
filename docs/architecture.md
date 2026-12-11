# Architecture and data flow

How one fact travels from a log line to a message and a dashboard row, and where it is stored on the way.

Fields: [data dictionary](data-dictionary.md). Settings: [configuration](configuration.md). Event kinds:
[detector catalog](../src/catalog/detector-catalog.md).

## The picture

```mermaid
flowchart TD
    subgraph Inputs
        AL[nginx access log]
        OL[nginx error log, app logs, OS auth log]
        HC[host collector JSON files]
        DB[(Postgres, Redis, Mongo: read-only users)]
        MF[MCP activity feed, optional]
    end

    AL --> P[Parser]
    OL --> P
    P --> LD[Log detectors]
    HC --> W[Other watchers]
    DB --> W
    MF --> W

    LD --> BUS[emitWatchdogEvent]
    W --> BUS
    BUS --> EV[(watchdog_events)]

    EV -->|poll every 5 s| DIS[Alert dispatcher]
    DIS --> ALR[(watchdog_alerts)]
    ALR -->|high| NOW[Email and webhook at once]
    ALR -->|low| DIG[Daily digest]
    ST[Self-test request through your proxy] --> AL

    EV --> API[Admin API :4100]
    ALR --> API
    API --> UI[Dashboard container]

    EV --> RET[Retention job]
    RET --> ARCH[Compressed archive, then delete]
```

## The pieces

| Piece          | What it is                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------- |
| Service        | A plain Node program (no framework). Entry `src/main.ts`, compiled to `dist/main.js`                |
| Watchers       | `src/watchers/<name>/index.ts`, each exporting `start()`. Found by listing the folder, never a list |
| Dashboard      | A static web app in its own container. nginx in it proxies `/api/admin/watchdog/` to the service    |
| MongoDB        | The watchdog's own database                                                                         |
| Host collector | A small root service on the host that writes snapshots into a folder the container reads            |

### Source folders

| Folder                                                 | Does                                                                            |
| ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `src/watchers/`                                        | The inputs and detectors                                                        |
| `src/shared/`                                          | Event bus, Mongo client, logger, feature flags                                  |
| `src/outcome/`                                         | What the server answered; redaction of request text                             |
| `src/alerting/`                                        | Events become alerts; digest; email; the HTTP routes                            |
| `src/campaign/`                                        | Groups one attack run into one alert                                            |
| `src/triage/`                                          | Notes, snooze, resolve, bulk acknowledge, suppression rules                     |
| `src/notify/`                                          | Webhook, quiet hours, reminders, weekly report                                  |
| `src/explorer/`                                        | Search, filters, severity classes, verdicts, export                             |
| `src/dashboard/`                                       | The summary numbers                                                             |
| `src/ip-intel/`                                        | Address profile from our own data plus an offline address file                  |
| `src/catalog/`                                         | One guidance entry per detector kind, used by the API, the email and the docs   |
| `src/self-test/`                                       | A harmless known-bad request through your real edge                             |
| `src/signals/`                                         | Decoy addresses, leaked keys, traffic pressure, sign-ins and sessions, outbound |
| `src/response/`                                        | Blocks the address behind a confirmed attack (off by default)                   |
| `src/ai-alerts/`                                       | AI advice on an alert (off by default)                                          |
| `src/operations/`                                      | On call, posture score, outside check, known weakness watch, deployments, SIEM  |
| `src/self-protection/`                                 | Watcher heartbeats, the health endpoints, the hash chain, the admin API limit   |
| `src/retention/`                                       | Archive, then delete                                                            |
| `src/admin-settings/`                                  | Settings routes under `/watchdog/admin/*` (not routed by the dashboard)         |
| `src/ai-analysis/`, `src/auto-action/`, `src/sandbox/` | Code that exists but is **not started**                                         |

## Step by step

### 1. A log line is read

The log watcher tails the configured files and parses each line by file type: nginx access, nginx error, app (JSON lines) or OS
auth. An access line gives address, time, method, path, status, bytes sent, referer and user agent; the extended log format adds
request id, timing, upstream, host and the scanner and crawler fields. See [INSTALL](../INSTALL.md).

With Docker Compose the OS auth log is not mounted. The host collector copies its new lines into the collector folder, so a log
rotation cannot leave the watcher reading the old file.

An unreadable status does not drop the line, it becomes outcome `unknown`. Lines that cannot be parsed are counted and reported
as a `monitoring-gap`, at most once per file per hour.

### 2. Detectors look at it

Access lines go to the attack-signature, admin-route, probe-succeeded, credential-attack and behaviour detectors (path sweep,
slow scan, odd method, success or large response after an attack). Auth lines go to the ssh and host-auth detectors. If two
detectors fire on one request, one combined event is published.

Every HTTP finding keeps the request facts and an **outcome**. Request text is redacted and length-capped before it is stored.

The other watchers poll their own inputs. Host facts (containers, ports, fail2ban, disk, memory) come only from files written by
the host collector. **The watchdog container has no Docker socket.**

### 3. An event is emitted

Every finding becomes one event through `emitWatchdogEvent` (`src/shared/event-bus.ts`). The call never blocks and never throws.
The event waits in an in-memory queue and is written to `watchdog_events`, retrying while Mongo is down. A restart during an
outage loses the queued events.

### 4. Events become alerts

The poller reads `suspicious` and `confirmed-threat` events (`info` never alerts). At start it reads the backlog inside the
retention window, then polls every 5 seconds. Identical events fold into one alert:

- for a web request: same domain, source, kind, outcome class, method and path;
- for everything else: same domain, source and summary text.

Outcome classes are `no-content`, `served`, `server-error` and `unknown`, so a served request never hides inside the alert of a
refused one.

**Campaigns.** A `suspicious` request that got no content is grouped into an attack run instead. A run that was refused entirely
at the edge is marked noise: hidden from the main list, never closed.

### 5. Messages

| Event severity     | Alert severity | What happens                    |
| ------------------ | -------------- | ------------------------------- |
| `confirmed-threat` | `high`         | One email and webhook at once   |
| `suspicious`       | `low`          | Waits for the digest (daily)    |
| `info`             | no alert       | Visible in the events view only |

A repeat does not message again, except when it reopens an acknowledged alert. The digest waits during quiet hours, but a served
request in it is sent within 5 minutes. A high alert still unacknowledged after 60 minutes gets one reminder. A weekly report goes
out every 7 days. Nothing is sent at once for a monitoring gap or for backlog older than 6 hours. With no email and no webhook
configured, alerts are kept with status `stored`.

### 6. Closing

Only an admin closes a threat alert. An admin can add notes, snooze, resolve and acknowledge in bulk, or write a suppression
rule with an expiry. A rule can never cover a served, server-error or unknown outcome, or a tamper signal. A sweeper closes
`monitoring-gap` alerts not seen for 6 hours.

### 7. Reading it

The admin API reads the collections and builds the summary and address pages. See the [API reference](api-reference.md).

## Actions

fail2ban on the host bans on its own rules; the fail2ban watcher records each ban as an event and a row in `watchdog_actions`.

The watchdog's own auto-block is off by default. When an admin turns it on:

```mermaid
flowchart LR
    BUS[confirmed web attack] --> S[auto-block: every protection check]
    S --> F[requests.json in one shared folder]
    F --> H[root helper on the host: checks again]
    H --> J[fail2ban jail watchdog-block, 24 h]
```

The container never touches the firewall. See [the runbook](runbooks/auto-block.md).

## Self-protection

- Every watcher reports a heartbeat. A watcher that stops reporting is `silenced` and raises `watchers-silenced`.
- The service checks itself every minute: are all watchers reporting, does the hash chain verify, is it still being written.
  `GET /health/heartbeat` gives the verdict with the reason and is not proxied by the dashboard. `GET /health/public-check`
  gives only ok or not ok, and the dashboard serves it as `/watchdog-check` for an outside uptime monitor.
- The admin API limits requests, and refuses for an hour an address that keeps sending wrong tokens. The right token is never
  refused. Both live in memory.
- The self-test sends a harmless known-bad request through your edge and checks it is refused and then recorded. If not, you get a
  `monitoring-gap`.

### Hash chain

Every stored event adds one entry to `watchdog_log_chain`: a digest of the event, hashed together with the entry before it.
`watchdog_log_chain_marks` records where the chain starts and how far it was ever written, so a chain that was cut or emptied
does not read as a short, valid one. Once a minute one bounded slice is verified. A break raises `log-chain-broken`, makes the
health checks fail, and is never repaired or pruned by the service
([what to do](runbooks/broken-hash-chain.md)). Three failed writes in a row also make it unhealthy. The chain keeps about the
newest 200,000 entries.

It does not protect against somebody who can write to the database and rewrites both the chain and the marks.

## AI

`src/ai-alerts` can write advice about an alert, once an admin turns it on and a key is set. Secrets are removed from what is
sent, spend is capped per day, and the answer is only stored and shown: nothing reads it to act.

`src/ai-analysis`, `src/auto-action` and `src/sandbox` exist, but `src/main.ts` does not start them.

## Retention

A job runs at start and then daily. For records older than the retention window in `watchdog_events`, `watchdog_findings` and
`watchdog_actions`, it writes a gzip JSON-lines file under `WATCHDOG_OFFSITE_ARCHIVE_PATH` and deletes the batch only after that
write succeeds. The default archive path is on the same host: it is an offsite copy only if you sync that folder elsewhere, or
write your own archiver (`OffsiteArchiver` in `src/retention/types.ts`). Heartbeat history expires by a TTL index. Alerts are
never removed.

## Design decisions

| Decision                                     | Why                                                                                    |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| Own database                                 | A monitor that shares your application's database can be silenced by whoever breaks in |
| No Docker socket; a host collector instead   | The socket is root on the host. A compromised watchdog must not get it                 |
| Read-only database users                     | Metadata only: no tables, no keys, no documents                                        |
| A blind watcher says it is blind             | A stale or missing input is "idle" with a reason, never "all fine"                     |
| Acting is off by default, and only rules act | A false positive that can act on its own is worse than the thing it was meant to catch |
| Allow-lists are exact                        | An error or an unknown value still alerts                                              |
| Search is MongoDB, not a search server       | One fewer stateful service to run and secure                                           |
| Address data is an offline file              | No attacker or visitor address is sent to a third party                                |

## What the watchdog cannot see

Request bodies, anything not in a configured log, snapshot or feed, and anything on a host it is not installed on. A source that
was never readable shows as an idle watcher. A source that was readable and stops being readable raises `log-input-lost`.
