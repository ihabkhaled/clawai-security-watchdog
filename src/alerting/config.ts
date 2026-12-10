import type { SmtpConfig } from '../shared/vendor/email/index';
import {
  WATCHDOG_ALERT_BACKLOG_RETENTION_DAYS_DEFAULT,
  WATCHDOG_ALERT_DIGEST_INTERVAL_MS_DEFAULT,
  WATCHDOG_ALERTING_HTTP_PORT_DEFAULT,
  WATCHDOG_PUBLIC_URL_DEFAULT,
  WATCHDOG_DASHBOARD_ALERTS_PATH,
} from './constants/alerting.constants';

/**
 * The one dedicated config reader for the alerting module (baseline rule: "no `process.env`
 * outside a dedicated config reader"). Every other file in `src/alerting/` reads configuration
 * through this file, never `process.env` directly.
 */

export interface WatchdogAlertEmailConfig {
  smtp: SmtpConfig;
  from: string;
  to: string;
}

export interface WatchdogWebhookConfig {
  url: string;
  secret: string | null;
}

/** UTC hours; `start` is inside the quiet window, `end` is not. The window may cross midnight. */
export interface QuietHours {
  start: number;
  end: number;
}

const RENOTIFY_AFTER_MINUTES_DEFAULT = 60;
const QUIET_HOURS_FORMAT = /^(\d{1,2})-(\d{1,2})$/;

/** Reads `WATCHDOG_ALERT_DIGEST_INTERVAL_MS`, falling back to the default (1 day) on anything
 *  missing, non-numeric or non-positive. */
export function getDigestIntervalMs(): number {
  const raw = process.env['WATCHDOG_ALERT_DIGEST_INTERVAL_MS'];
  const parsed = raw === undefined || raw === '' ? Number.NaN : Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : WATCHDOG_ALERT_DIGEST_INTERVAL_MS_DEFAULT;
}

/** Port the alerting HTTP surface (admin list/ack routes) listens on, internal network only. */
export function getAlertingHttpPort(): number {
  const raw = process.env['WATCHDOG_ALERTING_HTTP_PORT'];
  const parsed = raw === undefined || raw === '' ? Number.NaN : Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : WATCHDOG_ALERTING_HTTP_PORT_DEFAULT;
}

/** An environment value without surrounding blanks; null when unset or blank. */
function optionalEnv(name: string): string | null {
  // `name` is always a literal from this file's call sites.
  // eslint-disable-next-line security/detect-object-injection
  const value = process.env[name]?.trim() ?? '';
  return value === '' ? null : value;
}

/** Base URL of the dashboard, used for the link in every notification. */
export function getPublicUrl(): string {
  return optionalEnv('WATCHDOG_PUBLIC_URL') ?? WATCHDOG_PUBLIC_URL_DEFAULT;
}

/**
 * The operator mailbox and the SMTP server that reaches it. Null when delivery is not configured;
 * callers must treat that as "skip the send," not an error.
 */
export function getEmailConfig(): WatchdogAlertEmailConfig | null {
  if (
    optionalEnv('WATCHDOG_EMAIL_ENABLED') !== 'true' ||
    optionalEnv('WATCHDOG_EMAIL_PROVIDER') !== 'smtp'
  ) {
    return null;
  }
  const host = optionalEnv('WATCHDOG_SMTP_HOST');
  const user = optionalEnv('WATCHDOG_SMTP_USER');
  const pass = process.env['WATCHDOG_SMTP_PASS'] ?? '';
  const from = optionalEnv('WATCHDOG_EMAIL_FROM');
  const to = optionalEnv('WATCHDOG_EMAIL_TO');
  if (host === null || user === null || pass === '' || from === null || to === null) {
    return null;
  }
  const parsedPort = Number(optionalEnv('WATCHDOG_SMTP_PORT') ?? Number.NaN);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 587;
  const tls = optionalEnv('WATCHDOG_SMTP_SECURE');
  const secure = tls === null ? port === 465 : tls === 'true';
  return { smtp: { host, port, secure, user, pass }, from, to };
}

/** The admin page every notification links to. */
export function getDashboardUrl(): string {
  return new URL(WATCHDOG_DASHBOARD_ALERTS_PATH, getPublicUrl()).toString();
}

/** `WATCHDOG_WEBHOOK_URL` and `WATCHDOG_WEBHOOK_SECRET`. Null when no URL is set: the channel is off.
 *  The URL is validated when it is used (https and a public address only). */
export function getWebhookConfig(): WatchdogWebhookConfig | null {
  const url = process.env['WATCHDOG_WEBHOOK_URL']?.trim() ?? '';
  if (url === '') {
    return null;
  }
  const secret = process.env['WATCHDOG_WEBHOOK_SECRET']?.trim() ?? '';
  return { url, secret: secret === '' ? null : secret };
}

/** `WATCHDOG_QUIET_HOURS_UTC`, for example `22-07`. Unset or unreadable means no quiet hours. */
export function getQuietHours(): QuietHours | null {
  const match = QUIET_HOURS_FORMAT.exec(process.env['WATCHDOG_QUIET_HOURS_UTC']?.trim() ?? '');
  if (match === null) {
    return null;
  }
  const start = Number(match[1]);
  const end = Number(match[2]);
  return start < 24 && end < 24 && start !== end ? { start, end } : null;
}

/** `WATCHDOG_RENOTIFY_AFTER_MINUTES`: remind once about an unacknowledged high alert. 0 turns it off. */
export function getRenotifyAfterMinutes(): number {
  const raw = process.env['WATCHDOG_RENOTIFY_AFTER_MINUTES'];
  const parsed = raw === undefined || raw.trim() === '' ? Number.NaN : Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : RENOTIFY_AFTER_MINUTES_DEFAULT;
}

/** Backlog horizon for the events poller: the same `WATCHDOG_RETENTION_DAYS` retention uses. */
export function getAlertBacklogRetentionDays(): number {
  const raw = process.env['WATCHDOG_RETENTION_DAYS'];
  const parsed = raw === undefined || raw === '' ? Number.NaN : Number(raw);
  return Number.isFinite(parsed) && parsed > 0
    ? parsed
    : WATCHDOG_ALERT_BACKLOG_RETENTION_DAYS_DEFAULT;
}
