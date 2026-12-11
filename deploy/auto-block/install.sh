#!/usr/bin/env bash
# Installs (or updates) auto-block on the host: the `watchdog-block` fail2ban jail and the small root helper that
# fills it. Optional. Idempotent. Nothing is blocked until an admin also turns auto-block on in the dashboard.
#
# Usage: sudo bash deploy/auto-block/install.sh [--check]
#   --check   only verify an installed helper; change nothing.
#
# Before you run it: add your own addresses to ignoreip in your fail2ban configuration, so you cannot lock yourself
# out. When nginx runs in Docker, edit /etc/fail2ban/jail.d/watchdog-block.local afterwards (see the comment there).
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
F2B_SRC="$SRC/../fail2ban"
ETC=/etc/fail2ban
LIB=/usr/local/lib/security-watchdog
OUTBOX=/var/lib/security-watchdog/blocks
STATUS_DIR=/var/lib/security-watchdog/host
IP_DIR=/var/lib/security-watchdog/ip
# The jail reads no log: this file only has to exist, or fail2ban refuses to load the jail.
JAIL_LOG=/var/log/security-watchdog-blocker.log
UNIT=security-watchdog-blocker.service
JAIL=watchdog-block

fail() { echo "FAIL: $*" >&2; exit 1; }

verify() {
  systemctl is-active --quiet "$UNIT" || fail "$UNIT is not running (journalctl -u $UNIT)"
  fail2ban-client status "$JAIL" > /dev/null || fail "the fail2ban jail $JAIL is not running"
  python3 -I -c 'import json, sys
status = json.load(open(sys.argv[1]))
if status["errors"] or not status["jailAvailable"]:
    sys.exit("FAIL: the blocker reports: %s" % status["errors"])' "$STATUS_DIR/blocker.json"
  [ -s "$IP_DIR/crawler-ranges.conf" ] ||
    fail "no $IP_DIR/crawler-ranges.conf, so nothing will be blocked. Run: sudo python3 -I $LIB/update-crawler-ranges.py"
  echo "OK: $UNIT is running, the $JAIL jail is loaded and the crawler list is present"
}

[ "$(id -u)" -eq 0 ] || fail "run as root (sudo)"
if [ "${1:-}" = "--check" ]; then verify; exit 0; fi

for tool in python3 systemctl fail2ban-client; do
  command -v "$tool" > /dev/null || fail "$tool is required"
done
fail2ban-client ping > /dev/null 2>&1 || fail "fail2ban is not running; nothing was changed"

# The unit runs a root-owned copy, so nobody who can write the checkout can run code as root.
install -d -m 0755 -o root -g root "$LIB" "$STATUS_DIR" "$IP_DIR"
install -m 0755 -o root -g root "$SRC/security-watchdog-blocker.py" "$SRC/update-crawler-ranges.py" "$LIB/"
# The watchdog container (uid 1001) writes its block list here; the helper only reads it.
install -d -m 0755 -o 1001 -g 1001 "$OUTBOX"

[ -f "$JAIL_LOG" ] || install -m 0640 /dev/null "$JAIL_LOG"
install -m 0644 "$F2B_SRC/filter.d/$JAIL.conf" "$ETC/filter.d/$JAIL.conf"
# An existing jail file is yours: it is never overwritten.
[ -f "$ETC/jail.d/$JAIL.local" ] || install -m 0644 "$F2B_SRC/jail.d/$JAIL.local.example" "$ETC/jail.d/$JAIL.local"
fail2ban-client -t > /dev/null || fail "fail2ban-client -t failed; check $ETC/jail.d/$JAIL.local"
fail2ban-client reload > /dev/null || fail "fail2ban did not reload"

if ! python3 -I "$LIB/update-crawler-ranges.py"; then
  echo "WARN: the search crawler list could not be fetched. Until it exists, nothing is blocked." >&2
fi
printf '#!/bin/sh\nexec /usr/bin/python3 -I %s/update-crawler-ranges.py\n' "$LIB" > /etc/cron.daily/security-watchdog-crawler-ranges
chmod 0755 /etc/cron.daily/security-watchdog-crawler-ranges

install -m 0644 "$SRC/$UNIT" "/etc/systemd/system/$UNIT"
systemctl daemon-reload
systemctl enable "$UNIT" > /dev/null
systemctl restart "$UNIT"
sleep 7
verify
echo "Now turn auto-block on in the dashboard (Blocks page)."
