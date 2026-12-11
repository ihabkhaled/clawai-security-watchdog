import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// A Redis without an ACL file forgets the monitoring user at every restart. The entrypoint script
// declares it again, and must never be able to stop Redis from starting.

const read = (path: string): string =>
  // Both paths are literals below.
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

const entrypoint = read('../../deploy/db-provision/redis-monitor-entrypoint.sh');
const provision = read('../../deploy/db-provision/provision.sh');

const SHELL = ['sh', 'C:\\Program Files\\Git\\bin\\sh.exe'].find(
  (shell) => spawnSync(shell, ['-c', 'command -v sha256sum']).status === 0,
);

const EXEC_LINE = 'exec docker-entrypoint.sh "$@"';
const GOOD = '0123456789abcdef'.repeat(3);
const MAIN = ['redis-server', '--requirepass', 'main-password'];
const GRANT = ['-@all', '+ping', '+info', '+client|list', '+acl|list', '+acl|log'];
const USER = [
  '--user',
  'watchdog_monitor',
  'on',
  `#${createHash('sha256').update(GOOD).digest('hex')}`,
  ...GRANT,
];

/** Runs the real script with the final `exec` replaced by a print of what Redis would get. */
function start(password: string, args: readonly string[] = MAIN) {
  const script = entrypoint.replace(
    EXEC_LINE,
    'printf \'%s\\n\' "$@"; echo "left=${WATCHDOG_DB_MONITOR_PASSWORD-unset}"',
  );
  const result = spawnSync(SHELL ?? 'sh', ['-c', script, 'redis-monitor-entrypoint', ...args], {
    encoding: 'utf8',
    env: { ...process.env, WATCHDOG_DB_MONITOR_PASSWORD: password },
  });
  expect(result.status, result.stderr).toBe(0);
  const lines = result.stdout.trimEnd().split('\n');
  return { args: lines.slice(0, -1), left: lines.at(-1), stderr: result.stderr };
}

describe('the Redis entrypoint script', () => {
  it('hands over to the official entrypoint', () => {
    expect(entrypoint.trimEnd().endsWith(EXEC_LINE)).toBe(true);
  });

  it('gives the user exactly the rights provision.sh gives it, and no key pattern', () => {
    const provisioned = /-@all ([+a-z| ]+)/u.exec(provision)?.[1]?.trim();
    const declared = /on "#\$digest" -@all (.+)$/mu.exec(entrypoint)?.[1]?.replaceAll("'", '');

    expect(declared).toBe(provisioned);
    expect(entrypoint).not.toMatch(/\s~\S|allkeys|\+@/u);
  });
});

describe.skipIf(!SHELL)('the Redis entrypoint script, run in a shell', () => {
  let directory = '';
  const config = (name: string, text: string): string => {
    const path = join(directory, name).replaceAll('\\', '/');
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- our own temporary folder.
    writeFileSync(path, text);
    return path;
  };

  beforeAll(() => {
    directory = mkdtempSync(join(tmpdir(), 'redis-entrypoint-'));
  });
  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it('adds the user by its hash, never in clear text, and drops the variable', () => {
    const { args, left } = start(GOOD);

    expect(args).toEqual([...MAIN, ...USER]);
    expect(args.join(' ')).not.toContain(GOOD);
    expect(left).toBe('left=unset');
  });

  it.each([
    ['empty', ''],
    ['too short', 'abc123'],
    ['not hex', 'z'.repeat(48)],
    ['full of spaces and quotes', `${'a'.repeat(30)} " --requirepass x`],
  ])('leaves Redis exactly as before with a password that is %s', (_name, password) => {
    expect(start(password).args).toEqual(MAIN);
  });

  it('reports a rejected password without printing it', () => {
    const { stderr } = start('not-a-hex-password-value');

    expect(stderr).toContain('WATCHDOG_DB_MONITOR_PASSWORD');
    expect(stderr).not.toContain('not-a-hex-password-value');
  });

  it('runs any other command untouched', () => {
    expect(start(GOOD, ['redis-cli', 'ping']).args).toEqual(['redis-cli', 'ping']);
  });

  it('starts redis-server when compose passes no command', () => {
    expect(start(GOOD, []).args).toEqual(['redis-server', ...USER]);
    expect(start('', []).args).toEqual(['redis-server']);
  });

  it('reads options alone as options of redis-server', () => {
    expect(start(GOOD, ['--appendonly', 'yes']).args).toEqual([
      'redis-server',
      '--appendonly',
      'yes',
      ...USER,
    ]);
  });

  it.each([
    ['an --aclfile option', ['redis-server', '--aclfile', '/data/users.acl']],
    ['the user already declared', ['redis-server', '--user', 'watchdog_monitor', 'on']],
  ])('adds nothing next to %s, which would stop Redis', (_name, args) => {
    expect(start(GOOD, args).args).toEqual(args);
  });

  it.each([
    ['an aclfile', 'aclfile /data/users.acl\n'],
    ['a quoted aclfile', 'aclfile "/data/users.acl"\n'],
    ['the user', 'user watchdog_monitor on nopass\n'],
  ])('adds nothing when redis.conf has %s', (_name, text) => {
    const args = ['redis-server', config('managed.conf', text)];

    expect(start(GOOD, args).args).toEqual(args);
  });

  it('adds the user next to a redis.conf that manages no users', () => {
    const path = config('plain.conf', '# aclfile /data/users.acl\naclfile ""\nappendonly yes\n');

    expect(start(GOOD, [path]).args).toEqual(['redis-server', path, ...USER]);
  });
});
