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

verify() {
  systemctl is-active --quiet "$UNIT" || { echo "FAIL: $UNIT is not active" >&2; return 1; }
  local file age tool bad=0
  for file in docker.json network.json fail2ban.json host.json collector.json; do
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
# 0755: the watchdog container (uid 1001) reads it through a read-only mount. Files hold no secrets.
install -d -m 0755 -o root -g root "$OUT"
install -m 0644 "$SRC/$UNIT" "/etc/systemd/system/$UNIT"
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
