import { describe, expect, it } from 'vitest';

import { assertSafeRequestUrl, declaredHost } from '../index';

const check = (url: string, configured = url): URL =>
  assertSafeRequestUrl(url, declaredHost(configured));

describe('assertSafeRequestUrl', () => {
  it('allows the configured host over http and https', () => {
    expect(check('http://app:3000/session', 'http://app:3000').host).toBe('app:3000');
    expect(check('https://app.example.com/session').hostname).toBe('app.example.com');
  });

  it.each([
    'file:///etc/passwd',
    'data:text/plain,hi',
    'https://user:pw@app.example.com/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::ffff:169.254.169.254]/',
    'http://metadata.google.internal./',
    'not a url',
  ])('refuses %s', (url) => {
    expect(() => check(url)).toThrow();
  });

  it('refuses a host that is not the configured one', () => {
    expect(() => check('https://evil.example.com/', 'https://app.example.com')).toThrow();
    expect(() => assertSafeRequestUrl('https://app.example.com/', new Set())).toThrow();
  });
});
