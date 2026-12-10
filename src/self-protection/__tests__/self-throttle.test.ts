import { describe, expect, it } from 'vitest';
import { SelfRequestThrottle } from '../self-throttle';

describe('SelfRequestThrottle', () => {
  it('allows requests under the limit', () => {
    const throttle = new SelfRequestThrottle({ windowMs: 1_000, maxRequestsPerWindow: 3 });
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(true);
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(true);
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(true);
  });

  it('blocks requests once the per-window limit is exceeded (self-defense against flooding)', () => {
    const throttle = new SelfRequestThrottle({ windowMs: 1_000, maxRequestsPerWindow: 2 });
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(true);
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(true);
    const third = throttle.recordRequest('192.0.2.4');
    expect(third.allowed).toBe(false);
    expect(third.retryAfterMs).toBeGreaterThan(0);
  });

  it('tracks each key independently', () => {
    const throttle = new SelfRequestThrottle({ windowMs: 1_000, maxRequestsPerWindow: 1 });
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(true);
    expect(throttle.recordRequest('198.51.100.8').allowed).toBe(true);
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(false);
  });

  it('resets the window after it elapses', () => {
    let now = 0;
    const throttle = new SelfRequestThrottle({
      windowMs: 1_000,
      maxRequestsPerWindow: 1,
      now: () => now,
    });
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(true);
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(false);

    now = 1_001;
    expect(throttle.recordRequest('192.0.2.4').allowed).toBe(true);
  });

  it('isFlooding reports the current state without consuming a slot', () => {
    const throttle = new SelfRequestThrottle({ windowMs: 1_000, maxRequestsPerWindow: 1 });
    expect(throttle.isFlooding('192.0.2.4')).toBe(false);
    throttle.recordRequest('192.0.2.4');
    throttle.recordRequest('192.0.2.4');
    expect(throttle.isFlooding('192.0.2.4')).toBe(true);
  });
});
