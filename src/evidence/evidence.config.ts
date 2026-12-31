import { fetchLogWindow } from './server-logs-window.client';
import type { EvidenceLimits, WindowRead } from './evidence.types';

/** The reader of the log window, or null when the address or the token is missing. */
export function loadWindowRead(env: NodeJS.ProcessEnv = process.env): WindowRead | null {
  const url = (env['WATCHDOG_LOG_WINDOW_URL']?.trim() ?? '').replace(/\/+$/u, '');
  const token = env['WATCHDOG_LOG_WINDOW_TOKEN']?.trim() ?? '';
  if (url === '' || token === '') return null;
  return (query, timeoutMs) => fetchLogWindow({ url, token, timeoutMs }, query);
}

/** `WATCHDOG_LOG_SERVICES`: the service names your log source knows. Empty means none. */
export function loadLogServices(env: NodeJS.ProcessEnv = process.env): readonly string[] {
  return (env['WATCHDOG_LOG_SERVICES'] ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => name !== '');
}

/** A whole number inside its bounds; anything else gives the default. */
function whole(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = value === undefined || value.trim() === '' ? Number.NaN : Number(value);
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

/** The caps of evidence collection. Off unless `WATCHDOG_EVIDENCE_ENABLED=true`. */
export function loadEvidenceLimits(env: NodeJS.ProcessEnv = process.env): EvidenceLimits {
  return {
    enabled: env['WATCHDOG_EVIDENCE_ENABLED'] === 'true',
    delaySeconds: whole(env['WATCHDOG_EVIDENCE_DELAY_SECONDS'], 60, 10, 600),
    windowSeconds: whole(env['WATCHDOG_EVIDENCE_WINDOW_SECONDS'], 60, 10, 240),
    maxRows: whole(env['WATCHDOG_EVIDENCE_MAX_ROWS'], 100, 10, 200),
    maxKilobytes: whole(env['WATCHDOG_EVIDENCE_MAX_KILOBYTES'], 64, 8, 128),
    maxPerHour: whole(env['WATCHDOG_EVIDENCE_MAX_PER_HOUR'], 20, 0, 100),
    timeoutSeconds: whole(env['WATCHDOG_EVIDENCE_TIMEOUT_SECONDS'], 5, 1, 30),
    maxAttempts: whole(env['WATCHDOG_EVIDENCE_MAX_ATTEMPTS'], 3, 1, 10),
  };
}
