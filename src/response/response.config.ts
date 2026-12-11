import type { LogWatcherConfig } from '../watchers/log/config';
import { BLOCK_OUTBOX_DIR_DEFAULT } from './response.constants';

export interface ResponseConfig {
  accessLogPaths: string[];
  authLogPaths: string[];
  outboxDir: string;
  collectorDir: string;
  /** Verified search-crawler ranges. Empty means they are unknown, so nothing is ever blocked. */
  crawlerRangeFiles: readonly string[];
  monitoredDomains: string[];
  /** A 2xx under one of these proves an administrator is at that address. */
  adminPrefixes: string[];
  adminExemptPrefixes: string[];
}

type ListSetting =
  'WATCHDOG_BLOCK_OUTBOX_DIR' | 'WATCHDOG_CRAWLER_RANGES_FILE' | 'WATCHDOG_MONITORED_DOMAINS';

function list(name: ListSetting): string[] {
  // eslint-disable-next-line security/detect-object-injection -- `name` is one of three literals.
  return (process.env[name] ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** The logs and the admin routes are the log watcher's own settings, so they cannot disagree. */
export function loadResponseConfig(
  logs: Pick<
    LogWatcherConfig,
    'nginxAccessLogPaths' | 'osAuthLogPaths' | 'adminRoutePrefixes' | 'adminRouteExemptPrefixes'
  >,
  collectorDir: string,
): ResponseConfig {
  return {
    accessLogPaths: logs.nginxAccessLogPaths,
    authLogPaths: logs.osAuthLogPaths,
    outboxDir: list('WATCHDOG_BLOCK_OUTBOX_DIR')[0] ?? BLOCK_OUTBOX_DIR_DEFAULT,
    collectorDir,
    crawlerRangeFiles: list('WATCHDOG_CRAWLER_RANGES_FILE'),
    monitoredDomains: list('WATCHDOG_MONITORED_DOMAINS'),
    adminPrefixes: logs.adminRoutePrefixes,
    adminExemptPrefixes: logs.adminRouteExemptPrefixes,
  };
}
