import { describe, expect, it } from 'vitest';
import { parseNginxErrorLine } from '../nginx-error-log.parser';

describe('parseNginxErrorLine', () => {
  it('parses a standard nginx error line', () => {
    const line =
      '2026/12/05 13:45:01 [error] 123#0: *456 connect() failed, client: 192.0.2.4, server: app.local';
    const parsed = parseNginxErrorLine(line);
    expect(parsed).not.toBeNull();
    expect(parsed?.level).toBe('error');
    expect(parsed?.pid).toBe(123);
    expect(parsed?.message).toContain('connect() failed');
    expect(parsed?.time?.toISOString()).toBe('2026-12-05T13:45:01.000Z');
  });

  it('returns null for a non-matching line', () => {
    expect(parseNginxErrorLine('not an nginx error line')).toBeNull();
  });
});
