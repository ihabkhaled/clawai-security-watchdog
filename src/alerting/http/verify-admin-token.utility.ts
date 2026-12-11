// The one place this service imports `jsonwebtoken` (every third-party library is wrapped).
import { createHash, timingSafeEqual } from 'node:crypto';

import jwt from 'jsonwebtoken';

import type { JwtAuthConfig } from './auth-config';

/** Constant-time comparison. Both sides are hashed first, so the length leaks nothing either. */
export function matchesAdminToken(presented: string, expected: string): boolean {
  const digest = (value: string): Buffer => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(presented), digest(expected));
}

export interface VerifiedJwt {
  subject: string;
  email: string;
  /** The value of the configured role claim; empty when the token has none. */
  role: string;
}

/**
 * Verifies a JWT: HS256 only, signature, expiry, and the issuer and audience when configured.
 * A token without a `sub` or without a numeric `exp` is refused: `jsonwebtoken` only checks an
 * expiry that is there. Throws `jwt.JsonWebTokenError` on anything invalid.
 */
export function verifyAdminJwt(token: string, config: JwtAuthConfig): VerifiedJwt {
  const decoded = jwt.verify(token, config.secret, {
    algorithms: ['HS256'],
    ...(config.issuer === null ? {} : { issuer: config.issuer }),
    ...(config.audience === null ? {} : { audience: config.audience }),
  });
  if (typeof decoded !== 'object' || typeof decoded.sub !== 'string' || decoded.sub === '') {
    throw new jwt.JsonWebTokenError('The token has no subject');
  }
  if (typeof decoded.exp !== 'number') {
    throw new jwt.JsonWebTokenError('The token has no expiry');
  }
  const claims = decoded as Record<string, unknown>;
  const role = claims[config.roleClaim];
  const email = claims['email'];
  return {
    subject: decoded.sub,
    email: typeof email === 'string' ? email : '',
    role: typeof role === 'string' ? role : '',
  };
}

/**
 * The subject of a token that really was signed with our secret, whatever else is wrong with it
 * (expired, another audience), or null for a forged or unreadable one. NOT an authentication: it
 * only tells a signed-in browser with a stale token from somebody guessing, so the first is never
 * counted as an attack. Every route still runs `verifyAdminJwt`.
 */
export function readSignedSubject(token: string, secret: string): string | null {
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'], ignoreExpiration: true });
    return typeof decoded === 'object' && typeof decoded.sub === 'string' && decoded.sub !== ''
      ? decoded.sub
      : null;
  } catch {
    return null;
  }
}
