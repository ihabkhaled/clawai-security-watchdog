/**
 * Configuration of the admin API's authentication. Read on every request, so a test (or a restart
 * with a corrected value) never meets a cached answer.
 */

export const ADMIN_TOKEN_MIN_LENGTH = 32;
/** A short HS256 secret can be guessed offline from any one token. */
export const JWT_SECRET_MIN_LENGTH = 32;

export interface TokenAuthConfig {
  mode: 'token';
  token: string;
}

export interface JwtAuthConfig {
  mode: 'jwt';
  secret: string;
  roleClaim: string;
  adminRole: string;
  issuer: string | null;
  audience: string | null;
}

/** `unavailable` means the admin API answers 503; `reason` goes to the log, never to the caller. */
export type AdminAuthConfig =
  TokenAuthConfig | JwtAuthConfig | { mode: 'unavailable'; reason: string };

function read(name: string): string {
  // `name` is always a literal from this file's call sites.
  // eslint-disable-next-line security/detect-object-injection
  return process.env[name]?.trim() ?? '';
}

function loadTokenAuth(): AdminAuthConfig {
  const token = read('WATCHDOG_ADMIN_TOKEN');
  if (token.length < ADMIN_TOKEN_MIN_LENGTH) {
    const problem = token.length === 0 ? 'is not set' : 'is too short';
    return {
      mode: 'unavailable',
      reason: `WATCHDOG_ADMIN_TOKEN ${problem}: set at least ${ADMIN_TOKEN_MIN_LENGTH} characters`,
    };
  }
  return { mode: 'token', token };
}

function loadJwtAuth(): AdminAuthConfig {
  const secret = read('WATCHDOG_JWT_SECRET');
  if (secret.length < JWT_SECRET_MIN_LENGTH) {
    const problem = secret.length === 0 ? 'is not set' : 'is too short';
    return {
      mode: 'unavailable',
      reason: `WATCHDOG_AUTH_MODE=jwt but WATCHDOG_JWT_SECRET ${problem}: set at least ${JWT_SECRET_MIN_LENGTH} characters`,
    };
  }
  return {
    mode: 'jwt',
    secret,
    roleClaim: read('WATCHDOG_JWT_ROLE_CLAIM') || 'role',
    adminRole: read('WATCHDOG_JWT_ADMIN_ROLE') || 'ADMIN',
    issuer: read('WATCHDOG_JWT_ISSUER') || null,
    audience: read('WATCHDOG_JWT_AUDIENCE') || null,
  };
}

/** `WATCHDOG_AUTH_MODE`: `token` (default) or `jwt`. Anything else refuses every request. */
export function loadAdminAuthConfig(): AdminAuthConfig {
  const mode = read('WATCHDOG_AUTH_MODE') || 'token';
  if (mode === 'token') return loadTokenAuth();
  if (mode === 'jwt') return loadJwtAuth();
  return { mode: 'unavailable', reason: 'WATCHDOG_AUTH_MODE must be "token" or "jwt"' };
}

/** `WATCHDOG_SESSION_CHECK_URL` (jwt mode only). Null means no live session check. */
export function getSessionCheckUrl(): string | null {
  return read('WATCHDOG_SESSION_CHECK_URL') || null;
}
