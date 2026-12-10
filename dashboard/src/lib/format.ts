const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'medium' });

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '-' : dateTime.format(date);
}

export function formatNumber(value: number): string {
  return value.toLocaleString('en-US');
}

/** A word from a map, or the wire word as it came: never guessed at. */
export function labelOf(labels: Readonly<Record<string, string>>, raw: string): string {
  return Object.hasOwn(labels, raw) ? (labels[raw] as string) : raw;
}

/**
 * The name from `Content-Disposition`, only when it is a bare file name. The server's text is never
 * used as a path.
 */
export function exportFilename(disposition: string | null, dataset: string, format: string): string {
  const match = /filename="?([^";]+)"?/iu.exec(disposition ?? '');
  const name = (match?.[1] ?? '').trim();
  return /^\w[\w.-]{0,119}$/u.test(name) ? name : `watchdog-${dataset}.${format}`;
}

const MAX_EVIDENCE_CHARS = 4000;

/** Evidence is untrusted text from logs: shown as a string, cut so one huge field cannot freeze the page. */
export function formatEvidence(evidence: unknown): { text: string; truncated: boolean } {
  if (evidence === null || evidence === undefined) return { text: '', truncated: false };
  const text = typeof evidence === 'string' ? evidence : (JSON.stringify(evidence, null, 2) ?? '');
  return { text: text.slice(0, MAX_EVIDENCE_CHARS), truncated: text.length > MAX_EVIDENCE_CHARS };
}

const ADDRESS_CHARS = /^[0-9A-Fa-f:.]{3,45}$/;

/** The rate detectors name a source `ip:192.0.2.1`; the address is the part after the prefix. */
export function bareAddress(source: string): string {
  return source.startsWith('ip:') ? source.slice(3) : source;
}

/** True for an IPv4 or IPv6 shaped source; a service or container name is not. */
export function isIpAddress(value: string): boolean {
  return ADDRESS_CHARS.test(value) && (value.includes(':') || value.split('.').length === 4);
}

/** Only an address goes into a shell command, so nothing can break out of the quotes. */
export function banCheckCommand(source: string | null): string {
  const address = bareAddress(source ?? '');
  return isIpAddress(address)
    ? `sudo fail2ban-client banned '${address}'`
    : 'sudo fail2ban-client status';
}

export function logSearchCommand(source: string | null): string | null {
  const address = bareAddress(source ?? '');
  return isIpAddress(address) ? `sudo grep -F -- '${address}' /var/log/nginx/access.log` : null;
}

const over = (count: number, unit: string): string => `Over ${count} ${unit}${count === 1 ? '' : 's'}`;

/** How long a grouped attack run lasted, in the largest unit that fits. */
export function formatSpan(startedAt: string, lastAt: string): string | null {
  const seconds = Math.round((Date.parse(lastAt) - Date.parse(startedAt)) / 1000);
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds < 60) return over(seconds, 'second');
  if (seconds < 3600) return over(Math.round(seconds / 60), 'minute');
  return over(Math.round(seconds / 3600), 'hour');
}
