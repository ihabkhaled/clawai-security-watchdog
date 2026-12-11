#!/usr/bin/env bash
# Installs (or updates) the Security Watchdog host collector. Idempotent: run it again after an update.
# Usage: sudo bash deploy/host-collector/install.sh [--check]
#   --check   only verify an installed collector (service active, fresh files); change nothing.
set -euo pipefail

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LIB=/usr/local/lib/security-watchdog
OUT=/var/lib/security-watchdog/host
SCRIPT=security-watchdog-collector.py
UNIT=security-watchdog-collector.service

# `ss` lives in /usr/sbin, which is not on every user's PATH.
have() { command -v "$1" > /dev/null || [ -x "/usr/sbin/$1" ] || [ -x "/sbin/$1" ]; }

# The tool a snapshot file needs; empty when it needs none.
tool_for() {
  case "$1" in
    docker.json) echo docker ;;
    network.json) echo ss ;;
    fail2ban.json) echo fail2ban-client ;;
  esac
}

# A setting from the unit, including drop-ins (`systemctl edit`).
unit_env() { systemctl show -p Environment --value "$UNIT" 2> /dev/null | tr ' ' '\n' | sed -n "s/^$1=//p" | tail -n 1; }

verify() {
  systemctl is-active --quiet "$UNIT" || { echo "FAIL: $UNIT is not active" >&2; return 1; }
  local file age tool auth gid mode bad=0 files="docker.json network.json fail2ban.json host.json collector.json"
  # The sign-in log copy exists only where the host has the log. The watchdog container reads it by group.
  auth="$(unit_env SECURITY_WATCHDOG_AUTH_LOG)"
  auth="${auth:-/var/log/auth.log}"
  if [ -f "$auth" ]; then
    files="$files auth.log"
    gid="$(unit_env SECURITY_WATCHDOG_AUTH_LOG_GID)"
    gid="${gid:-$(stat -c %g "$auth")}"
    if [ -f "$OUT/auth.log" ]; then
      mode="$(stat -c '%a %g' "$OUT/auth.log")"
      if [ "$mode" != "640 $gid" ]; then
        echo "FAIL: $OUT/auth.log has mode and group id '$mode', expected '640 $gid'" >&2; bad=1
      fi
    fi
    echo "auth.log copy of $auth: readable by group id $gid (the watchdog needs HOST_LOG_GID=$gid, default 4)"
    if [ "$gid" = "0" ]; then echo "WARN: only root can read it; see INSTALL.md step 5" >&2; fi
  else
    echo "skipped: auth.log ($auth does not exist; see INSTALL.md step 5)"
  fi
  for file in $files; do
    tool="$(tool_for "$file")"
    if [ -n "$tool" ] && ! have "$tool"; then echo "skipped: $file ($tool is not installed)"; continue; fi
    if [ ! -f "$OUT/$file" ]; then echo "FAIL: $OUT/$file missing" >&2; bad=1; continue; fi
    age=$(( $(date +%s) - $(stat -c %Y "$OUT/$file") ))
    if [ "$age" -gt 120 ]; then echo "FAIL: $file is ${age}s old" >&2; bad=1; fi
  done
  if [ -f "$OUT/collector-error.json" ]; then
    echo "FAIL: collector-error.json present:" >&2
    cat "$OUT/collector-error.json" >&2
    bad=1
  fi
  if [ -f "$OUT/collector.json" ]; then
    echo "failed parts: $(python3 -I -c 'import json,sys;print(json.load(open(sys.argv[1]))["errors"] or "none")' "$OUT/collector.json")"
  fi
  [ "$bad" -eq 0 ] && echo "OK: collector is writing fresh snapshots to $OUT"
  return "$bad"
}

if [ "${1:-}" = "--check" ]; then verify; exit $?; fi

[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo)" >&2; exit 1; }
command -v python3 > /dev/null || { echo "python3 is required" >&2; exit 1; }
command -v systemctl > /dev/null || { echo "systemd is required" >&2; exit 1; }
for tool in docker ss fail2ban-client; do
  have "$tool" || echo "WARN: $tool not found; that part of the snapshot will be missing" >&2
done

# The unit runs a root-owned copy, so nobody who can write the checkout can run code as root.
install -d -m 0755 -o root -g root "$LIB"
install -m 0755 -o root -g root "$SRC/$SCRIPT" "$LIB/$SCRIPT"
# 0755: the watchdog container (uid 1001) reads it through a read-only mount. The JSON files are 0644 and hold no
# secrets; the copy of auth.log is 0640, readable by root and one group only.
install -d -m 0755 -o root -g root "$OUT"
install -m 0644 "$SRC/$UNIT" "/etc/systemd/system/$UNIT"
# systemd refuses to start a unit that names a group the host does not have.
if ! getent group adm > /dev/null; then
  sed -i '/^SupplementaryGroups=/d' "/etc/systemd/system/$UNIT"
  echo "WARN: this host has no group adm; see INSTALL.md step 5 to give the auth log copy a group" >&2
fi
systemctl daemon-reload
systemctl enable "$UNIT" > /dev/null
systemctl restart "$UNIT"
echo "installed $UNIT; waiting for the first snapshot..."
for _ in $(seq 1 20); do
  if [ -f "$OUT/collector.json" ]; then break; fi
  sleep 1
done
sleep 2
verify
