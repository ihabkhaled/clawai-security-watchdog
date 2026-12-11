#!/usr/bin/env bash
# =============================================================================
# Security Watchdog: provision read-only DATABASE MONITORING identities
# =============================================================================
# One password, least-privilege identities, created on database containers that are RUNNING:
#
#   Postgres  role  watchdog_monitor  LOGIN + pg_monitor + CONNECT + SELECT pg_hba_file_rules
#   Redis     ACL   watchdog_monitor  +ping +info +client|list +acl|list +acl|log, NO key pattern
#   Mongo     user  watchdog_monitor  clusterMonitor + watchdogUserViewer (view users), no collection access
#
# and then writes what the watchdog reads into your .env:
#
#   WATCHDOG_DB_MONITOR_PASSWORD   generated ONCE if missing, never overwritten
#   WATCHDOG_POSTGRES_URL          comma-separated postgres:// URLs, one per instance
#   WATCHDOG_REDIS_URL             redis://watchdog_monitor:<password>@<host>:6379
#   WATCHDOG_MONGO_TARGETS_URL     comma-separated mongodb:// URLs
#
# Name your containers. Add =HOST when the watchdog reaches one under another host name
# (default: the container name). The watchdog container must be on a network that reaches it.
#
# Usage:
#   bash deploy/db-provision/provision.sh --env .env --postgres myapp-db --redis myapp-redis --mongo myapp-mongo
#   bash deploy/db-provision/provision.sh --env .env --postgres myapp-db=db.internal   # repeatable
#   options: --dry-run         report, change nothing
#            --refresh-urls    rewrite the URL keys
#            --no-env-write    apply to the databases only
#
# Container expectations: official images (POSTGRES_USER/POSTGRES_DB, REDIS_PASSWORD if the server
# needs one, MONGO_INITDB_ROOT_USERNAME/PASSWORD).
#
# Passwords never go on a command line (every local user can read those with `ps`): they travel
# on stdin, or as an environment variable that `docker exec -e NAME` copies without its value.
#
# What the Redis user can still do (the watcher needs both commands, and Redis cannot narrow them):
# ACL LIST shows every user's password HASH, so every Redis password must be long and random; and
# +acl|log also allows ACL LOG RESET, which empties the failed-login log.
#
# Idempotent: safe to re-run. A Redis ACL user lives in memory unless Redis has an aclfile: this
# script makes it on the running server. To get it back after every restart, make
# redis-monitor-entrypoint.sh (next to this file) the entrypoint of your Redis container
# (INSTALL.md step 8); otherwise re-run this script after a restart. Secret values are never printed.
#
# Exit status: 0 done, 1 a database step failed, 2 usage error.
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL_FILE="$SCRIPT_DIR/watchdog-readonly-role.sql"
MONITOR_USER="watchdog_monitor"
PASSWORD_KEY="WATCHDOG_DB_MONITOR_PASSWORD"
ENV_FILE=""
DRY_RUN=0
REFRESH_URLS=0
WRITE_ENV=1
FAILED=0
POSTGRES_TARGETS=()
REDIS_TARGET=""
MONGO_TARGETS=()

# Git Bash on Windows rewrites /paths in docker arguments; the containers are Linux.
export MSYS_NO_PATHCONV=1
export MSYS2_ARG_CONV_EXCL='*'

fail_usage() { printf 'provision: %s\n' "$*" >&2; exit 2; }
say() { printf 'provision: %s\n' "$*"; }
need_value() { [ "$1" -ge 2 ] || fail_usage "$2 needs a value"; }
check_target() {
  printf '%s' "$1" | grep -Eq '^[A-Za-z0-9][A-Za-z0-9_.-]*(=[A-Za-z0-9][A-Za-z0-9_.-]*)?$' || fail_usage "bad target: $1"
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --env) need_value "$#" "$1"; ENV_FILE="$2"; shift 2 ;;
    --postgres) need_value "$#" "$1"; check_target "$2"; POSTGRES_TARGETS+=("$2"); shift 2 ;;
    --redis) need_value "$#" "$1"; check_target "$2"; REDIS_TARGET="$2"; shift 2 ;;
    --mongo) need_value "$#" "$1"; check_target "$2"; MONGO_TARGETS+=("$2"); shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    --refresh-urls) REFRESH_URLS=1; shift ;;
    --no-env-write) WRITE_ENV=0; shift ;;
    -h | --help) sed -n '2,44p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) fail_usage "unknown argument: $1" ;;
  esac
done
if [ "${#POSTGRES_TARGETS[@]}" -eq 0 ] && [ -z "$REDIS_TARGET" ] && [ "${#MONGO_TARGETS[@]}" -eq 0 ]; then
  fail_usage "name at least one container: --postgres, --redis or --mongo (see --help)"
fi
[ -f "$SQL_FILE" ] || fail_usage "missing $SQL_FILE"
command -v docker > /dev/null || fail_usage "docker is not available"
if [ "$WRITE_ENV" = "1" ]; then
  [ -n "$ENV_FILE" ] || fail_usage "--env <file> is required (or pass --no-env-write)"
  [ -f "$ENV_FILE" ] || fail_usage "$ENV_FILE does not exist"
  if [ "$DRY_RUN" = "0" ] && [ ! -w "$ENV_FILE" ]; then fail_usage "$ENV_FILE is not writable"; fi
fi

# Last assignment wins, like docker compose; CR and one layer of quotes dropped.
env_value() {
  local key="$1" line
  line="$(grep -E "^${key}=" "$ENV_FILE" 2> /dev/null | tail -n 1 || true)"
  line="${line#*=}"; line="${line%$'\r'}"
  case "$line" in \"*\") line="${line#\"}"; line="${line%\"}" ;; \'*\') line="${line#\'}"; line="${line%\'}" ;; esac
  printf '%s' "$line"
}

set_env_value() { # set_env_value KEY VALUE ; append, or replace when stale or --refresh-urls
  local key="$1" value="$2"
  if grep -qE "^${key}=" "$ENV_FILE"; then
    # An empty value, or a URL written with an older password, is rewritten without --refresh-urls.
    if [ "$REFRESH_URLS" = "1" ] || [ -z "$(env_value "$key")" ] \
      || { [ "$key" != "$PASSWORD_KEY" ] && [[ "$(env_value "$key")" != *"$PASSWORD"* ]]; }; then
      local tmp; tmp="$(mktemp)"
      grep -vE "^${key}=" "$ENV_FILE" > "$tmp" || true
      printf '%s=%s\n' "$key" "$value" >> "$tmp"
      cat "$tmp" > "$ENV_FILE"; rm -f "$tmp"
      say "$key refreshed in $ENV_FILE"
    else
      say "$key already set in $ENV_FILE (kept; use --refresh-urls to rewrite)"
    fi
  else
    [ -z "$(tail -c1 "$ENV_FILE")" ] || printf '\n' >> "$ENV_FILE"
    printf '%s=%s\n' "$key" "$value" >> "$ENV_FILE"
    say "$key added to $ENV_FILE"
  fi
}

running() { docker ps --format '{{.Names}}' | grep -qx "$1"; }
cenv() { docker exec "$1" printenv "$2" 2> /dev/null || true; }

# --- the password: generated once, never overwritten --------------------------------------------
PASSWORD=""
if [ -n "$ENV_FILE" ] && [ -f "$ENV_FILE" ]; then PASSWORD="$(env_value "$PASSWORD_KEY")"; fi
if [ -z "$PASSWORD" ]; then
  if [ "$DRY_RUN" = "1" ]; then
    say "$PASSWORD_KEY is missing: it would be generated (dry run)"
  else
    PASSWORD="$(openssl rand -hex 24)"
    if [ "$WRITE_ENV" = "1" ]; then
      set_env_value "$PASSWORD_KEY" "$PASSWORD"
    else
      say "$PASSWORD_KEY generated for this run only (--no-env-write)"
    fi
  fi
fi
# Hex only: the password goes into URLs, a psql string and JS, so no character may need escaping.
if [ "$DRY_RUN" = "0" ] && ! printf '%s' "$PASSWORD" | grep -Eq '^[0-9a-fA-F]{24,}$'; then
  fail_usage "$PASSWORD_KEY must be at least 24 hex characters (0-9a-f); refusing to use it"
fi

POSTGRES_URLS=""
MONGO_URLS=""
REDIS_URL=""

# --- proof: log in as the monitor with the password -----------------------------------------------
verify_postgres() { # container db
  local ip; ip="$(docker exec "$1" hostname -i 2> /dev/null | awk '{print $1}')"
  PGPASSWORD="$PASSWORD" docker exec -e PGPASSWORD "$1" psql -X -At -h "${ip:-127.0.0.1}" -U "$MONITOR_USER" -d "$2" -c 'SELECT 1' 2> /dev/null | grep -x 1 > /dev/null
}
verify_redis() { # container
  REDISCLI_AUTH="$PASSWORD" docker exec -e REDISCLI_AUTH "$1" redis-cli --user "$MONITOR_USER" --no-auth-warning ping 2> /dev/null | grep PONG > /dev/null
}
verify_mongo() { # container
  # The marker is split so that an echoed input line can never read as success.
  printf 'db.getSiblingDB("admin").auth("%s", "%s"); print("MONGO_LOGIN" + "_OK");\n' "$MONITOR_USER" "$PASSWORD" \
    | docker exec -i "$1" mongosh --quiet 2>&1 | grep MONGO_LOGIN_OK > /dev/null
}

# --- Postgres: one role per instance ------------------------------------------------------------
provision_postgres() { # container host
  local container="$1" host="$2" user db
  running "$container" || { say "postgres: $container is not running"; FAILED=1; return 0; }
  user="$(cenv "$container" POSTGRES_USER)"; db="$(cenv "$container" POSTGRES_DB)"
  user="${user:-postgres}"; db="${db:-$user}"
  if [ "$DRY_RUN" = "1" ]; then say "would provision $MONITOR_USER on $container ($db)"; return 0; fi
  if { printf '\\set wd_password %s\n' "'$PASSWORD'"; printf '\\set wd_role %s\n' "$MONITOR_USER"; cat "$SQL_FILE"; } \
    | docker exec -i "$container" psql -X -q -v ON_ERROR_STOP=1 -U "$user" -d "$db" > /dev/null; then
    if verify_postgres "$container" "$db"; then say "postgres: $MONITOR_USER ready, login verified on $container"
    else say "postgres: role applied but LOGIN FAILED on $container"; FAILED=1; return 0; fi
  else
    say "postgres: FAILED on $container"; FAILED=1; return 0
  fi
  POSTGRES_URLS="${POSTGRES_URLS:+$POSTGRES_URLS,}postgres://$MONITOR_USER:$PASSWORD@$host:5432/$db"
}

# --- Redis: an ACL user with no key access -------------------------------------------------------
provision_redis() { # container host
  local container="$1" host="$2"
  running "$container" || { say "redis: $container is not running"; FAILED=1; return 0; }
  if [ "$DRY_RUN" = "1" ]; then say "would provision ACL user $MONITOR_USER on $container"; return 0; fi
  # `reset` clears flags, passwords and patterns first, so a re-run is exact. No `~pattern`: no keys.
  if printf 'ACL SETUSER %s reset on >%s -@all +ping +info +client|list +acl|list +acl|log\n' "$MONITOR_USER" "$PASSWORD" \
    | docker exec -i "$container" sh -c 'if [ -n "${REDIS_PASSWORD:-}" ]; then export REDISCLI_AUTH="$REDIS_PASSWORD"; fi; redis-cli --no-auth-warning' \
    | grep '^OK$' > /dev/null; then
    if verify_redis "$container"; then say "redis: ACL user $MONITOR_USER ready, login verified"
    else say "redis: ACL applied but LOGIN FAILED"; FAILED=1; return 0; fi
    # The entrypoint script reads the password from the container's own environment.
    if [ "$(cenv "$container" "$PASSWORD_KEY")" != "$PASSWORD" ]; then
      say "redis: $container does not have the current $PASSWORD_KEY, so this user is lost at its next restart (unless it uses an aclfile). See redis-monitor-entrypoint.sh, INSTALL.md step 8"
    fi
  else
    say "redis: FAILED on $container"; FAILED=1; return 0
  fi
  REDIS_URL="redis://$MONITOR_USER:$PASSWORD@$host:6379"
}

# --- Mongo: clusterMonitor + a view-users role ---------------------------------------------------
# One IIFE: mongosh reads stdin statement by statement, so a top-level if/else would split and
# a failed statement would otherwise be skipped silently. Success is printed only at the very end.
# Signs in as root from the container's own environment, inside mongosh, so no password is an argument.
MONGO_ROOT_AUTH='db.getSiblingDB("admin").auth(process.env.MONGO_INITDB_ROOT_USERNAME, process.env.MONGO_INITDB_ROOT_PASSWORD);'
MONGO_JS='
(function () {
  try {
    const admin = db.getSiblingDB("admin");
    const viewer = { privileges: [{ resource: { cluster: true }, actions: ["viewUser", "viewRole"] }], roles: [] };
    if (admin.getRole("watchdogUserViewer") === null) { admin.createRole(Object.assign({ role: "watchdogUserViewer" }, viewer)); } else { admin.updateRole("watchdogUserViewer", viewer); }
    const grants = [{ role: "clusterMonitor", db: "admin" }, { role: "watchdogUserViewer", db: "admin" }];
    if (admin.getUser("__USER__") === null) { admin.createUser({ user: "__USER__", pwd: "__PWD__", roles: grants }); } else { admin.updateUser("__USER__", { pwd: "__PWD__", roles: grants }); }
    print("MONGO_PROVISION" + "_OK");
  } catch (error) { print("MONGO_PROVISION_ERROR " + error.message); }
})();
'

provision_mongo() { # container host
  local container="$1" host="$2" js
  running "$container" || { say "mongo: $container is not running"; FAILED=1; return 0; }
  if [ "$DRY_RUN" = "1" ]; then say "would provision user $MONITOR_USER on $container"; return 0; fi
  js="${MONGO_JS//__USER__/$MONITOR_USER}"; js="${js//__PWD__/$PASSWORD}"
  if printf '%s\n' "$MONGO_ROOT_AUTH" "$js" \
    | docker exec -i "$container" mongosh --quiet \
    | grep 'MONGO_PROVISION_OK' > /dev/null; then
    if verify_mongo "$container"; then say "mongo: $MONITOR_USER ready, login verified on $container"
    else say "mongo: user applied but LOGIN FAILED on $container"; FAILED=1; return 0; fi
  else
    say "mongo: FAILED on $container"; FAILED=1; return 0
  fi
  MONGO_URLS="${MONGO_URLS:+$MONGO_URLS,}mongodb://$MONITOR_USER:$PASSWORD@$host:27017/admin?authSource=admin"
}

# `name` or `name=host` -> container and host.
for target in ${POSTGRES_TARGETS[@]+"${POSTGRES_TARGETS[@]}"}; do provision_postgres "${target%%=*}" "${target#*=}"; done
if [ -n "$REDIS_TARGET" ]; then provision_redis "${REDIS_TARGET%%=*}" "${REDIS_TARGET#*=}"; fi
for target in ${MONGO_TARGETS[@]+"${MONGO_TARGETS[@]}"}; do provision_mongo "${target%%=*}" "${target#*=}"; done

if [ "$DRY_RUN" = "0" ] && [ "$WRITE_ENV" = "1" ]; then
  [ -z "$POSTGRES_URLS" ] || set_env_value WATCHDOG_POSTGRES_URL "$POSTGRES_URLS"
  [ -z "$REDIS_URL" ] || set_env_value WATCHDOG_REDIS_URL "$REDIS_URL"
  [ -z "$MONGO_URLS" ] || set_env_value WATCHDOG_MONGO_TARGETS_URL "$MONGO_URLS"
  say "restart the watchdog to pick the new values up: docker compose up -d watchdog"
fi

exit "$FAILED"
