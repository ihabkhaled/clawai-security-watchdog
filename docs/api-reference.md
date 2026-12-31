# API reference

The admin API the dashboard uses. It is plain HTTP on port 4100 (`WATCHDOG_ALERTING_HTTP_PORT`), for the internal network only.
**Never publish this port.** The dashboard container proxies `/api/admin/watchdog/` to it.

## Authentication

Every route under `/api/admin/watchdog/` needs `Authorization: Bearer <token>`.

| `WATCHDOG_AUTH_MODE` | The token is                                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `token` (default)    | `WATCHDOG_ADMIN_TOKEN`, at least 32 characters, compared in constant time                                         |
| `jwt`                | An HS256 JWT signed with `WATCHDOG_JWT_SECRET`, with a `sub` and an `exp`, whose role claim equals the admin role |

In `jwt` mode, `WATCHDOG_SESSION_CHECK_URL` (optional) is called with `GET` and the same bearer token on each request: `200`
means the session is live, `401` or `403` means it is revoked, anything else refuses.

| Answer | Meaning                                                                          |
| ------ | -------------------------------------------------------------------------------- |
| `401`  | Missing, wrong or expired token, or revoked session                              |
| `403`  | Valid JWT without the admin role                                                 |
| `503`  | Authentication is not configured (the log says why), or the session check failed |

Authentication runs before parameter validation. A bad parameter answers `400 { code, message, errorCode }`.

```bash
curl -s -H "Authorization: Bearer $WATCHDOG_ADMIN_TOKEN" http://127.0.0.1:8080/api/admin/watchdog/heartbeats
```

## Without authentication

| Route                      | Answer                                                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/health`       | `200` while the process serves requests. No data. Used by the container health check                                                                                            |
| `GET /health/heartbeat`    | Whether every expected watcher is reporting and the hash chain verifies and is being written, with the reason; `503` if not. Not proxied by the dashboard                       |
| `GET /health/public-check` | The same verdict as `{"ok":true}` (`200`) or `{"ok":false}` (`503`) and nothing else, cached 30 seconds. The dashboard serves it as `/watchdog-check`. `429` if asked too often |

A path containing `..`, a backslash or an encoded dot or slash is refused with `404`. A request target that is not a URL
(for example `//[`) is answered `400`.

## Request limit

Every admin route answers `429` with `Retry-After` past 120 requests a minute from one address without a valid token
(`RATE_LIMITED`), or ten times that for a signed-in caller. Five wrong tokens in 10 minutes refuse that address for an hour
(`TEMPORARILY_BANNED`) and raise `watchdog-admin-forged-token`. The right admin token (in `jwt` mode, any token signed with your
secret, expired or not) is never counted and never banned. The numbers are
[settings](configuration.md#self-protection).

## Alerts and events

All paths below are under `/api/admin/watchdog/`.

| Method and path          | Purpose                                              |
| ------------------------ | ---------------------------------------------------- |
| `GET alerts`             | Open alerts, newest first (`limit`)                  |
| `GET alerts/search`      | Search, filter, sort, paginate, facets over alerts   |
| `GET alerts/:id`         | One alert with its request, guidance and context     |
| `POST alerts/:id/ack`    | Acknowledge                                          |
| `GET events`             | Search, filter, sort, paginate, facets over events   |
| `GET heartbeats`         | Each watcher's state                                 |
| `GET heartbeats/history` | State changes plus 5-minute samples                  |
| `GET insights?window=`   | `24h`, `7d` or `30d`: timeline, top lists, anomalies |
| `GET actions`            | Actions recorded (fail2ban bans)                     |
| `GET actions/search`     | The same with search and filters                     |
| `GET export`             | A dataset or a report as a file                      |

### Own work and hand blocks

| Method and path                    | Purpose                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------- |
| `POST own-pass`                    | Accept one signed pass (`{ "token" }`); `400 OWN_PASS_REJECTED` with a reason |
| `POST response/blocks`             | Block one address for 24 hours (`{ "address", "reason" }`)                    |
| `POST response/blocks/:id/unblock` | Lift a block                                                                  |

A refused hand block names the never-block rule that stopped it. An alert explained by a pass carries `ownWorkActor`.
See [the runbook](runbooks/own-work-pass.md).

### Parameters

- **`events`**: `q`, `severity` (csv of low, medium, high, critical), `verdict` (csv), `outcome` (csv), `domain` (csv), `source`,
  `kind`, `category` (`threat` or `monitoring-gap`), `from`, `to` (ISO 8601), `sort` (`detectedAt` or `severity`), `order`
  (`desc` default), `page`, `pageSize`.
  Answer: `{ items: [{ id, detectedAt, domain, source, kind, severity, rawSeverity, verdict, outcome, summary, evidence }],
total, page, pageSize, totalPages, facets }`. Facets are `[{ value, count }]`, top 20 each.
- **`alerts/search`**: `q`, `severity` (high, low), `status` (pending, emailed, digesting, digested, stored, email-failed),
  `domain`, `verdict`, `outcome`, `noise` (`exclude` default, `only`, `all`), `acknowledged` (`false` default, `true`, `all`),
  `from`, `to`, `sort` (`createdAt`, `severity`, `lastSeenAt`), `order`, `page`, `pageSize`.
- **`heartbeats/history`**: `q`, `domain`, `state` (active, idle, silenced), `severity`, `from`, `to`, `sort` (`at`, `domain`,
  `severity`), `order`, `page`, `pageSize`.
- **`actions/search`**: `q`, `domain`, `outcome` (SIMULATED, SUCCEEDED, FAILED), `from`, `to`, `order`, `page`, `pageSize`.

### One alert

`GET alerts/:id` answers `404 WATCHDOG_ALERT_NOT_FOUND` when there is none.

```
{ alert,
  evidence: null | { method, path, status, bytesSent, userAgent, referer, logFile, line,
                     matches: [{ category, part, pattern }] },
  guidance: null | { title, meaning, falsePositives, check, escalate },
  context: { windowHours: 24, relatedAlerts, relatedEvents, bans: [{ at, jail }],
             signedInAt, adminAccessAt },
  query: null | { database, statement, matchedPatterns },
  timeline: [{ at, domain, severity, summary, line }],
  logEvidence: { state, reason, collectedAt, truncated, rows } }
```

`query` is filled for a database alert. `timeline` is up to 50 events from the same source in the window, newest first.
`logEvidence` holds the rows saved by [log evidence](configuration.md#log-evidence); `state` is `not-taken` when there are none.
The dashboard does not draw these three yet.

`signedInAt` and `adminAccessAt` are remembered in memory, so only since the last restart.

Alerts may carry `campaign: { family, requests, paths (max 20), sources (max 20), sourceCount, startedAt, lastAt, noise }`.

### Heartbeats

A bare array, one object per domain:

```json
{
  "domain": "nginx",
  "state": "idle",
  "reason": "input-missing:cert",
  "message": "The nginx watcher cannot read its cert file; mount it read-only into the watchdog.",
  "lastHeartbeatAt": "2026-01-01T10:00:00.000Z",
  "lastEventAt": null,
  "lastSeenAt": "2026-01-01T10:00:00.000Z",
  "severity": "medium",
  "intervalSeconds": 30
}
```

## Search syntax (`q`)

Terms are separated by spaces and all must match. `"quoted phrase"` is one term. `field:value` works for `source`, `ip` (same as
source), `kind`, `domain`, `severity`, `verdict`, `status` and `outcome`. A leading `-` negates. At most 200 characters and 10
terms. `domain`, `severity`, `verdict`, `status`, `outcome` match the whole value; the others match a substring, ignoring case.
An unknown field is searched as plain text.

```
ip:192.0.2.7 outcome:served
kind:attack-signature -source:198.51.100.4
```

## Export

`GET export?dataset=events|alerts|actions|history|report&format=csv|json|md|cef|ocsf` plus the dataset's filters. The four
datasets give csv or json; events and alerts also give `cef` and `ocsf` for a SIEM; `report` gives json or md. At most 10,000 rows; the `X-Watchdog-Export-Truncated` header says if it was cut. CSV
cells that a spreadsheet could read as a formula are neutralised, secret-shaped values are redacted, and each export is logged.

## Triage

| Method and path                | Body                                                               | Answer                                          |
| ------------------------------ | ------------------------------------------------------------------ | ----------------------------------------------- |
| `GET alerts/:id/triage`        |                                                                    | `{ notes, snoozedUntil, resolution }`           |
| `POST alerts/:id/notes`        | `{ text }` (1 to 1000 characters)                                  | `{ notes: [{ id, text, authorId, at }] }`       |
| `POST alerts/:id/snooze`       | `{ minutes }` (15 to 10080)                                        | `{ snoozedUntil }`                              |
| `POST alerts/:id/resolve`      | `{ resolution: "false-positive" or "handled", reason }` (1 to 500) | `{ resolution, reason, at }`                    |
| `POST alerts-bulk-ack`         | `{ ids }` (1 to 200)                                               | `{ acknowledged }`                              |
| `GET suppressions`             |                                                                    | `{ items: Suppression[] }`                      |
| `POST suppressions`            | `{ kind, source?, pathPrefix?, reason, days }` (days 1 to 90)      | `Suppression`                                   |
| `POST suppressions/:id/revoke` |                                                                    | `Suppression`                                   |
| `GET false-positives`          |                                                                    | `{ items: [{ kind, pattern, count, lastAt }] }` |

`Suppression` is `{ id, kind, source, pathPrefix, reason, authorId, createdAt, expiresAt, revokedAt, hits }`. A suppression can
never hide a `served`, `server-error` or `unknown` outcome.

## Dashboard and address profile

`GET dashboard?window=24h|7d|30d`:

```
{ window,
  funnel: { attackRequests, refusedAtEdge, reachedApp, served },
  topAttackers: [{ source, requests, outcomes, banned, lastSeenAt }],          // max 10
  families: { names, timeline: [{ bucketStart, counts }] },
  hourOfDay: number[],                                                          // 24 entries, UTC
  needsAttention: [{ id, kind, source, outcome, explanation, lastSeenAt }],     // max 20
  timeToAcknowledge: { medianMinutes, count },
  selfTest: { lastOkAt, lastFailedAt, logToAlertSeconds } }
```

`GET addresses/:ip`:

```
{ address, databaseAvailable,
  location: null | { country, asn, organisation },
  tags,
  firstSeenAt, lastSeenAt, events,
  alertsByKind: [{ value, count }], outcomes: [{ value, count }], bans: [{ at, jail }],
  recent: [{ id, detectedAt, kind, summary, outcome }] }                        // max 20
```

Location comes only from an [offline database file](address-database.md).

## Blocking

| Method and path                    | Body          | Answer                                                                    |
| ---------------------------------- | ------------- | ------------------------------------------------------------------------- |
| `GET response`                     |               | Whether auto-block is on, counts, limits and the state of the host helper |
| `GET response/blocks`              |               | `{ active, history }`                                                     |
| `POST response/settings`           | `{ enabled }` | Turns auto-block on or off                                                |
| `POST response/blocks/:id/unblock` |               | Lifts one block (see below)                                               |

When [account blocking](configuration.md#account-blocking) is connected, unblock first asks your application to free the
accounts and devices, for every block of that address that still holds them. A failed call changes nothing. An ended block can
still be unblocked while it holds accounts (7 days).

## Sensitive name flagging

| Method and path              | Body          | Answer                                                        |
| ---------------------------- | ------------- | ------------------------------------------------------------- |
| `GET row-flagging`           |               | `{ enabled, updatedAt, updatedByUserId }`                     |
| `POST row-flagging/settings` | `{ enabled }` | Saves the switch; the Postgres watcher applies it within 30 s |

Until somebody saves it, the watcher follows `WATCHDOG_POSTGRES_ROW_LEVEL_FLAGGING_ENABLED`.

## AI advice

| Method and path            | Body                                                  | Answer                                            |
| -------------------------- | ----------------------------------------------------- | ------------------------------------------------- |
| `GET ai`                   |                                                       | `{ settings, providers, limits, analyses }`       |
| `POST ai/settings`         | `{ enabled, provider, model }` (`GEMINI` or `OPENAI`) | Like `GET ai`                                     |
| `GET ai/analyses/:alertId` |                                                       | `{ enabled, analysis }`; `analysis` may be `null` |

`limits` is `{ callsLastHour, maxCallsPerHour, maxCallsPerMinute }`. No route runs an analysis: only the watchdog's own timer
and the step before an alert email do.

`POST ai/settings` refusals:

| Code                         | When                                                                     |
| ---------------------------- | ------------------------------------------------------------------------ |
| `400 INVALID_INPUT`          | Unknown provider, or a model id with spaces, `..` or over 128 characters |
| `400 AI_MODEL_UNKNOWN`       | A new model that the provider does not list                              |
| `503 AI_CATALOG_UNAVAILABLE` | A new model, and the provider's model list cannot be read (or no key)    |

The stored model is never checked again, and `enabled: false` always works (an unconfirmed new model is not stored).

## Signals and operations

| Method and path             | Answer                                                                                              |
| --------------------------- | --------------------------------------------------------------------------------------------------- |
| `GET signals?window=`       | `24h`, `7d` or `30d`: decoy hits, leaked keys, traffic pressure, bots, sign-ins, sessions, outbound |
| `GET on-call`               | Watcher state, the open urgent alerts, the last deployment                                          |
| `GET posture?month=YYYY-MM` | The score of a month with every deduction                                                           |
| `GET ops-status`            | The outside check, the known weakness watch and recent deployments                                  |

## Settings routes

The service also has `/watchdog/admin/settings` and `/watchdog/admin/model-roles`. They store switches and AI model choices that
nothing reads yet, and the dashboard does not proxy them.

## Limits

`q` at most 200 characters. `pageSize` 1 to 100 (default 25). `page` 1 to 10,000. Sort fields are allow-listed per route. User
text is never used as a regular expression. Database reads have a time limit.
