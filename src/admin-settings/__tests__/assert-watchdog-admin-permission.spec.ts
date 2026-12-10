import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  signTestAccessToken,
  TEST_JWT_SECRET,
  UserRole,
} from '../../alerting/http/__tests__/support/sign-test-token';
import { assertWatchdogAdminPermission } from '../auth/assert-watchdog-admin-permission';
import { WatchdogHttpError } from '../types/http-route.types';

describe('assertWatchdogAdminPermission', () => {
  beforeEach(() => {
    process.env['WATCHDOG_AUTH_MODE'] = 'jwt';
    process.env['WATCHDOG_JWT_SECRET'] = TEST_JWT_SECRET;
  });
  afterEach(() => {
    delete process.env['WATCHDOG_AUTH_MODE'];
    delete process.env['WATCHDOG_JWT_SECRET'];
  });

  it('returns the admin', async () => {
    const token = signTestAccessToken({ sub: 'admin-1' });
    await expect(assertWatchdogAdminPermission(`Bearer ${token}`)).resolves.toEqual({
      id: 'admin-1',
      role: 'ADMIN',
      email: 'admin@example.com',
    });
  });

  it.each([
    ['no header', undefined, 401],
    ['another scheme', 'NotBearer token', 401],
    ['garbage', 'Bearer garbage', 401],
    ['a non-admin', `Bearer ${signTestAccessToken({ role: UserRole.USER })}`, 403],
  ])('refuses %s with the settings error type', async (_label, header, status) => {
    const refusal = assertWatchdogAdminPermission(header);
    await expect(refusal).rejects.toBeInstanceOf(WatchdogHttpError);
    await expect(refusal).rejects.toMatchObject({ status });
  });

  it('answers 503 when authentication is not configured', async () => {
    delete process.env['WATCHDOG_JWT_SECRET'];
    await expect(assertWatchdogAdminPermission('Bearer x')).rejects.toMatchObject({ status: 503 });
  });
});
