import { logger } from '../../shared/logger';
import type { AuthenticatedAdmin } from '../types/alerting.types';
import { loadAdminAuthConfig, type AdminAuthConfig } from './auth-config';
import { HttpError } from './http-error';
import { lookupSessionState, type SessionStateLookup } from './session-state-lookup';
import { matchesAdminToken, verifyAdminJwt, type VerifiedJwt } from './verify-admin-token.utility';

/** The identity recorded on actions taken with the shared admin token, which names no person. */
export const TOKEN_ADMIN_ID = 'admin-token';

const loggedReasons = new Set<string>();

/** Says in the log, once per reason, why the admin API is refusing everyone. */
export function warnIfAdminAuthUnavailable(config: AdminAuthConfig = loadAdminAuthConfig()): void {
  if (config.mode !== 'unavailable' || loggedReasons.has(config.reason)) return;
  loggedReasons.add(config.reason);
  logger.error({ reason: config.reason }, 'the admin API is disabled and answers 503');
}

function parseBearerToken(authorizationHeader: string | undefined): string {
  if (authorizationHeader === undefined) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Missing authorization header');
  }
  const parts = authorizationHeader.split(' ');
  const token = parts[1];
  if (parts.length !== 2 || parts[0] !== 'Bearer' || token === undefined || token === '') {
    throw new HttpError(401, 'UNAUTHORIZED', 'Invalid authorization header format');
  }
  return token;
}

/**
 * The admin guard of every route. `WATCHDOG_AUTH_MODE=token` compares the bearer token with
 * `WATCHDOG_ADMIN_TOKEN`; `jwt` verifies a token your application issued and requires the admin
 * role. An unusable configuration answers 503, never an open door.
 */
export function authenticateAdminRequest(
  authorizationHeader: string | undefined,
): AuthenticatedAdmin {
  const token = parseBearerToken(authorizationHeader);
  const config = loadAdminAuthConfig();
  if (config.mode === 'unavailable') {
    warnIfAdminAuthUnavailable(config);
    throw new HttpError(503, 'AUTH_UNAVAILABLE', 'Authentication is not configured');
  }

  if (config.mode === 'token') {
    if (!matchesAdminToken(token, config.token)) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Invalid or expired token');
    }
    return { id: TOKEN_ADMIN_ID, email: '', role: 'ADMIN' };
  }

  let verified: VerifiedJwt;
  try {
    verified = verifyAdminJwt(token, config);
  } catch {
    throw new HttpError(401, 'UNAUTHORIZED', 'Invalid or expired token');
  }
  if (verified.role !== config.adminRole) {
    throw new HttpError(403, 'FORBIDDEN', 'Admin role required');
  }
  return { id: verified.subject, email: verified.email, role: verified.role };
}

/**
 * {@link authenticateAdminRequest} plus what a signature cannot prove: in jwt mode with
 * `WATCHDOG_SESSION_CHECK_URL` set, the application must still accept the token. An unanswerable
 * check refuses (503).
 */
export async function authenticateLiveAdmin(
  authorizationHeader: string | undefined,
  lookup: SessionStateLookup = lookupSessionState,
): Promise<AuthenticatedAdmin> {
  const admin = authenticateAdminRequest(authorizationHeader);
  if (loadAdminAuthConfig().mode !== 'jwt') {
    return admin;
  }
  const state = await lookup(parseBearerToken(authorizationHeader));
  if (state.revoked) {
    throw new HttpError(401, 'SESSION_REVOKED', 'Session revoked');
  }
  return admin;
}
