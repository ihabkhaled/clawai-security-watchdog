import { afterEach, describe, expect, it } from 'vitest';
import { getDashboardUrl, getDigestIntervalMs, getEmailConfig } from '../config';

const ENV_KEYS = [
  'WATCHDOG_ALERT_DIGEST_INTERVAL_MS',
  'WATCHDOG_EMAIL_ENABLED',
  'WATCHDOG_EMAIL_PROVIDER',
  'WATCHDOG_SMTP_HOST',
  'WATCHDOG_SMTP_USER',
  'WATCHDOG_SMTP_PASS',
  'WATCHDOG_EMAIL_FROM',
  'WATCHDOG_EMAIL_TO',
] as const;

describe('getDigestIntervalMs', () => {
  afterEach(() => {
    delete process.env['WATCHDOG_ALERT_DIGEST_INTERVAL_MS'];
  });

  it('defaults to one day when unset', () => {
    expect(getDigestIntervalMs()).toBe(24 * 60 * 60 * 1000);
  });

  it('reads a configured positive integer', () => {
    process.env['WATCHDOG_ALERT_DIGEST_INTERVAL_MS'] = '900000';
    expect(getDigestIntervalMs()).toBe(900_000);
  });

  it('falls back to the default on a non-numeric or non-positive value', () => {
    process.env['WATCHDOG_ALERT_DIGEST_INTERVAL_MS'] = 'not-a-number';
    expect(getDigestIntervalMs()).toBe(24 * 60 * 60 * 1000);
    process.env['WATCHDOG_ALERT_DIGEST_INTERVAL_MS'] = '-5';
    expect(getDigestIntervalMs()).toBe(24 * 60 * 60 * 1000);
  });
});

describe('getEmailConfig', () => {
  afterEach(() => {
    for (const key of ENV_KEYS) {
      Reflect.deleteProperty(process.env, key);
    }
  });

  it('returns null when email delivery is not fully configured', () => {
    expect(getEmailConfig()).toBeNull();
  });

  it('returns the SMTP config when every required var is set', () => {
    process.env['WATCHDOG_EMAIL_ENABLED'] = 'true';
    process.env['WATCHDOG_EMAIL_PROVIDER'] = 'smtp';
    process.env['WATCHDOG_SMTP_HOST'] = 'smtp.example.com';
    process.env['WATCHDOG_SMTP_USER'] = 'mailer';
    process.env['WATCHDOG_SMTP_PASS'] = 'secret';
    process.env['WATCHDOG_EMAIL_FROM'] = 'watchdog@example.com';
    process.env['WATCHDOG_EMAIL_TO'] = 'ops@example.com';

    expect(getEmailConfig()).toEqual({
      smtp: { host: 'smtp.example.com', port: 587, secure: false, user: 'mailer', pass: 'secret' },
      from: 'watchdog@example.com',
      to: 'ops@example.com',
    });
  });
});

describe('getPublicUrl and getDashboardUrl', () => {
  afterEach(() => {
    delete process.env['WATCHDOG_PUBLIC_URL'];
  });

  it('points at the local dashboard until WATCHDOG_PUBLIC_URL is set', () => {
    expect(getDashboardUrl()).toBe('http://localhost:8080/alerts');
    process.env['WATCHDOG_PUBLIC_URL'] = 'https://watchdog.example.com';
    expect(getDashboardUrl()).toBe('https://watchdog.example.com/alerts');
  });
});
