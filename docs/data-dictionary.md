# Data dictionary

Every MongoDB collection of Security Watchdog and its fields.

Database: `WATCHDOG_MONGO_DB` on the watchdog's own MongoDB. Give it a database of its own; never share your application's.
How data moves between these collections: [architecture](architecture.md).

## Collections

| Collection                       | One row is                                      | Written by                       | Expires                  |
| -------------------------------- | ----------------------------------------------- | -------------------------------- | ------------------------ |
| `watchdog_events`                | One thing a watcher saw                         | every watcher                    | Archived, then deleted   |
| `watchdog_alerts`                | One thing an admin should look at               | alerting                         | Never                    |
| `watchdog_actions`               | One action taken (today: by fail2ban)           | fail2ban watcher                 | Archived, then deleted   |
| `watchdog_findings`              | A remembered baseline entry                     | log, host and cert-vuln watchers | Baselines never          |
| `watchdog_heartbeat_history`     | A watcher's state at one moment                 | HTTP server                      | TTL index                |
| `watchdog_own_passes`            | An accepted own-work pass (never its signature) | the own-pass routes              | Never                    |
| `watchdog_alert_evidence`        | Log rows saved for one alert                    | log evidence                     | Archived, then deleted   |
| `watchdog_metric_alerts`         | The metric alerts firing at the last read       | operations                       | Single document          |
| `watchdog_alert_triage`          | Notes, snooze and resolution of one alert       | triage                           | Never                    |
| `watchdog_suppressions`          | One "do not tell me about this" rule            | triage                           | Rules expire; rows stay  |
| `watchdog_triage_audit`          | Who changed what in triage                      | triage                           | Never                    |
| `watchdog_notify_state`          | When the digest and weekly report last went     | notifications                    | Two documents            |
| `watchdog_log_chain`             | One link of a tamper-evident hash chain         | self-protection                  | About the newest 200,000 |
| `watchdog_log_chain_marks`       | Where the chain starts and how far it got       | self-protection                  | Single document          |
| `watchdog_mcp_feed_cursor`       | Where the MCP feed was read up to               | MCP watcher                      | Single document          |
| `watchdog_settings`              | The two admin switches                          | admin settings                   | Single document          |
| `watchdog_model_config`          | The model choice for one AI role                | admin settings                   | Never                    |
| `watchdog_blocks`                | One block, or one refusal to block              | auto-block                       | Never                    |
| `watchdog_admin_addresses`       | An address an admin used                        | auto-block                       | 8 days                   |
| `watchdog_response_settings`     | Whether auto-block is on                        | auto-block                       | Single document          |
| `watchdog_ai_settings`           | AI on or off, provider, model                   | AI advice                        | Single document          |
| `watchdog_ai_usage`              | Start times of the last 30 model calls          | AI advice                        | Never                    |
| `watchdog_ai_analyses`           | The AI text about one alert                     | AI advice                        | Never                    |
| `watchdog_traffic_rollups`       | Counts of bots and rate-limited requests        | signals                          | 31 days                  |
| `watchdog_sign_ins`              | One sign-in from your feed (masked account)     | signals                          | 31 days                  |
| `watchdog_session_changes`       | A session that moved                            | signals                          | 31 days                  |
| `watchdog_session_origins`       | Where a session was last used from              | signals                          | 31 days                  |
| `watchdog_outbound_destinations` | An address your server has connected out to     | signals                          | 90 days                  |
| `watchdog_signal_state`          | Where the feed was read up to, last page scan   | signals                          | A few documents          |
| `watchdog_deployments`           | One release from your deploy history            | operations                       | Never                    |
| `watchdog_posture_months`        | The score of one month                          | operations                       | Never                    |
| `watchdog_exposure_state`        | The last outside check                          | operations                       | Single document          |
| `watchdog_exploit_watch`         | Which probed weaknesses affect you              | operations                       | Single document          |

"Archived, then deleted" means the retention job writes a compressed copy under `WATCHDOG_OFFSITE_ARCHIVE_PATH` first, and
deletes only after that write succeeds. Age is `WATCHDOG_RETENTION_DAYS` (default 90).

## `watchdog_events`

| Field         | Type              | Meaning                                                                                              |
| ------------- | ----------------- | ---------------------------------------------------------------------------------------------------- |
| `_id`         | ObjectId          | Mongo's own id                                                                                       |
| `id`          | string (UUID)     | The event's id                                                                                       |
| `domain`      | string            | `log`, `network`, `nginx`, `container`, `mcp`, `db-postgres`, `db-redis`, `db-mongo`, `cert`, `vuln` |
| `severity`    | string            | `info`, `suspicious`, `confirmed-threat`                                                             |
| `source`      | string            | Who or what it is about: an address, a file, a service                                               |
| `detectedAt`  | string (ISO 8601) | When it was seen. A string, not a date                                                               |
| `summary`     | string            | One plain sentence                                                                                   |
| `rawEvidence` | object            | Details; shape depends on the kind                                                                   |

### `rawEvidence`

| Field                                      | Meaning                                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `kind`                                     | What was detected. Always present. See the [detector catalog](../src/catalog/detector-catalog.md) |
| `outcome`                                  | HTTP findings only: what the server answered ([values](outcome-coverage.md#web-requests))         |
| `filePath`                                 | Log findings only: the file the line came from                                                    |
| `check`, `failedHalves`, `status`, `error` | A failed self-test (`monitoring-gap`)                                                             |
| `evidence`                                 | Log findings: the detector's details                                                              |

Other watchers put their own fields directly in `rawEvidence` (for example `jail`, `ip`, `failures` for a fail2ban ban).

### `rawEvidence.evidence` for an HTTP request

Request text is typed by the sender. It is redacted and cut before it is stored. It stays hostile text.

| Field                     | Meaning                                                              |
| ------------------------- | -------------------------------------------------------------------- |
| `method`                  | HTTP method                                                          |
| `path`                    | Path and query, at most 600 characters                               |
| `status`                  | HTTP status; null when the line had none                             |
| `bytesSent`               | Response body size; null when unreadable                             |
| `outcome`                 | Same value as `rawEvidence.outcome`                                  |
| `referer`, `userAgent`    | At most 300 characters                                               |
| `line`                    | The log line, at most 1600 characters                                |
| `requestId`               | nginx request id (extended log format only)                          |
| `upstream`                | Address of the service that answered (extended format only)          |
| `host`                    | Host header asked for (extended format only)                         |
| `requestTime`             | Seconds taken (extended format only)                                 |
| `categories`              | Signature findings: attack families matched, such as `sqli`          |
| `matches`                 | Signature findings: each `{ category, part, pattern, weak }`         |
| `scanner`                 | Name of a recognised scanning tool, if any                           |
| `probeFamily`             | Known probe set, if any: `{ id, name, cves }`                        |
| `priorSuccess`            | Whether this address had been let in before this request             |
| `distinctPaths`, `spanMs` | `path-sweep` and `slow-scan`: how many paths, over how long          |
| `attackSign`, `attackAt`  | `large-response-after-attack`: what the earlier attack was, and when |
| `logToAlertSeconds`       | `self-probe`: seconds from the log line to the event                 |
| `unparsedLines`, `sample` | `monitoring-gap` for unreadable log lines: count and one example     |

Indexes: `detectedAt`; `domain`, `source`, `rawEvidence.kind` each with `detectedAt`; `id`; a text index on `summary`, `source`,
`rawEvidence.kind`.

## `watchdog_alerts`

Many identical events, or one attack run, make one alert.

| Field                  | Type            | Meaning                                                                      |
| ---------------------- | --------------- | ---------------------------------------------------------------------------- |
| `_id`                  | string (UUID)   | Alert id                                                                     |
| `findingId`            | string, unique  | `event-key:<hash>` for event alerts (campaigns add `:<event id>`)            |
| `dedupeKey`            | string          | Hash that identical events fold onto                                         |
| `kind`                 | string          | Detector kind                                                                |
| `category`             | string          | `threat` or `monitoring-gap`                                                 |
| `severity`             | string          | `high` (message at once) or `low` (digest)                                   |
| `recommendedAction`    | string          | `alert` or `auto-act`. Event alerts are always `alert`                       |
| `explanation`          | string          | The sentence shown. For a request alert, the latest one                      |
| `confidence`           | number 0 to 1   | Event alerts: 1 for a confirmed threat, 0.5 otherwise                        |
| `isLikelyRealThreat`   | boolean or null | true for a confirmed threat; null when not judged                            |
| `domain`, `source`     | string or null  | Copied from the event                                                        |
| `detectedAt`           | date or null    | The first event's time                                                       |
| `firstSeenAt`          | date            | First event folded in                                                        |
| `lastSeenAt`           | date            | Latest event folded in                                                       |
| `lastEventId`          | string          | Latest event's `id`; used so nothing is counted twice                        |
| `occurrenceCount`      | number          | How many events were folded in                                               |
| `outcome`              | string          | HTTP alerts: the outcome of the latest request                               |
| `outcomeCounts`        | object          | HTTP alerts: count per outcome, for example `{ "refused": 40, "served": 1 }` |
| `campaign`             | object          | Grouped attack runs only (below)                                             |
| `campaignLabel`        | string          | The name used in the campaign sentence                                       |
| `status`               | string          | Delivery status (below)                                                      |
| `emailSentAt`          | date or null    | When the immediate email left                                                |
| `digestBatchId`        | string or null  | Which digest it went in                                                      |
| `acknowledged`         | boolean         | Closed by someone                                                            |
| `acknowledgedAt`       | date or null    | When                                                                         |
| `acknowledgedByUserId` | string or null  | Admin id, or `system` for an auto-closed monitoring gap                      |
| `resolvedReason`       | string or null  | `not-seen-for-6h` when auto-closed; cleared if it comes back                 |
| `createdAt`            | date            | When the alert row was made                                                  |
| `renotifiedAt`         | date            | When the one reminder was sent. Absent if never                              |

### `campaign`

| Field         | Type     | Meaning                                                            |
| ------------- | -------- | ------------------------------------------------------------------ |
| `family`      | string   | Probe family id, or the detector kind when no known family matched |
| `requests`    | number   | Requests in the run                                                |
| `paths`       | string[] | Distinct paths, at most 20                                         |
| `sources`     | string[] | Addresses; stored up to 1000, the API and messages show 20         |
| `sourceCount` | number   | Number of distinct addresses stored                                |
| `startedAt`   | date     | First request                                                      |
| `lastAt`      | date     | Latest request                                                     |
| `noise`       | boolean  | true while every request was refused at the edge                   |

### `status`

| Value          | Meaning                                     |
| -------------- | ------------------------------------------- |
| `pending`      | Not sent yet                                |
| `emailed`      | Immediate message sent                      |
| `digesting`    | Picked for a digest; stays if sending fails |
| `digested`     | Sent in a digest                            |
| `stored`       | Kept, nothing sent                          |
| `email-failed` | The immediate send failed                   |

Indexes: `findingId` (unique), `dedupeKey`, `status + severity + createdAt`, `acknowledged + createdAt`,
`campaign.family + lastSeenAt`.

## `watchdog_actions`

Today only the fail2ban watcher writes here. The auto-action code has the same shape but is not running.

| Field                | Type         | Meaning                                                                                                                        |
| -------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `id`                 | string       | Record id. For fail2ban a stable hash, so a replay adds nothing                                                                |
| `actionId`           | string       | Groups the records of one action                                                                                               |
| `findingId`          | string       | The event it belongs to                                                                                                        |
| `domain`             | string       | `network` for fail2ban                                                                                                         |
| `source`             | string       | Who reported it                                                                                                                |
| `actionType`         | string       | `fail2ban-ban`, `fail2ban-unban`, `fail2ban-ban-burst`, `fail2ban-unban-burst`, or an auto-action type                         |
| `actionSource`       | string       | `fail2ban`. Absent on auto-action rows                                                                                         |
| `target`             | string       | Address (or "N addresses" for a burst)                                                                                         |
| `confidence`         | number       | 1 for fail2ban                                                                                                                 |
| `correlatedDomains`  | string[]     | Auto-action only                                                                                                               |
| `correlatedEventIds` | string[]     | Auto-action only                                                                                                               |
| `decidedAt`          | date         | When it happened                                                                                                               |
| `dryRun`             | boolean      | true means nothing real was done                                                                                               |
| `status`             | string       | `dry-run`, `executed`, `undo-executed`, `undo-failed`, `execution-failed`, `rejected-not-whitelisted`, `rejected-guard-failed` |
| `justification`      | string       | Why, in words                                                                                                                  |
| `undoAfterMs`        | number       | Planned undo delay; 0 for fail2ban                                                                                             |
| `undoScheduledAt`    | date or null | Auto-action only                                                                                                               |
| `undoExecutedAt`     | date or null | Auto-action only                                                                                                               |
| `error`              | string       | Failure message, if any                                                                                                        |

Index: `decidedAt`.

## `watchdog_findings`

Holds two unrelated things.

**Baselines** (what is already known, so it is not reported again), told apart by `watcher` and `kind`:

| `watcher` / `kind`                  | Other fields                                                             |
| ----------------------------------- | ------------------------------------------------------------------------ |
| `log` / `auth-ssh-source-baseline`  | `key` (`user@source`, or `*` meaning "initialised"), `firstSeenAt`       |
| `host` / `ssh-login-baseline`       | `key`, `firstSeenAt`                                                     |
| `cert-vuln` / `vuln-baseline-entry` | `key`, `advisoryId`, `packageName`, `severity`, `service`, `firstSeenAt` |

**AI verdicts.** `src/ai-analysis` is not started, so there are none here. AI advice on alerts is in
`watchdog_ai_analyses`.

## `watchdog_heartbeat_history`

A row is written when a watcher's state or reason changes, plus one sample every 5 minutes.

| Field      | Type           | Meaning                               |
| ---------- | -------------- | ------------------------------------- |
| `_id`      | string (UUID)  | Row id                                |
| `at`       | date           | When                                  |
| `domain`   | string         | Watcher                               |
| `state`    | string         | `active`, `idle`, `silenced`          |
| `reason`   | string or null | Short code for why it is idle         |
| `message`  | string         | The same in words                     |
| `severity` | string         | Severity class shown on the dashboard |
| `trigger`  | string         | `change` or `sample`                  |

Indexes: TTL on `at`; `domain`, `state`, `severity` each with `at`.

## `watchdog_alert_triage`

One document per alert that was ever triaged.

| Field        | Meaning                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------- |
| `_id`        | The alert id                                                                                         |
| `notes`      | List of `{ id, text, authorId, at }`; the newest 100 are kept; text up to 1000 characters            |
| `snooze`     | `{ until, authorId, at }`                                                                            |
| `resolution` | `{ resolution, reason, authorId, at, kind, pattern }`. `resolution` is `false-positive` or `handled` |

## `watchdog_suppressions`

A rule can never hide a `served`, `server-error` or `unknown` outcome, or a tamper signal.

| Field        | Meaning                                       |
| ------------ | --------------------------------------------- |
| `_id`        | Rule id                                       |
| `kind`       | Detector kind it covers                       |
| `source`     | Only this source; null means any              |
| `pathPrefix` | Only paths starting with this; null means any |
| `reason`     | Why, as the admin typed it                    |
| `authorId`   | Who made it                                   |
| `createdAt`  | When                                          |
| `expiresAt`  | When it stops (at most 90 days)               |
| `revokedAt`  | When it was switched off early, or null       |
| `revokedBy`  | Who switched it off, or null                  |
| `hits`       | How many alerts it has covered                |

## `watchdog_triage_audit`

Append only: `id`, `action` (`note-added`, `snoozed`, `resolved`, `bulk-acknowledged`, `suppression-created`,
`suppression-revoked`), `targetIds`, `adminId`, `at`.

## `watchdog_notify_state`

`_id` is `digest` or `weekly`; `at` is the last time it was sent (or when the clock began).

## `watchdog_log_chain`

One entry per stored event. See [architecture](architecture.md#hash-chain).

| Field        | Meaning                                                               |
| ------------ | --------------------------------------------------------------------- |
| `seq`        | Position, no gaps (unique index). Pruning removes the lowest          |
| `kind`       | `watchdog-event` or `watchdog-action` (only events are written today) |
| `recordedAt` | When the entry was written                                            |
| `payload`    | For an event: `eventId`, `domain`, `severity`, `detectedAt`, `digest` |
| `prevHash`   | Hash of the entry before (64 zeros for the very first)                |
| `hash`       | SHA-256 over `seq`, `kind`, `recordedAt`, `payload`, `prevHash`       |

## `watchdog_log_chain_marks`

| Field           | Meaning                                    |
| --------------- | ------------------------------------------ |
| `_id`           | `chain-marks`                              |
| `startSeq`      | First position still kept                  |
| `startPrevHash` | The `prevHash` that first entry must carry |
| `headSeq`       | Highest position ever written              |
| `headHash`      | Its hash                                   |

## `watchdog_mcp_feed_cursor`

One document: `_id`, `invocations` (cursor of the tool-call stream), `servers` (cursor of the server stream), `savedAt`.

## `watchdog_settings`

| Field                         | Meaning                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| `_id`                         | Fixed singleton id                                                                           |
| `rowLevelFlaggingEnabled`     | Admin switch (dashboard, Watcher status page). The Postgres watcher uses it once saved       |
| `rowLevelFlaggingSetAt`       | When an admin saved the switch. Absent: the watcher uses the environment variable            |
| `rowLevelFlaggingSetByUserId` | Who saved it                                                                                 |
| `autoActionEnabled`           | Admin switch, default false. The executor is not started, and reads the environment variable |
| `autoActionConfirmedByUserId` | Who confirmed turning it on                                                                  |
| `autoActionConfirmedAt`       | When                                                                                         |
| `updatedByUserId`             | Last editor                                                                                  |
| `createdAt`, `updatedAt`      | Dates                                                                                        |

## `watchdog_model_config`

`_id` / `role`, `primary` (`{ connector, model }`), `fallbacks`, `updatedByUserId`, `createdAt`, `updatedAt`. The AI pipeline's
reader expects `provider` instead of `connector`; reconcile that before starting the pipeline.
