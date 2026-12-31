// invariant(wire): the collection name is read by the retention job and the data dictionary
export const EVIDENCE_COLLECTION = 'watchdog_alert_evidence';
export const EDGE_SERVICE = 'nginx';
export const ERROR_LEVELS: ReadonlySet<string> = new Set(['WARN', 'ERROR', 'FATAL']);
// invariant(security): most services one snapshot reads one by one
export const MAX_INVOLVED_SERVICES = 5;

/** The same shape the window read accepts. */
export const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,200}$/u;

// invariant(security): the server cuts its rows at 128 KiB; a longer answer is not that service
export const MAX_RESPONSE_BYTES = 256 * 1024;
// invariant(security): longest text kept from one field of a row
export const MAX_FIELD_CHARS = 256;
// invariant(security): most table names kept from one statement shape
export const MAX_STATEMENT_TABLES = 8;

// invariant(security): an older event is boot backlog, whose lines are no longer "around" it
export const MAX_EVENT_AGE_MS = 10 * 60 * 1000;
// invariant(unit): milliseconds in one clock hour
export const HOUR_MS = 60 * 60 * 1000;
// invariant(math): a claim older than this was lost by a stopped process
export const STALE_CLAIM_MS = 5 * 60 * 1000;
// invariant(math): how often due snapshots are looked for; the delay itself is a setting
export const COLLECT_TICK_MS = 15_000;
// invariant(security): most snapshots one tick collects
export const MAX_PER_TICK = 10;
