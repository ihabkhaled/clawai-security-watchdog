import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// A single-file mount follows the file, not the name: after logrotate the container would read the
// old auth log and see no sign-in. The host collector copies it into its own folder, and a folder
// mount sees every new file.

const read = (path: string): string =>
  // Every path is a literal below.
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

const compose = read('../../docker-compose.yml');
const collector = read('../../deploy/host-collector/security-watchdog-collector.py');
const unit = read('../../deploy/host-collector/security-watchdog-collector.service');
const installer = read('../../deploy/host-collector/install.sh');

/** Active (not commented out) volume lines of the compose file. */
const volumes = compose.split('\n').filter((line) => /^\s+- \S+:\/\S+$/u.test(line));

describe('the sign-in log reaches the container as the host collector copy', () => {
  it('reads the copy inside the mounted collector folder', () => {
    expect(compose).toContain(
      'WATCHDOG_OS_AUTH_LOG_PATHS: ${WATCHDOG_OS_AUTH_LOG_PATHS:-/host/collector/auth.log}',
    );
    expect(compose).toContain('WATCHDOG_HOST_COLLECTOR_DIR: /host/collector\n');
    expect(volumes.some((line) => line.endsWith(':/host/collector:ro'))).toBe(true);
  });

  it('mounts no system log except the nginx log folder', () => {
    expect(volumes.filter((line) => line.includes('/var/log'))).toEqual([
      '      - ${HOST_NGINX_LOG_DIR:-/var/log/nginx}:/host/nginx-logs:ro',
    ]);
  });

  it('is written by the collector, readable by the group the container joins', () => {
    expect(collector).toMatch(/^DEFAULT_AUTH_LOG = "\/var\/log\/auth\.log"$/mu);
    expect(collector).toMatch(/^AUTH_COPY_NAME = "auth\.log"$/mu);
    expect(unit).toMatch(/^SupplementaryGroups=adm$/mu);
    expect(installer).toContain('640 $gid');
    expect(compose).toContain("- '${HOST_LOG_GID:-4}'");
  });
});
