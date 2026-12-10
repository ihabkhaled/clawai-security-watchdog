import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isScannerProbe } from '../classify-outcome';
import { SCANNER_PROBE_PATTERNS } from '../scanner-probe.constants';

const NGINX_SNIPPET = new URL('../../../deploy/nginx/security-watchdog-http.conf', import.meta.url);

/** The `"~*<regex>" 1;` entries of the `$watchdog_scanner_probe` map in the nginx snippet. */
function nginxProbePatterns(): string[] {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- a fixed repo file.
  const text = readFileSync(fileURLToPath(NGINX_SNIPPET), 'utf8').replace(/\r\n/g, '\n');
  const start = text.indexOf('map $request_uri $watchdog_scanner_probe');
  const block = text.slice(start, text.indexOf('\n    }', start));
  return [...block.matchAll(/^\s*"~\*(.+)"\s+1;\s*$/gm)].map((match) => match[1] ?? '');
}

const PROBES = [
  '/@fs/etc/passwd',
  '/@fs/etc/passwd?raw??',
  '/@fs/etc/passwd?import&raw??',
  '/..%2F..%2F..%2F..%2Fetc%2Fpasswd',
  '/%252e%252e/%252e%252e/etc/passwd',
  '/.env',
  '/.git/config',
  '/wp-login.php',
  '/backup.sql',
  '/docker-compose.yml',
  '/search?file=../../etc/passwd',
];

const ORDINARY = [
  '/',
  '/en/pricing',
  '/.well-known/security.txt',
  '/api/v1/files/report.sql',
  '/_next/static/chunks/main.js',
  '/search?q=..%2Fdocs',
  '/api/v1/auth/login',
];

describe('scanner probe rules', () => {
  it('are the same rules the nginx snippet answers with its own 404', () => {
    expect(nginxProbePatterns()).toEqual([...SCANNER_PROBE_PATTERNS]);
  });

  it.each(PROBES)('matches %s', (path) => {
    expect(isScannerProbe(path)).toBe(true);
  });

  it.each(ORDINARY)('leaves %s alone', (path) => {
    expect(isScannerProbe(path)).toBe(false);
  });
});
