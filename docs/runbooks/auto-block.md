# Runbook: automatic blocking

The watchdog can block the address behind a **confirmed** web attack for 24 hours. It is optional and off until you install
the helper and turn it on. Any block can be undone. It never signs anyone out, and AI output never creates a block.

## How it works

1. The watchdog decides, and writes the list of addresses that should be blocked now to one file.
2. A small root service on the host (`security-watchdog-blocker`) reads that file, checks every entry again, and makes the
   fail2ban jail `watchdog-block` match it.

The container gets no root, no Docker socket and no firewall access. The helper treats the file as hostile input.

## What gets blocked

- A request the server **served** (`attack-served`, `success-after-attack`): once is enough.
- A refused attack or a successful probe: only after 3 different hostile requests from that address in 15 minutes.
- A password attack that ended in a sign-in, only with a second sign of attack from the same address (ten typos and then the
  right password is a person).

Only findings from the nginx access log can block. Every other log holds text a user can type.

Never blocked:

- private and reserved addresses, this server's own addresses, and the addresses your `WATCHDOG_MONITORED_DOMAINS` resolve to;
- verified search crawlers. With no crawler list, **nothing** is blocked;
- an address that used your admin API (`WATCHDOG_ADMIN_ROUTE_PREFIXES`) or signed in over ssh in the last 7 days;
- an address you unblocked in the last 7 days.

At most 20 new blocks an hour and 100 at once. The host helper also refuses whoever is connected over ssh right now and
everything in fail2ban's `ignoreip`.

## Install

You need fail2ban ([install step 7](../../INSTALL.md#7-fail2ban-optional-recommended)), nginx access logs the watchdog
reads, and Python 3.

1. Put your own addresses in `ignoreip`, so you cannot lock yourself out.
2. Tell the watchdog your admin routes, if they are not `/api/admin` or `/api/v1/admin`:
   `WATCHDOG_ADMIN_ROUTE_PREFIXES=/admin,/api/internal`
3. Install the helper:

   ```bash
   sudo bash deploy/auto-block/install.sh
   sudo bash deploy/auto-block/install.sh --check
   ```

4. **nginx in Docker?** A ban on the `INPUT` chain does not stop traffic to a container. Edit
   `/etc/fail2ban/jail.d/watchdog-block.local` as its comment says (`chain = DOCKER-USER`), then
   `sudo fail2ban-client reload`.
5. ssh on another port than 22? `sudo systemctl edit security-watchdog-blocker` and set
   `Environment=SECURITY_WATCHDOG_SSH_PORT=<port>`, then restart the service.
6. `docker compose up -d`, so the watchdog mounts the block directory.
7. In the dashboard open **Blocks**. It must say "The server is applying blocks." Then press **Turn on**.

The installer fetches the published address ranges of the large search crawlers into
`/var/lib/security-watchdog/ip/crawler-ranges.conf` and refreshes them daily (`/etc/cron.daily`).

Run the installer again after an update that changes `deploy/auto-block/`. It never overwrites your jail file.

## Undo one block

Dashboard: **Blocks > Unblock**. The address is then protected from automatic blocking for 7 days. With account blocking
connected, its accounts and devices are freed too; if your application cannot be reached, nothing changes and you try again.

If you are the one blocked, connect from another network (or your provider's console) and run:

```bash
sudo fail2ban-client set watchdog-block unbanip <address>
```

Then unblock it in the dashboard too, or the helper puts it back within seconds.

## Switch it off

Dashboard: **Blocks > Turn off**. Existing blocks stay until they end or you unblock them.

Everything off, from the server:

```bash
sudo systemctl disable --now security-watchdog-blocker.service
sudo fail2ban-client stop watchdog-block
```

## Look at it

```bash
sudo fail2ban-client status watchdog-block              # the addresses blocked now
sudo cat /var/lib/security-watchdog/host/blocker.json   # what the helper applied, refused, and its errors
sudo cat /var/lib/security-watchdog/blocks/requests.json
sudo journalctl -u security-watchdog-blocker -n 50
```

## What the Blocks page warns about

| Warning                                   | What to do                                                                                            |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| The blocking helper is not installed      | Run the install commands above.                                                                       |
| The blocking helper has stopped reporting | `sudo systemctl restart security-watchdog-blocker`, then read its journal.                            |
| The fail2ban jail is missing              | Run the installer again.                                                                              |
| The blocking helper reports errors        | Read `errors` in `blocker.json`.                                                                      |
| The block list cannot be written          | `/var/lib/security-watchdog/blocks` must be owned by uid 1001.                                        |
| Recent admin requests have not been read  | The watchdog cannot read the nginx access log. Nothing is blocked until it can; it retries by itself. |

## Why an address was not blocked

**Block history** lists each confirmed attack that was not blocked, with the reason.

## Check your site refuses known attacks

`tools/attack-replay.mjs` sends recorded attack shapes to a **local** copy of your site and says whether each was refused.
It only talks to this machine, and no flag changes that:

```bash
node tools/attack-replay.mjs --target=http://127.0.0.1:3000
```
