# Runbook: the hash chain is broken

You got `log-chain-broken`, or the health check says so. Every stored event is written into a hash chain, and the chain no longer
matches: an entry was edited or removed, or the chain was cut.

**Treat it as tampering first.** The watchdog never repairs or prunes a broken chain, so the evidence stays.

## 1. See what it says

```bash
docker compose exec watchdog node -e "fetch('http://127.0.0.1:4100/health/heartbeat').then(r=>r.text()).then(console.log)"
```

`reason` names the position (`seq`) where it breaks.

## 2. Find out why

- Look at that `seq` in `watchdog_log_chain`, and at the events and your server's logins around its `recordedAt`.
- Who can reach the watchdog's MongoDB? It publishes no port, so look at the host: SSH logins, `docker exec`, restored backups.
- A database restored from an older backup also ends the chain too early. Rule that out.

## 3. Start a new chain

Only after the cause is understood. Drop **both** collections, then restart:

```bash
docker compose exec mongo sh -c 'mongosh --quiet -u watchdog -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin "$MONGO_INITDB_DATABASE" --eval "db.watchdog_log_chain.drop(); db.watchdog_log_chain_marks.drop()"'
docker compose restart watchdog
```

Dropping only the first one keeps the check failing, because the marks still say how far the chain had got.

## If the reason is "not being added"

The chain is fine but new events cannot be written to it. Check the MongoDB container, its disk space and
`docker compose logs watchdog`.
