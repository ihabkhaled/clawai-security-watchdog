# The sign-in feed

Optional. Your logs show addresses, not accounts. If your application serves this one endpoint, the watchdog can also see:

| It finds                                          | When                                                           | Severity         |
| ------------------------------------------------- | -------------------------------------------------------------- | ---------------- |
| Many failed sign-ins for one account              | 10 in 15 minutes, from any number of addresses                 | suspicious       |
| A sign-in that worked after those failures        | the next success                                               | confirmed threat |
| A session used from another browser **and** place | a refresh whose program and address (or country) both differ   | confirmed threat |
| A session used from another browser, or country   | a refresh with one of the two                                  | suspicious       |
| A session used from another address only          | recorded on the Signals page, no alert (phones change address) | none             |

Without it, those checks are off and the Signals page says so.

## Turn it on

In `.env`, then `docker compose up -d`:

```bash
WATCHDOG_AUTH_ACTIVITY_URL=https://app.example.com/internal/auth-activity
# openssl rand -hex 32, and give your application the same value
WATCHDOG_AUTH_ACTIVITY_TOKEN=
```

## The contract

The watchdog calls your URL every 30 seconds:

```
GET <WATCHDOG_AUTH_ACTIVITY_URL>?after=<seq>
Authorization: Service <WATCHDOG_AUTH_ACTIVITY_TOKEN>
```

Compare the token in constant time, refuse everything else, and do not expose the endpoint to the internet. Redirects are
not followed, and the answer must arrive within 10 seconds.

Answer with JSON:

```json
{
  "head": 1042,
  "entries": [
    {
      "seq": 1041,
      "at": "2026-01-15T09:30:00.000Z",
      "type": "sign-in-failed",
      "accountKey": "9f2c1b7e",
      "account": "a***@example.com",
      "sessionId": null,
      "client": "web",
      "ipAddress": "198.51.100.7",
      "countryCode": "NL",
      "userAgent": "Mozilla/5.0",
      "os": "Linux",
      "browser": "Firefox",
      "start": null
    },
    {
      "seq": 1042,
      "at": "2026-01-15T09:31:00.000Z",
      "type": "session-refresh",
      "accountKey": "9f2c1b7e",
      "account": "a***@example.com",
      "sessionId": "4d0e",
      "client": "web",
      "ipAddress": "203.0.113.20",
      "countryCode": "BR",
      "userAgent": "curl/8.0",
      "os": null,
      "browser": null,
      "start": {
        "ipAddress": "198.51.100.7",
        "countryCode": "NL",
        "userAgent": "Mozilla/5.0",
        "os": "Linux",
        "browser": "Firefox"
      }
    }
  ]
}
```

| Field        | Required | Meaning                                                                                     |
| ------------ | -------- | ------------------------------------------------------------------------------------------- |
| `head`       | yes      | The newest `seq` you hold. Lower than `after` means you started again; so will it           |
| `seq`        | yes      | A number that only grows. Return entries with `seq > after`, oldest first, a page at a time |
| `at`         | yes      | ISO time                                                                                    |
| `type`       | yes      | `sign-in-ok`, `sign-in-failed` or `session-refresh`                                         |
| `accountKey` | yes      | A keyed hash of what was typed at sign-in. Groups an account without sending the address    |
| `account`    | no       | The same, masked, for a person to read                                                      |
| `sessionId`  | refresh  | An identifier of the login, **not** the token                                               |
| `start`      | no       | A refresh only: where that login first came from                                            |
| the rest     | no       | `null` when you do not know. `countryCode` comes from your application                      |

An entry that misses a required field is ignored.

**Never put a password, a token or a cookie in the feed.**

## When it breaks

The Signals page shows the last good read and the error. If a feed that used to work stays unreadable for 15 minutes, you get
a monitoring-gap alert. Sign-ins and sessions are kept for 31 days.
