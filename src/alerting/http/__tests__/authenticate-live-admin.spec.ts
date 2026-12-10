import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  handleAckAlert,
  handleListActions,
  handleListAlerts,
  handleListHeartbeats,
} from '../admin-watchdog-alerts.routes';
import { authenticateLiveAdmin } from '../authenticate-admin-request';
import { HttpError } from '../http-error';
import type { SessionStateLookup } from '../session-state-lookup';
import { FakeAlertStore } from '../../__tests__/support/fake-alert-store';
import type { WatchdogDashboardReaderPort } from '../../types/ports.types';
import { TEST_JWT_SECRET, signTestAccessToken, UserRole } from './support/sign-test-token';

const reader: WatchdogDashboardReaderPort = {
  listHeartbeats: async () => [],
  listActions: async () => [],
};

const token = (): string => signTestAccessToken({ role: UserRole.ADMIN, sub: 'admin-9' });
const header = (): string => `Bearer ${token()}`;

const live: SessionStateLookup = async () => ({ revoked: false });
const revoked: SessionStateLookup = async () => ({ revoked: true });
const unreachable: SessionStateLookup = async () => {
  throw new HttpError(503, 'SESSION_CHECK_UNAVAILABLE', 'down');
};

describe('authenticateLiveAdmin', () => {
  beforeEach(() => {
    process.env['WATCHDOG_AUTH_MODE'] = 'jwt';
    process.env['WATCHDOG_JWT_SECRET'] = TEST_JWT_SECRET;
  });
  afterEach(() => {
    delete process.env['WATCHDOG_AUTH_MODE'];
    delete process.env['WATCHDOG_JWT_SECRET'];
  });

  it('asks about the presented token and admits a live one', async () => {
    const lookup = vi.fn(live);
    const bearer = token();
    const admin = await authenticateLiveAdmin(`Bearer ${bearer}`, lookup);
    expect(lookup).toHaveBeenCalledWith(bearer);
    expect(admin.id).toBe('admin-9');
  });

  it('asks nothing in token mode', async () => {
    process.env['WATCHDOG_AUTH_MODE'] = 'token';
    process.env['WATCHDOG_ADMIN_TOKEN'] = 'a'.repeat(32);
    const lookup = vi.fn(revoked);
    await expect(authenticateLiveAdmin(`Bearer ${'a'.repeat(32)}`, lookup)).resolves.toMatchObject({
      role: 'ADMIN',
    });
    expect(lookup).not.toHaveBeenCalled();
    delete process.env['WATCHDOG_ADMIN_TOKEN'];
  });

  it('refuses a revoked session with 401 even though the token is still signed', async () => {
    await expect(authenticateLiveAdmin(header(), revoked)).rejects.toMatchObject({
      statusCode: 401,
      errorCode: 'SESSION_REVOKED',
    });
  });

  it('refuses when the session cannot be checked, never admits', async () => {
    await expect(authenticateLiveAdmin(header(), unreachable)).rejects.toMatchObject({
      statusCode: 503,
    });
  });

  it('does not ask about a request that failed the local checks', async () => {
    const lookup = vi.fn(live);
    await expect(authenticateLiveAdmin(undefined, lookup)).rejects.toMatchObject({
      statusCode: 401,
    });
    const user = `Bearer ${signTestAccessToken({ role: UserRole.USER })}`;
    await expect(authenticateLiveAdmin(user, lookup)).rejects.toMatchObject({ statusCode: 403 });
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe('a revoked session is refused on all four dashboard routes', () => {
  beforeEach(() => {
    process.env['WATCHDOG_AUTH_MODE'] = 'jwt';
    process.env['WATCHDOG_JWT_SECRET'] = TEST_JWT_SECRET;
  });
  afterEach(() => {
    delete process.env['WATCHDOG_AUTH_MODE'];
    delete process.env['WATCHDOG_JWT_SECRET'];
  });

  const calls: Array<[string, (lookup: SessionStateLookup) => Promise<unknown>]> = [
    ['alerts', (l) => handleListAlerts(header(), null, new FakeAlertStore(), l)],
    ['ack', (l) => handleAckAlert(header(), 'abc', new FakeAlertStore(), l)],
    ['heartbeats', (l) => handleListHeartbeats(header(), reader, l)],
    ['actions', (l) => handleListActions(header(), null, reader, l)],
  ];

  it.each(calls)('%s: 401 when revoked, 503 when unverifiable', async (_name, call) => {
    await expect(call(revoked)).rejects.toMatchObject({ statusCode: 401 });
    await expect(call(unreachable)).rejects.toMatchObject({ statusCode: 503 });
  });
});
