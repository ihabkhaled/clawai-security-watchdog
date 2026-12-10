import { assertSafeRequestUrl, declaredHost } from '../../shared/vendor/url-guard/index';
import { getSessionCheckUrl } from './auth-config';
import { HttpError } from './http-error';

/** What a signed token cannot say about itself: whether the application still accepts it. */
export interface SessionState {
  revoked: boolean;
}

export type SessionStateLookup = (bearerToken: string) => Promise<SessionState>;

const LOOKUP_TIMEOUT_MS = 3_000;

function unavailable(): HttpError {
  return new HttpError(
    503,
    'SESSION_CHECK_UNAVAILABLE',
    'The session could not be checked right now. Please try again.',
  );
}

/**
 * Asks `WATCHDOG_SESSION_CHECK_URL` about a token: `GET` with the same bearer token. 200 means the
 * session is live, 401 or 403 means it is revoked, anything else (or no answer) refuses with 503.
 * With no URL configured there is nothing to ask.
 */
export async function lookupSessionState(
  bearerToken: string,
  timeoutMs = LOOKUP_TIMEOUT_MS,
): Promise<SessionState> {
  const url = getSessionCheckUrl();
  if (url === null) {
    return { revoked: false };
  }
  try {
    const response = await fetch(assertSafeRequestUrl(url, declaredHost(url)), {
      method: 'GET',
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: 'error',
    });
    await response.body?.cancel();
    if (response.status === 200) {
      return { revoked: false };
    }
    if (response.status === 401 || response.status === 403) {
      return { revoked: true };
    }
    throw unavailable();
  } catch (error) {
    throw error instanceof HttpError ? error : unavailable();
  }
}
