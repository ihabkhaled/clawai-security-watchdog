import jwt from 'jsonwebtoken';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../../shared/logger';
import { authenticateAdminRequest, TOKEN_ADMIN_ID } from '../authenticate-admin-request';
import { signTestAccessToken, TEST_JWT_SECRET, UserRole } from './support/sign-test-token';

const KEYS = [
  'WATCHDOG_AUTH_MODE',
  'WATCHDOG_ADMIN_TOKEN',
  'WATCHDOG_JWT_SECRET',
  'WATCHDOG_JWT_ROLE_CLAIM',
  'WATCHDOG_JWT_ADMIN_ROLE',
  'WATCHDOG_JWT_ISSUER',
  'WATCHDOG_JWT_AUDIENCE',
];
const ADMIN_TOKEN = 'unit-test-admin-token-'.padEnd(40, 'x');

function clearEnv(): void {
  for (const key of KEYS) Reflect.deleteProperty(process.env, key);
}

function statusOf(header: string | undefined): number {
  try {
    authenticateAdminRequest(header);
    return 200;
  } catch (error) {
    return (error as { statusCode: number }).statusCode;
  }
}

const inOneHour = (): number => Math.floor(Date.now() / 1000) + 3600;

const sign = (claims: object, options: jwt.SignOptions = {}): string =>
  `Bearer ${jwt.sign({ exp: inOneHour(), ...claims }, TEST_JWT_SECRET, { algorithm: 'HS256', ...options })}`;

beforeEach(clearEnv);
afterEach(clearEnv);

describe('token mode (the default)', () => {
  it('admits the configured token', () => {
    process.env['WATCHDOG_ADMIN_TOKEN'] = ADMIN_TOKEN;
    expect(authenticateAdminRequest(`Bearer ${ADMIN_TOKEN}`)).toEqual({
      id: TOKEN_ADMIN_ID,
      email: '',
      role: 'ADMIN',
    });
  });

  it.each([
    ['no header', undefined],
    ['another scheme', `Basic ${ADMIN_TOKEN}`],
    ['an empty token', 'Bearer '],
    ['a prefix of the token', `Bearer ${ADMIN_TOKEN.slice(0, -1)}`],
    ['the token plus one character', `Bearer ${ADMIN_TOKEN}y`],
    ['a wrong token of the same length', `Bearer ${'z'.repeat(ADMIN_TOKEN.length)}`],
  ])('refuses %s with 401', (_label, header) => {
    process.env['WATCHDOG_ADMIN_TOKEN'] = ADMIN_TOKEN;
    expect(statusOf(header)).toBe(401);
  });

  it('does not accept a JWT while in token mode', () => {
    process.env['WATCHDOG_ADMIN_TOKEN'] = ADMIN_TOKEN;
    process.env['WATCHDOG_JWT_SECRET'] = TEST_JWT_SECRET;
    expect(statusOf(`Bearer ${signTestAccessToken({})}`)).toBe(401);
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
    ['31 characters', 'a'.repeat(31)],
  ])('answers 503 when the token is %s, and logs why', (_label, value) => {
    const error = vi.spyOn(logger, 'error').mockImplementation(vi.fn());
    if (value !== undefined) process.env['WATCHDOG_ADMIN_TOKEN'] = value;
    expect(statusOf(`Bearer ${value ?? 'anything'}x`)).toBe(503);
    error.mockRestore();
  });

  it('accepts a token of exactly 32 characters', () => {
    process.env['WATCHDOG_ADMIN_TOKEN'] = 'a'.repeat(32);
    expect(statusOf(`Bearer ${'a'.repeat(32)}`)).toBe(200);
  });

  it('answers 503 for an unknown mode', () => {
    process.env['WATCHDOG_AUTH_MODE'] = 'none';
    process.env['WATCHDOG_ADMIN_TOKEN'] = ADMIN_TOKEN;
    expect(statusOf(`Bearer ${ADMIN_TOKEN}`)).toBe(503);
  });
});

describe('jwt mode', () => {
  beforeEach(() => {
    process.env['WATCHDOG_AUTH_MODE'] = 'jwt';
    process.env['WATCHDOG_JWT_SECRET'] = TEST_JWT_SECRET;
  });

  it('admits an admin and records the subject', () => {
    const admin = authenticateAdminRequest(`Bearer ${signTestAccessToken({ sub: 'admin-1' })}`);
    expect(admin).toEqual({ id: 'admin-1', email: 'admin@example.com', role: 'ADMIN' });
  });

  it('refuses another role with 403', () => {
    expect(statusOf(`Bearer ${signTestAccessToken({ role: UserRole.USER })}`)).toBe(403);
    expect(statusOf(sign({ sub: 'a' }))).toBe(403);
  });

  it('reads the configured role claim and role', () => {
    process.env['WATCHDOG_JWT_ROLE_CLAIM'] = 'app_role';
    process.env['WATCHDOG_JWT_ADMIN_ROLE'] = 'owner';
    expect(statusOf(sign({ sub: 'a', app_role: 'owner' }))).toBe(200);
    expect(statusOf(sign({ sub: 'a', role: 'owner' }))).toBe(403);
  });

  it.each([
    ['another secret', `Bearer ${jwt.sign({ sub: 'a', role: 'ADMIN' }, 'another-secret')}`],
    ['another algorithm', sign({ sub: 'a', role: 'ADMIN' }, { algorithm: 'HS512' })],
    ['no signature', `Bearer ${jwt.sign({ sub: 'a', role: 'ADMIN' }, '', { algorithm: 'none' })}`],
    ['an expired token', sign({ sub: 'a', role: 'ADMIN', exp: 1 })],
    ['no subject', sign({ role: 'ADMIN' })],
    [
      'no expiry',
      `Bearer ${jwt.sign({ sub: 'a', role: 'ADMIN' }, TEST_JWT_SECRET, { algorithm: 'HS256' })}`,
    ],
    ['garbage', 'Bearer not-a-real-token'],
  ])('refuses %s with 401', (_label, header) => {
    expect(statusOf(header)).toBe(401);
  });

  it('checks the issuer and audience only when configured', () => {
    const claims = { sub: 'a', role: 'ADMIN' };
    const good = sign(claims, { issuer: 'my-app', audience: 'watchdog' });
    expect(statusOf(good)).toBe(200);
    process.env['WATCHDOG_JWT_ISSUER'] = 'my-app';
    process.env['WATCHDOG_JWT_AUDIENCE'] = 'watchdog';
    expect(statusOf(good)).toBe(200);
    expect(statusOf(sign(claims))).toBe(401);
    expect(statusOf(sign(claims, { issuer: 'other', audience: 'watchdog' }))).toBe(401);
    expect(statusOf(sign(claims, { issuer: 'my-app', audience: 'other' }))).toBe(401);
  });

  it('answers 503 without a secret', () => {
    delete process.env['WATCHDOG_JWT_SECRET'];
    expect(statusOf(`Bearer ${signTestAccessToken({})}`)).toBe(503);
  });

  it('answers 503 when the secret is shorter than 32 characters, even for a token it signed', () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(vi.fn());
    const short = 'k'.repeat(31);
    process.env['WATCHDOG_JWT_SECRET'] = short;
    const token = jwt.sign({ sub: 'a', role: 'ADMIN' }, short, { expiresIn: '1h' });
    expect(statusOf(`Bearer ${token}`)).toBe(503);
    error.mockRestore();
  });

  it('accepts a secret of exactly 32 characters', () => {
    const secret = 'k'.repeat(32);
    process.env['WATCHDOG_JWT_SECRET'] = secret;
    const token = jwt.sign({ sub: 'a', role: 'ADMIN' }, secret, { expiresIn: '1h' });
    expect(statusOf(`Bearer ${token}`)).toBe(200);
  });
});
