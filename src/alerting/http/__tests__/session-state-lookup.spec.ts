import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpError } from '../http-error';
import { lookupSessionState } from '../session-state-lookup';

const fetchMock = vi.fn();
const URL_ENV = 'WATCHDOG_SESSION_CHECK_URL';

describe('lookupSessionState', () => {
  beforeEach(() => {
    process.env[URL_ENV] = 'http://app:3000/session';
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(process.env, URL_ENV);
  });

  it('sends the same bearer token and follows no redirect', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    await expect(lookupSessionState('the-token')).resolves.toEqual({ revoked: false });

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(String(url)).toBe('http://app:3000/session');
    expect(init.headers).toEqual({ Authorization: 'Bearer the-token' });
    expect(init.redirect).toBe('error');
  });

  it.each([401, 403])('says revoked on %i', async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }));
    await expect(lookupSessionState('t')).resolves.toEqual({ revoked: true });
  });

  it.each([201, 204, 302, 404, 500])('refuses (503) on %i', async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }));
    await expect(lookupSessionState('t')).rejects.toMatchObject({
      statusCode: 503,
      errorCode: 'SESSION_CHECK_UNAVAILABLE',
    });
  });

  it('refuses (503) when the application cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(lookupSessionState('t')).rejects.toBeInstanceOf(HttpError);
  });

  it('refuses (503) a URL that is not safe to call', async () => {
    process.env[URL_ENV] = 'http://169.254.169.254/';
    await expect(lookupSessionState('t')).rejects.toMatchObject({ statusCode: 503 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks nobody when no URL is configured', async () => {
    vi.stubEnv(URL_ENV, '');
    await expect(lookupSessionState('t')).resolves.toEqual({ revoked: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
