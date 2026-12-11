# Runbook: I got an alert. Did the attack succeed?

Decide, in a few minutes, whether an alert about a web request worked, and what to do next.

Words used here are defined in the [glossary](../glossary.md). What each alert kind means is in the
[detector catalog](../../src/catalog/detector-catalog.md).

## The short path

1. Read the **outcome**.
2. Read the **status** and the **bytes sent**.
3. Check the **related events** from the same address.
4. Check the **ban**.
5. Follow your branch below.

## 1. Read the outcome

The outcome is on the alert and in the message you got. Scans where everything was refused at the edge are not in the main alert
list; look in the "Refused at edge" view. An alert can fold many requests, so open the details and read the count per outcome.
One `served` among forty refusals is the one that matters.

| Outcome             | Did the attacker get content?        | Go to                                     |
| ------------------- | ------------------------------------ | ----------------------------------------- |
| Refused at the edge | No. nginx said no                    | [Nothing came back](#a-nothing-came-back) |
| Rate-limited        | No                                   | [Nothing came back](#a-nothing-came-back) |
| Refused             | No                                   | [Nothing came back](#a-nothing-came-back) |
| Not found           | No                                   | [Nothing came back](#a-nothing-came-back) |
| Redirected          | No. The target is not logged         | [Nothing came back](#a-nothing-came-back) |
| Served              | **Yes, something was returned**      | [Served](#b-served)                       |
| Server error        | Unclear. The request broke something | [Server error](#c-server-error)           |
| Unknown             | Unclear. Never read it as safe       | [Unknown](#d-unknown)                     |

No outcome on the alert? It is not about a web request (database, container, host and MCP alerts have none). Use the detector
catalog's "What to check" for its kind.

## 2. Read the status and the bytes sent

Open the alert details. You see the method, path, status, bytes sent, user agent, referer and the raw log line.

- `404` with a very small body (about 150 bytes) is nginx's own refusal page.
- `200` or `206` means content left the server. The byte count says how much.
- A page that answers every address with the same normal page also returns `200`. The byte count then equals that page's size.
  You still have to prove it.

## 3. Check the related events

The details show how many other alerts and events came from the same address in the last 24 hours. To see them, search
`ip:192.0.2.7` (use the real address) on the Events page.

Look for:

- any request from this address with outcome `served`, `server-error` or `unknown`;
- a `probe-succeeded` or `credential-attack-succeeded` alert;
- the details saying the address had signed in, or reached an admin route, before this request.

If any of these is true, treat the whole thing as [Served](#b-served), whatever the first alert said.

## 4. Check the ban

The details list the bans fail2ban recorded for the address. To check on the server (jail names are yours):

```bash
sudo fail2ban-client status <jail>                   # "Banned IP list"
sudo grep -F '192.0.2.7' /var/log/fail2ban.log       # every Found / Ban / Unban line
```

No ban does not mean the attack worked: fail2ban needs several matching lines, and not every attack matches its filters.
If [auto-block](auto-block.md) is on, the **Blocks** page says whether the watchdog blocked the address, or why not.

## 5. What to do

### A. Nothing came back

1. Do steps 3 and 4.
2. If nothing else from the address succeeded, **acknowledge** the alert. No other action. An acknowledged or resolved alert
   comes back, and notifies again, if the activity happens again.
3. If the same address keeps coming back and is not banned, you may ban it by hand:
   `sudo fail2ban-client set <jail> banip 192.0.2.7`.

### B. Served

1. For `attack-served` or `probe-succeeded`: go to the [served-attack runbook](served-attack.md) now.
2. For SQL-injection or XSS text on an application route (severity Medium): a `200` is not proof. A search page answers `200` to
   any text. Find the route, compare the byte count with a normal request to the same route, and try the request on a **test**
   copy, never on production. If the answer held data it should not, go to the served-attack runbook.

### C. Server error

The request made something fail. An injection that causes a `500` can be close to working.

1. Find the service that owns the path.
2. Read its log around the alert time.
3. Reproduce it on a test copy and fix it. If the log shows data was read or changed, go to the served-attack runbook.

### D. Unknown

The status could not be read from the log line.

1. Read the raw line in the alert details, then find it in your nginx log: `sudo zgrep -h '^192\.0\.2\.7 ' /var/log/nginx/access.log*`.
2. If you can read the status there, follow the matching branch.
3. If you cannot, follow [Served](#b-served).

## Worked example

Four requests from `192.0.2.7` in a few seconds:

```
GET /@fs/etc/passwd
GET /@fs/etc/passwd?raw
GET /@fs/etc/passwd?import&raw??
GET /@fs/etc/passwd?raw??
```

They arrive as one campaign alert in the "Refused at edge" view:

```
Path-traversal scan from 192.0.2.7: 4 requests in 5 seconds, all refused at the edge. Nothing was served.
```

1. **Outcome:** Refused at the edge.
2. **Status and bytes:** `404`, a few hundred bytes at most. That is an error page, not a password file.
3. **Related events:** every request was refused, and the address never signed in.
4. **Ban:** confirm it in the details or with `fail2ban-client`.
5. **Action:** branch A. Acknowledge. Nothing was read.

The same lines with status `200` would be a different story: kind `attack-served`, severity Critical, verdict Incident, and a
message at once with `ATTACK SERVED` in the subject. That goes straight to the [served-attack runbook](served-attack.md).
