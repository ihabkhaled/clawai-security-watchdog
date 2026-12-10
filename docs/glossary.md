# Glossary

The words Security Watchdog uses, one meaning each.

An **event** is one thing a watcher saw. An **alert** is what you are told about: one or more identical events folded together.

| Term              | What it means                                                                                  | Possible values                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Watcher           | One module that reads one kind of input (logs, containers, a database, certificates, ...)       | `log`, `nginx`, `network`, `container`, `host`, `fail2ban`, `db-postgres`, `db-redis-mongo`, `cert-vuln`, `mcp` |
| Kind              | The name of what was detected. Every kind is explained in the [detector catalog](../src/catalog/detector-catalog.md) | for example `attack-signature`, `probe-succeeded`                                          |
| Severity (stored) | How sure the detector is, saved on each event. `info` never becomes an alert                    | `info`, `suspicious`, `confirmed-threat`                                                         |
| Severity class    | The four-level grade the dashboard shows for an event. Worked out from the stored severity, the kind and the outcome; not saved | `low`, `medium`, `high`, `critical`                          |
| Alert severity    | Decides how you are told. `high` sends a message at once. `low` waits for the digest            | `high` (from `confirmed-threat`), `low` (from `suspicious`)                                      |
| Verdict           | What the event means. Worked out from the kind                                                  | `incident` (it worked), `attack` (hostile, no sign it worked), `posture` (weak setup), `operational`, `activity` |
| Category          | Whether an alert is about a danger or about the watchdog not being able to see                  | `threat`, `monitoring-gap`                                                                       |
| Outcome           | What your server answered to a hostile web request, read from the access log                    | `refused-at-edge`, `rate-limited`, `refused`, `not-found`, `redirected`, `served`, `server-error`, `unknown` |
| Delivery status   | Whether a message about the alert left the building                                             | `pending`, `emailed`, `digesting`, `digested`, `stored` (nothing sent), `email-failed`           |
| Acknowledged      | Someone said "I have seen this". If it happens again, the alert opens again                     | yes, no                                                                                          |
| Occurrence        | One event folded into an alert. The alert counts them, and counts them per outcome              | a number from 1                                                                                  |
| Campaign          | One attack run shown as one alert                                                               | see below                                                                                        |
| Noise             | A campaign in which every request was refused at the edge. Hidden from the main list, never closed | yes, no                                                                                       |
| Edge              | Your reverse proxy (nginx). "Refused at the edge" means nginx said no and the application never saw the request | |
| Idle watcher      | A watcher that is running but has no input, by design or because setup is missing. It says why  |                                                                                                  |
| Silenced watcher  | A watcher that stopped reporting                                                                |                                                                                                  |

## Campaigns

A campaign groups `suspicious` requests of one attack family that got nothing back, from the same address or on the same path (a
known probe family joins across both), with no quiet gap longer than `WATCHDOG_CAMPAIGN_WINDOW_MINUTES` (default 10). A served,
failed or unknown request, or a confirmed threat, is never grouped.

## Things that are easy to mix up

- **Three severities.** The stored one is the detector's. The severity class is what you filter by. The alert severity only
  decides "message now" or "digest later".
- **`unknown` is not safe.** It means the status could not be read.
- **"Low" does not mean "nothing happened".** Read the outcome.
- **"Category" in an attack's details** (for example `sqli`, `xss`) names which attack text matched. It is not the alert
  category in the table.

What to do with an alert: [alert triage runbook](runbooks/alert-triage.md).
