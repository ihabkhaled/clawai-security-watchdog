# Install guide

From `git clone` to a dashboard that sees your server. Steps 1 to 3 get it running. Each later step feeds one more watcher; a
watcher without input shows as **idle** with a reason, and nothing breaks.

## Requirements

- A Linux server with Docker and Docker Compose v2.
- nginx 1.17.6 or newer in front of your application, for the web detectors.
- About 1 GB of free memory for the three containers, and disk for 90 days of events.
- For the host collector: `python3` and systemd.

Commands below are for Debian or Ubuntu.

Docker Desktop on Windows is not enough: new lines in a log file mounted from Windows are not seen. A Linux host bind mount has
not been tested yet, so do the check in step 13.

## 1. Get the code and set two secrets

```bash
git clone https://github.com/ihabkhaled/clawai-security-watchdog.git
cd clawai-security-watchdog
cp .env.example .env
chmod 600 .env
openssl rand -hex 24    # put it in WATCHDOG_MONGO_PASSWORD
openssl rand -hex 32    # put it in WATCHDOG_ADMIN_TOKEN
```

Also set the ssh accounts you really use, so a login by anyone else is reported:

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

## 5. Auth log

Mounted from `/var/log/auth.log`. Set `HOST_AUTH_LOG=/var/log/secure` on RHEL-like systems, or `/dev/null` if the host has none.

It is a single-file mount: after logrotate replaces the file, the container still sees the old one. Restart it from logrotate, for
example in `/etc/logrotate.d/rsyslog`, inside `postrotate`:

```bash
cd /path/to/clawai-security-watchdog && docker compose restart watchdog
```

## 6. Host collector

Containers, open ports, host health and fail2ban are invisible from inside a container. Rather than giving the watchdog the Docker
socket (which is root on your server), a small root service on the host writes read-only snapshots every 15 seconds.

Read `deploy/host-collector/` first, then:

```bash
sudo bash deploy/host-collector/install.sh
sudo bash deploy/host-collector/install.sh --check
```

It writes to `/var/lib/security-watchdog/host`, which the compose file mounts. Run `docker compose up -d` again.

Tell the watchdog which containers are yours. There is no built-in list: while a list is empty, its check is off.

```bash
# Compose service names you expect. Anything else is reported as unknown.
# Include the watchdog's own: watchdog,mongo,dashboard
WATCHDOG_EXTRA_KNOWN_CONTAINERS=web,api,worker,db,watchdog,mongo,dashboard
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

The watchdog never bans. fail2ban does, and the watchdog records it. Example filters and jails are in `deploy/fail2ban/`.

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

Then `docker compose up -d watchdog`.

Notes:

- Postgres must use `scram-sha-256` passwords. md5 and cleartext are refused.
- A Redis ACL user disappears when Redis restarts, unless you use an `aclfile`. Run the script again.
- For a managed database, create the user by hand with the grants shown in the script and set the URL yourself.

## 9. Email and webhook

Without either, alerts are only shown on the dashboard.

Email:

```bash
WATCHDOG_EMAIL_ENABLED=true
WATCHDOG_EMAIL_PROVIDER=smtp
WATCHDOG_EMAIL_FROM=watchdog@example.com
WATCHDOG_EMAIL_TO=you@example.com
WATCHDOG_SMTP_HOST=smtp.example.com
# 465 uses TLS from the start; any other port uses STARTTLS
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
it in the log. If either fails you get an alert that monitoring is broken. Needs step 4.

```bash
WATCHDOG_SELF_TEST_URL=https://your-domain.example
```

It runs every hour. A successful run writes `self-test passed` to the log.

## 11. TLS certificates

```bash
WATCHDOG_MONITORED_DOMAINS=your-domain.example,www.your-domain.example
```

## 12. Address database (optional)

Shows the country and network of an attacking address, from a file you download. Nothing is looked up online. See
[address database](docs/address-database.md).

## 13. Check it

1. Dashboard, heartbeats: every watcher you set up is **active**. Idle ones say why.
2. From another machine, request a file that should not exist: `curl -s -o /dev/null -w '%{http_code}\n' https://your-domain.example/.env`.
   Within seconds the Events page shows it, refused. (With fail2ban on, repeating it gets that address banned.)
3. `docker compose logs watchdog` has no repeating errors.

## Keep it healthy

- **Update:** `git pull && docker compose up -d --build`. Run `install.sh` again if `deploy/host-collector/` changed, and copy the
  nginx snippets again if they changed.
- **Changed `.env`?** `docker compose up -d`. A restart alone does not reload it.
- **Backups:** events are archived to the `watchdog-archive` volume before they are deleted (90 days). That is on the same disk:
  sync it somewhere else.
- **Dead man's switch:** if the server dies, the watchdog dies with it. Use an outside uptime monitor on your site.
- **Remove:** `docker compose down` (add `-v` to delete all data), `sudo systemctl disable --now security-watchdog-collector`, and
  take the nginx and fail2ban files out.

## Using your own application's logins

By default one shared token protects the admin API. To accept your application's JWTs instead:

```bash
WATCHDOG_AUTH_MODE=jwt
WATCHDOG_JWT_SECRET=...            # HS256 only
WATCHDOG_JWT_ROLE_CLAIM=role
WATCHDOG_JWT_ADMIN_ROLE=ADMIN
```

See [configuration](docs/configuration.md#admin-authentication). All settings are listed there; if you get too many alerts, see
the [tuning guide](docs/tuning-guide.md).
