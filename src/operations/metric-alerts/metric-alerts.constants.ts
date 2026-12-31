export const METRIC_ALERTS_SOURCE = 'metric-alerts';
export const METRIC_ALERTS_DOMAIN = 'log';
export const METRIC_ALERTS_COLLECTION = 'watchdog_metric_alerts';

// invariant(wire): Prometheus on a private network and the longest one read may take.
export const METRIC_ALERTS_TIMEOUT_MS = 10_000;
// invariant(security): the most alerts one read handles and the longest text taken from one.
export const METRIC_ALERTS_MAX = 50;
// invariant(security): a bound on text from another process before it is stored and mailed.
export const METRIC_ALERTS_MAX_TEXT = 200;
