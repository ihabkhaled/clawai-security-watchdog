#!/bin/sh
# Keeps the watchdog's read-only Redis user across restarts.
#
# A Redis without an ACL file loses every user made with ACL SETUSER when it restarts, and the
# watchdog's Redis watcher is blind until provision.sh is run again. Make this script the entrypoint
# of your Redis container (official redis image) and the user is declared again on every start, by
# password hash, with the rights provision.sh gives it and no key access. Setup: INSTALL.md step 8.
#
# It must never stop Redis from starting: with no password, a bad password, or a Redis that already
# manages this user (an aclfile, or redis.conf) it adds nothing. Your other settings are untouched.

# Compose drops the image's default command when you set an entrypoint.
[ "$#" -gt 0 ] || set -- redis-server
# The official entrypoint's shorthand: options or a config file alone mean redis-server.
case "$1" in
  -* | *.conf) set -- redis-server "$@" ;;
esac

# Redis exits when users come from both an ACL file and its settings, or one user is declared twice.
manages_users() {
  for arg in "$@"; do
    case "$arg" in
      --aclfile | watchdog_monitor) return 0 ;;
      *.conf)
        if [ -f "$arg" ] && grep -Eiq '^[[:space:]]*(aclfile[[:space:]]+("[^"]|[^"[:space:]])|user[[:space:]]+watchdog_monitor([[:space:]]|$))' "$arg"; then
          return 0
        fi
        ;;
    esac
  done
  return 1
}

if [ "$1" = redis-server ] && [ -n "${WATCHDOG_DB_MONITOR_PASSWORD:-}" ]; then
  if manages_users "$@"; then
    echo 'redis-monitor-entrypoint: this Redis already manages its users; no monitoring user added' >&2
  elif printf '%s' "$WATCHDOG_DB_MONITOR_PASSWORD" | grep -Eqx '[0-9a-fA-F]{24,}'; then
    digest=$(printf '%s' "$WATCHDOG_DB_MONITOR_PASSWORD" | sha256sum | cut -d ' ' -f 1)
    if [ "${#digest}" -eq 64 ]; then
      set -- "$@" --user watchdog_monitor on "#$digest" -@all +ping +info '+client|list' '+acl|list' '+acl|log'
    fi
  else
    echo 'redis-monitor-entrypoint: WATCHDOG_DB_MONITOR_PASSWORD is not 24+ hex characters; no monitoring user' >&2
  fi
fi
unset WATCHDOG_DB_MONITOR_PASSWORD
exec docker-entrypoint.sh "$@"
