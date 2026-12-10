# Runbook: an attack was served

An attack request got content back from your server (`attack-served`, `probe-succeeded`, or any served request that turned out
to return data). Contain it, find what left, rotate what it exposed, prove it is closed.

Not sure it was really served? Start with the [alert triage runbook](alert-triage.md).

`192.0.2.7` and `<path>` stand for the real address and path from your alert. Never paste a secret into a ticket, a chat or a
repository.

## 1. Save the evidence first

Logs rotate. Copy them before you change anything.

```bash
D=~/incident-$(date -u +%Y%m%dT%H%M%SZ); mkdir -m 700 "$D"
sudo zgrep -h '^192\.0\.2\.7 ' /var/log/nginx/access.log* > "$D/requests.log"
sudo grep -F '192.0.2.7' /var/log/fail2ban.log > "$D/fail2ban.log"
```

Also export the alert and its events from the dashboard (Export JSON).

## 2. Contain

**Block the address**, with fail2ban or your firewall:

```bash
sudo fail2ban-client set <jail> banip 192.0.2.7
```

A ban stops one address. If the path still answers, anyone else can fetch it. Close the path too: fix the route or the proxy
rule and deploy. If the fix will take too long, stop the service that serves the file.

Leave the watchdog and your databases running.

## 3. Find out what was returned

1. Read every request from the address, not only the one in the alert:

   ```bash
   grep -E '" 2[0-9]{2} ' "$D/requests.log"          # everything that got content
   ```

2. Look for other addresses that fetched the same path:

   ```bash
   sudo zgrep -hF '<path>' /var/log/nginx/access.log*
   ```

3. Compare the bytes sent with the size of the file, and with the size of the site's normal page. A normal page returned for an
   unknown address is not a leak.
4. Repeat the request against a **test** copy of the same release, never against production:

   ```bash
   curl -s --path-as-is -o body.txt -w '%{http_code} %{size_download}\n' 'https://<test-host>/<path>'
   ```

5. Read the log of the service that answered around that time.

If you cannot prove what was returned, assume the real file was returned.

## 4. Rotate, according to the file

If one file could be read this way, ask what else the same hole could read. Rotate for the worst case it allows.

| What was returned                      | What it exposes                                        | Rotate                                                                  |
| -------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| `.env` or any `.env*` copy             | Every secret in it                                     | All of it                                                               |
| `/proc/self/environ` of a service      | Every environment variable of that service             | All of them                                                             |
| `/etc/passwd`                          | Account names, no passwords. It proves files can be read | Nothing for this file. Check what else was requested                  |
| `/etc/shadow`                          | Password hashes, and the reader had root               | Treat the server as taken over: rotate everything and rebuild the host  |
| A TLS private key                      | The identity of your site or of internal traffic       | Revoke and reissue the certificate                                      |
| `.git/`                                | Source, history and anything ever committed            | Any token found there                                                   |
| A database dump or backup              | The data in it, including user data                    | Database passwords and every key stored in the data. Users may need telling |
| An SSH private key                     | Login to wherever that key is accepted                 | Remove its public half from every `authorized_keys` and make a new key  |

Order:

1. **Signing secrets first** (JWT secrets, service tokens): they let an attacker pose as a user or a service. If one of them is
   also `WATCHDOG_JWT_SECRET` or `WATCHDOG_ADMIN_TOKEN`, change it for the watchdog too.
2. Keys that spend money or send mail. Revoke at the provider, then set new ones.
3. Database passwords, including the watchdog's own (`WATCHDOG_MONGO_URI`) and its read-only monitoring users.
4. Encryption keys: do not just replace them. A new value makes stored data unreadable. Revoke what they protect first, then plan
   a re-encryption.
5. Administrator passwords.
6. TLS keys.

Containers read their environment when they are created. After editing `.env`, recreate them (`docker compose up -d`), a restart
is not enough.

## 5. Confirm it is closed

Do all of these. One green check is not enough.

1. On a test copy of the fixed release, the same request no longer returns the file.
2. On production, one request for the same path shows a refusal.
3. The log shows no new `2xx` for that path.
4. The old secrets no longer work, and every service is healthy.
5. The watchdog is still watching: every watcher on the heartbeats page reports.
6. Acknowledge the alert only now.

## 6. Write it down

- When it started, when the alert arrived, when it was contained.
- The path requested, the status and the bytes returned.
- What was in the response, and how you know.
- Which secrets were rotated, which were not, and why.
- The root cause and the fix.
- Whether user data was exposed, and who has to be told.
- The test or rule added so it cannot come back.
