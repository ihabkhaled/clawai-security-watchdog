# Install guide

From `git clone` to a dashboard that sees your server. Steps 1 to 3 get it running. Each later step feeds one more watcher; a
watcher without input shows as **idle** with a reason, and nothing breaks.

## Requirements

- A Linux server with Docker and Docker Compose 2.24 or newer (`docker compose version`).
- nginx 1.17.6 or newer in front of your application, for the web detectors.
- About 1 GB of free memory for the three containers, and disk for 90 days of events.
- For the host collector: `python3` and systemd.

Commands below are for Debian or Ubuntu.

**Where settings go:** every `NAME=value` below is a line in the `.env` file next to `docker-compose.yml`. After you change
`.env`, apply it with `docker compose up -d`. A restart alone does not reload it.

## 1. Get the code and set two secrets

```bash
git clone https://github.com/ihabkhaled/clawai-security-watchdog.git
cd clawai-security-watchdog
cp .env.example .env
chmod 600 .env
openssl rand -hex 24    # put it in WATCHDOG_MONGO_PASSWORD
openssl rand -hex 32    # put it in WATCHDOG_ADMIN_TOKEN
```

Also add to `.env` the ssh accounts you really use, so a login by anyone else is reported:

```bash
WATCHDOG_AUTH_ALLOWED_SSH_USERS=deploy,alice
```

## 2. Start

```bash
docker compose up -d --build
docker compose ps                  # all three healthy
docker compose logs watchdog | tail -n 50
```

Three containers start: `watchdog` (the service), `mongo` (its own database) and `dashboard`.

## 3. Open the dashboard

It listens on `127.0.0.1:8080` of the server, on purpose. From your own machine:

```bash
ssh -L 8080:127.0.0.1:8080 you@your-server
```

Open <http://127.0.0.1:8080> and paste `WATCHDOG_ADMIN_TOKEN`. The token is kept for that browser tab only.

If you get "not configured", the token is unset or shorter than 32 characters.

Do not publish port 8080 or 4100 to the internet. If you need remote access without SSH, use a VPN, or an HTTPS reverse proxy with
a second layer of authentication in front.

## 4. nginx log format

The watchdog needs to know what your server answered. The snippets in `deploy/nginx/` add a log format called `watchdog_edge`
(the standard `combined` fields plus request id, timing and a few more) and answer common scanner probes with a 404.

```bash
sudo mkdir -p /etc/nginx/security-watchdog
sudo cp deploy/nginx/*.conf /etc/nginx/security-watchdog/
```

```nginx
http {
    include /etc/nginx/security-watchdog/security-watchdog-http.conf;
    server {
        include /etc/nginx/security-watchdog/security-watchdog-server.conf;
        # ... your existing config
    }
}
```

**Read the server snippet first.** It returns 404 for dot files (except `/.well-known/`), `.php` and similar, backup and key files.
If your application serves any of those, adjust the map or remove the `if` line.

```bash
sudo nginx -t && sudo systemctl reload nginx
```

The compose file mounts `/var/log/nginx` read-only. Another folder: set `HOST_NGINX_LOG_DIR` in `.env`. If nginx runs in a
container, make it write `access.log` and `error.log` as real files in a bind-mounted folder, not to stdout.

Plain `combined` logs also work, with less detail in each alert.

The log files must be readable by group `HOST_LOG_GID` (default `4`, `adm` on Debian and Ubuntu).

## 5. Auth log and your sign-in routes

The host collector (step 6) copies new lines of `/var/log/auth.log` into its own folder, which the watchdog already mounts. So
ssh and sudo are watched once you install it. Until then the log watcher shows **idle** (`input-missing:os-auth`); it reads your
nginx logs all the same.

The log file itself is never mounted: a single-file mount keeps the old file after logrotate replaces it, and the watchdog would
stop seeing sign-ins. Only that one log is copied, with mode `0640` and the group of the original (`adm` on Debian and Ubuntu).

**Another path or group**, for example RHEL, where the log is `/var/log/secure` and only root can read it:

```bash
sudo systemctl edit security-watchdog-collector
```

```ini
[Service]
Environment=SECURITY_WATCHDOG_AUTH_LOG=/var/log/secure
Environment=SECURITY_WATCHDOG_AUTH_LOG_GID=4
```

```bash
sudo systemctl restart security-watchdog-collector
```

`SECURITY_WATCHDOG_AUTH_LOG_GID` is the group that may read the copy; it must equal `HOST_LOG_GID` in `.env` (default `4`). The
collector can only give the file to a group it belongs to, root or `adm`. For any other group, add
`SupplementaryGroups=<name>` to the same drop-in.

No auth log on this host (journal only)? Install `rsyslog` so the file exists, or set `WATCHDOG_OS_AUTH_LOG_PATHS=,` in `.env`
to stop watching it.

Tell the watchdog where your users sign in, so it can spot password guessing. The default is
`/api/v1/auth/login,/api/auth/login,/auth/login,/login`:

```bash
WATCHDOG_LOGIN_PATHS=/api/session,/api/auth/login
```

## 6. Host collector

Containers, open ports, host health and fail2ban are invisible from inside a container. Rather than giving the watchdog the Docker
socket (which is root on your server), a small root service on the host writes read-only snapshots every 15 seconds, and keeps
the copy of the auth log from step 5.

Read `deploy/host-collector/` first, then:

```bash
sudo bash deploy/host-collector/install.sh
sudo bash deploy/host-collector/install.sh --check
```

It writes to `/var/lib/security-watchdog/host`, which the compose file mounts. Run `docker compose up -d` again.
`--check` skips the parts whose program is not installed, for example fail2ban, and says which group can read the auth log copy.

Tell the watchdog which containers are yours, in `.env`. There is no built-in list: while a list is empty, its check is off.

```bash
# Compose service names you expect. Anything else is reported as unknown.
# Include the watchdog's own: watchdog,mongo,dashboard
WATCHDOG_EXTRA_KNOWN_CONTAINERS=web,api,worker,db,watchdog,mongo,dashboard
# Your Compose project names. A container is called <project>-<service>-1, and only these
# prefixes are removed from it. Keep security-watchdog (this stack).
WATCHDOG_CONTAINER_PROJECT_PREFIXES=security-watchdog,myapp
# Services you build yourself: turns on the "runs as root" and "unexpected image" checks.
WATCHDOG_BACKEND_CONTAINERS=web,api,worker
# Their image names (the part after the last /) must start with one of these.
WATCHDOG_EXPECTED_BACKEND_IMAGE_PREFIXES=myapp-
```

Network checks: only ports 22, 80 and 443 are expected to be public. List any others, and the containers that should never
connect out:

```bash
WATCHDOG_NETWORK_EXPECTED_PORTS=22,80,443
WATCHDOG_NETWORK_MONITORED_CONTAINERS=db,worker
```

Troubleshooting: `journalctl -u security-watchdog-collector -n 50`. The dashboard says `host-collector-missing` (no files) or
`host-collector-stale` (files older than 2 minutes).

## 7. fail2ban (optional, recommended)

fail2ban bans noisy addresses by reading your logs, and the watchdog records every ban. Example filters and jails are in
`deploy/fail2ban/`. (Letting the watchdog block confirmed attackers is a separate step: [block attackers](#block-attackers).)

```bash
sudo apt-get install -y fail2ban
sudo cp deploy/fail2ban/filter.d/*.conf /etc/fail2ban/filter.d/
sudo cp deploy/fail2ban/fail2ban.d/watchdog.local /etc/fail2ban/fail2ban.d/
sudo cp deploy/fail2ban/jail.d/watchdog-nginx.local.example    /etc/fail2ban/jail.d/watchdog-nginx.local
sudo cp deploy/fail2ban/jail.d/watchdog-recidive.local.example /etc/fail2ban/jail.d/watchdog-recidive.local
sudo cp deploy/fail2ban/jail.d/watchdog-sshd.local.example     /etc/fail2ban/jail.d/watchdog-sshd.local
```

The two crawler jails (`watchdog-nginx-fakebot`, `watchdog-nginx-crawler-abuse`) are off. Turn them on only after you enable
crawler verification in `deploy/nginx/security-watchdog-http.conf`.

Before you restart it:

- **Add your own address to `ignoreip`**, so you cannot lock yourself out.
- If nginx runs in Docker, change `chain = INPUT` to `chain = DOCKER-USER`.
- Change the sign-in paths in `filter.d/watchdog-nginx-auth.conf` to your application's routes.

```bash
sudo systemctl restart fail2ban && sudo fail2ban-client status
```

## 8. Database monitoring (optional)

The watchdog can watch Postgres, Redis and MongoDB with users that can only read metadata: no tables, no keys, no documents.
Never give it an application or superuser login.

For databases running in containers on this host:

```bash
bash deploy/db-provision/provision.sh --env .env --postgres myapp-db --redis myapp-redis --mongo myapp-mongo --dry-run
bash deploy/db-provision/provision.sh --env .env --postgres myapp-db --redis myapp-redis --mongo myapp-mongo
```

Use your own container names (`--help` for all options). It creates a `watchdog_monitor` user in each and writes
`WATCHDOG_POSTGRES_URL`, `WATCHDOG_REDIS_URL` and `WATCHDOG_MONGO_TARGETS_URL` into `.env`.

The watchdog container must be able to reach them. Connect each database container to the watchdog's network:

```bash
docker network connect security-watchdog_app myapp-db
```

(To make this permanent, add that network to your application's compose file as an external network.)

Then run `docker compose up -d`.

Notes:

- Postgres must use `scram-sha-256` passwords. md5 and cleartext are refused.
- A Redis ACL user lives in memory, so a Redis restart drops it. See below to keep it.
- The script never puts a password on a command line.
- The Redis monitoring user can read every Redis user's password hash (`ACL LIST`) and can empty the failed-login log
  (`ACL LOG RESET`). The watcher needs `ACL LIST` and `ACL LOG`, and Redis cannot narrow them. Use long random Redis
  passwords.
- For a managed database, create the user by hand with the grants shown in the script and set the URL yourself.

### Keep the Redis user across restarts

`deploy/db-provision/redis-monitor-entrypoint.sh` declares the user again every time Redis starts, by password hash, with the
same rights. It is written for the official `redis` image.

Copy it next to your application's compose file (Redis will need it every time it starts):

```bash
cp deploy/db-provision/redis-monitor-entrypoint.sh /path/to/your-app/
```

In that compose file:

```yaml
services:
  redis:
    # Keep your own `command:`. Without one, plain redis-server starts.
    entrypoint: ['/bin/sh', '/usr/local/bin/redis-monitor-entrypoint.sh']
    environment:
      WATCHDOG_DB_MONITOR_PASSWORD: ${WATCHDOG_DB_MONITOR_PASSWORD:-}
    volumes:
      - ./redis-monitor-entrypoint.sh:/usr/local/bin/redis-monitor-entrypoint.sh:ro
```

Add the `WATCHDOG_DB_MONITOR_PASSWORD=...` line from the watchdog's `.env` to the env file your application's compose reads, then
recreate Redis once, at a quiet moment: `docker compose up -d redis`. Recreating drops a network added with
`docker network connect`, so connect it again (or declare it in the compose file).

With no password, or one that is not at least 24 hex characters, Redis starts as before without the user. The same when you
already use an `aclfile`: there, run the provisioning script once and then `ACL SAVE` as a Redis admin.

## 9. Email and webhook

Without either, alerts are only shown on the dashboard. Add what you want to `.env`, then `docker compose up -d`.

Email:

```bash
WATCHDOG_EMAIL_ENABLED=true
WATCHDOG_EMAIL_PROVIDER=smtp
WATCHDOG_EMAIL_FROM=watchdog@example.com
WATCHDOG_EMAIL_TO=you@example.com
WATCHDOG_SMTP_HOST=smtp.example.com
# 465 uses TLS from the start; any other port uses STARTTLS.
# WATCHDOG_SMTP_SECURE=true or false overrides that.
WATCHDOG_SMTP_PORT=587
WATCHDOG_SMTP_USER=...
WATCHDOG_SMTP_PASS=...
```

All of host, user, password, from and to are required.

Webhook (chat or paging tool):

```bash
WATCHDOG_WEBHOOK_URL=https://hooks.example.com/your-endpoint
WATCHDOG_WEBHOOK_SECRET=...     # optional
```

It must be `https` on a public address. The body is JSON with a `text` field. With a secret, each request carries
`x-watchdog-timestamp` and `x-watchdog-signature: sha256=<HMAC-SHA256 of "<timestamp>.<body>">`.

Set `WATCHDOG_PUBLIC_URL` to the address you open the dashboard at, so messages link to it.

## 10. Self-test

Proves the whole chain works: the watchdog sends a harmless bad request through your real nginx, expects a 404, and expects to see
it in the log. If either fails you get an alert that monitoring is broken. Needs step 4. Add to `.env`, then
`docker compose up -d`:

```bash
WATCHDOG_SELF_TEST_URL=https://your-domain.example
```

The watchdog **container** must be able to reach that address. `localhost` and `127.0.0.1` are the container itself, not your
server. Check it:

```bash
docker compose exec watchdog node -e "fetch(process.env.WATCHDOG_SELF_TEST_URL).then((r)=>console.log(r.status)).catch((e)=>console.log(e.cause?.message ?? e.message))"
```

Any number means it is reachable. It runs every hour. A successful run writes `self-test passed` to the log.

## 11. TLS certificates

```bash
WATCHDOG_MONITORED_DOMAINS=your-domain.example,www.your-domain.example
```

## 12. Address database (optional)

Shows the country and network of an attacking address, from a file you download. Nothing is looked up online. See
[address database](docs/address-database.md).

## 13. Check it

1. Dashboard, heartbeats: every watcher you set up is **active**. Idle ones say why.
2. From another machine, send a request that looks like an attack and reads nothing:

   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' 'https://your-domain.example/@fs/etc/passwd'
   ```

   It prints `404`. Within seconds the Events page shows it, refused at the edge, and Alerts lists it under **Refused at edge**.
   A single request for an ordinary scanner path such as `/.env` is refused too, but creates no event on its own: it takes
   several. (With fail2ban on, repeating either gets that address banned.)

3. `docker compose logs watchdog` has no repeating errors.

## Optional extras

All off until you set them up. After a change to `.env`, run `docker compose up -d`.

### Block attackers

Blocks the address behind a confirmed attack for 24 hours, with one-click undo. Needs step 7 (fail2ban).

```bash
sudo bash deploy/auto-block/install.sh
docker compose up -d
```

Then open **Blocks** in the dashboard and turn it on. **Read the [runbook](docs/runbooks/auto-block.md) first**: put your own
address in `ignoreip`, and change one setting if nginx runs in Docker.

### AI advice on alerts

A short second opinion on high alerts: what probably happened and what to check. Your key, your bill.

```bash
WATCHDOG_AI_GEMINI_API_KEY=...      # or WATCHDOG_AI_OPENAI_API_KEY
```

Then open **AI analysis** in the dashboard, choose the provider and model, and turn it on. New high alerts are analysed
automatically; there is no button to run one. At most 3 calls a minute and 30 an hour, fixed in code. There is no spend limit,
so set a budget on your provider account. Secrets are removed before anything is sent, but the alert text does leave your
server. The AI cannot block, change or close anything.

With email on, the alert email and its reminder include the explanation, marked as advice. The email waits at most 10 seconds
for it and then leaves without it. The digest and the webhook do not carry it.

### Decoy addresses

Bait that none of your pages links to. Anyone asking for it is looking for something to break into.

Add to your nginx `server {}` block, next to the snippet from step 4:

```nginx
include /etc/nginx/security-watchdog/security-watchdog-decoys.conf;
```

and tell the watchdog the same paths:

```bash
WATCHDOG_DECOY_LOGIN_PATHS=/administrator/login,/admin-console/login,/sysadmin/login
WATCHDOG_DECOY_FILE_PATHS=/backup/env.txt,/config/secrets.env,/internal/credentials.txt,/backup.env
```

Pick paths your application does not use, and change both places together.

### Accounts and sessions

Your application serves a small feed of sign-ins; the watchdog spots guessed accounts and sessions that moved. See
[the sign-in feed](docs/sign-in-feed.md).

### Looking from outside

With `WATCHDOG_MONITORED_DOMAINS` set (step 11), every 6 hours the watchdog checks the **first** name from outside: open
ports, TLS, security headers, and files that must never be served. List only a host you own.

With `WATCHDOG_SELF_TEST_URL` set (step 10), it also scans your public pages for keys. Choose the pages with
`WATCHDOG_RESPONSE_SCAN_PATHS` (default `/,/robots.txt`).

### Releases and known weaknesses

Have your deploy script append one line per healthy release:

```bash
echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $(git rev-parse HEAD) api web" >> /srv/myapp/deploy/history.log
```

Uncomment the two mounts in `docker-compose.yml` (under the watchdog's volumes), pointing at your files, then:

```bash
WATCHDOG_DEPLOY_HISTORY_PATH=/host/deploy/history.log
# Lets it say whether you run a version that is being probed for. Without it: "unknown".
WATCHDOG_APP_LOCKFILE_PATH=/host/app/package-lock.json
```

### Watch the watchdog from outside

A watchdog that was stopped or silenced cannot tell you. The dashboard serves one answer that is safe to publish,
`/watchdog-check`:

| Answer             | Meaning                                                                        |
| ------------------ | ------------------------------------------------------------------------------ |
| `200 {"ok":true}`  | Every watcher is reporting, the event hash chain verifies and is being written |
| `503 {"ok":false}` | One of those is false, or the service could not find out                       |
| `429`              | Asked too often                                                                |
| `502`, no answer   | The watchdog or your nginx is down                                             |

It never says which watcher or why. To give it a public address, add to your own nginx. In the `http {}` block:

```nginx
limit_req_zone $binary_remote_addr zone=watchdog_check:1m rate=12r/m;
```

and in the `server {}` block of your site:

```nginx
location = /watchdog-check {
    limit_req zone=watchdog_check burst=10 nodelay;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_pass http://127.0.0.1:8080/watchdog-check;
}
```

Only that exact path: never proxy the whole dashboard port this way. If nginx runs in Docker, reach the dashboard container
over a shared network instead of `127.0.0.1`.

Then, at an outside uptime service, add a keyword monitor on `https://your-domain.example/watchdog-check` that alerts when
`"ok":true` is missing, to an address that does not depend on this server.

For the reason behind a `503`, ask on the server:

```bash
docker compose exec watchdog node -e "fetch('http://127.0.0.1:4100/health/heartbeat').then(r=>r.text()).then(console.log)"
```

A watcher that is idle by design (nothing configured) counts as alive. If `reason` is about the hash chain, read
[the runbook](docs/runbooks/broken-hash-chain.md).

## Keep it healthy

- **Update:** `git pull && docker compose up -d --build`. Run `install.sh` again if `deploy/host-collector/` or
  `deploy/auto-block/` changed, and copy the nginx snippets again if they changed.
- **Changed `.env`?** `docker compose up -d`. A restart alone does not reload it.
- **Backups:** events are archived to the `watchdog-archive` volume before they are deleted (90 days). That is on the same disk:
  sync it somewhere else.
- **Dead man's switch:** if the server dies, the watchdog dies with it. Use an outside uptime monitor on your site, and on
  the [watchdog itself](#watch-the-watchdog-from-outside).
- **Remove:** first disconnect every database container you connected in step 8, or the network cannot be deleted:
  `docker network disconnect security-watchdog_app myapp-db`. Then `docker compose down` (add `-v` to delete all data),
  `sudo systemctl disable --now security-watchdog-collector` (and `security-watchdog-blocker`, if installed, plus
  `/etc/cron.daily/security-watchdog-crawler-ranges`), and take the nginx and fail2ban files out.

## Using your own application's logins

By default one shared token protects the admin API. To accept your application's JWTs instead:

```bash
WATCHDOG_AUTH_MODE=jwt
WATCHDOG_JWT_SECRET=...            # HS256 only, at least 32 characters; every token needs an exp
WATCHDOG_JWT_ROLE_CLAIM=role
WATCHDOG_JWT_ADMIN_ROLE=ADMIN
```

See [configuration](docs/configuration.md#admin-authentication). All settings are listed there; if you get too many alerts, see
the [tuning guide](docs/tuning-guide.md).
