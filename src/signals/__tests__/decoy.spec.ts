/* eslint-disable security/detect-non-literal-fs-filename, security/detect-non-literal-regexp -- paths and patterns are constants of this repository. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { SCANNER_PROBE_PATTERNS } from '../../outcome/scanner-probe.constants';
import { loadDecoyPaths } from '../decoy/decoy.config';
import { DecoyDetector, decoyTypeOf } from '../decoy/decoy.detector';
import { accessLine, DECOYS, NOW, VISITOR } from './fixtures';

const INCLUDE = readFileSync(
  fileURLToPath(new URL('../../../deploy/nginx/security-watchdog-decoys.conf', import.meta.url)),
  'utf8',
);
const ENV_EXAMPLE = readFileSync(
  fileURLToPath(new URL('../../../.env.example', import.meta.url)),
  'utf8',
);
const ALL = [...DECOYS.login, ...DECOYS.file];

const example = (name: string): string =>
  new RegExp(`^# ${name}=(.+)$`, 'm').exec(ENV_EXAMPLE)?.[1] ?? '';

describe('the shipped decoy examples', () => {
  const [login, file, ...others] = [...INCLUDE.matchAll(/^location ~\* (\S+) \{/gm)].map(
    (match) => new RegExp(match[1] ?? '', 'i'),
  );

  it('are exactly the ones the nginx include answers', () => {
    expect(others).toEqual([]);
    expect(DECOYS.login.every((path) => login?.test(path))).toBe(true);
    expect(DECOYS.file.every((path) => file?.test(path))).toBe(true);
    const alternatives = [login, file].map((regex) => regex?.source.split('|').length ?? 0);
    expect(alternatives).toEqual([DECOYS.login.length, DECOYS.file.length]);
  });

  it('are the ones .env.example offers', () => {
    expect(
      loadDecoyPaths({
        WATCHDOG_DECOY_LOGIN_PATHS: example('WATCHDOG_DECOY_LOGIN_PATHS'),
        WATCHDOG_DECOY_FILE_PATHS: example('WATCHDOG_DECOY_FILE_PATHS'),
      }),
    ).toEqual(DECOYS);
  });

  it('collect nothing', () => {
    expect(INCLUDE).not.toContain('proxy_pass');
    expect(INCLUDE).not.toMatch(/<input[^>]*\sname=/);
    expect(INCLUDE).toContain('noindex, nofollow');
  });

  it('are not paths a site normally serves', () => {
    for (const path of ALL) {
      expect(path.startsWith('/api/')).toBe(false);
      expect(['/login', '/admin']).not.toContain(path);
    }
  });

  it('are not already caught as scanner probes, which would hide them', () => {
    for (const path of ALL) {
      expect(SCANNER_PROBE_PATTERNS.some((pattern) => new RegExp(pattern, 'i').test(path))).toBe(
        false,
      );
    }
  });
});

describe('decoyTypeOf', () => {
  it.each([
    ['/administrator/login', 'login'],
    ['/Admin-Console/Login/', 'login'],
    ['//sysadmin//login?next=%2F', 'login'],
    ['/backup/env%2Etxt', 'file'],
    ['/config/secrets.env', 'file'],
  ])('reads %s as a %s decoy', (target, type) => {
    expect(decoyTypeOf(target, DECOYS)).toBe(type);
  });

  it.each(['/', '/login', '/admin', '/administrator', '/backup/env.txt.bak', '/%E0%A4%A'])(
    'leaves %s alone',
    (target) => {
      expect(decoyTypeOf(target, DECOYS)).toBeNull();
    },
  );

  it('watches nothing until the operator names a path', () => {
    const none = loadDecoyPaths({});
    expect(none).toEqual({ login: [], file: [] });
    expect(
      new DecoyDetector(none).observe(accessLine({ path: '/backup/env.txt' }), NOW),
    ).toBeNull();
  });
});

describe('DecoyDetector', () => {
  const hit = accessLine({ path: '/administrator/login' });

  it('reports a request as a confirmed threat', () => {
    const finding = new DecoyDetector(DECOYS).observe(hit, NOW);
    expect(finding).toMatchObject({
      kind: 'decoy-hit',
      severity: 'confirmed-threat',
      source: VISITOR,
      evidence: { decoy: 'login' },
    });
  });

  it('reports the same address and decoy once an hour', () => {
    const detector = new DecoyDetector(DECOYS);
    expect(detector.observe(hit, NOW)).not.toBeNull();
    expect(detector.observe(hit, NOW + 59 * 60_000)).toBeNull();
    expect(detector.observe(hit, NOW + 61 * 60_000)).not.toBeNull();
  });

  it('only warns when a verified search crawler asked', () => {
    const line = accessLine({ path: '/backup/env.txt', crawlerVerdict: 'verified' });
    expect(new DecoyDetector(DECOYS).observe(line, NOW)?.severity).toBe('suspicious');
  });

  it('says nothing about an ordinary request', () => {
    expect(new DecoyDetector(DECOYS).observe(accessLine(), NOW)).toBeNull();
  });
});
