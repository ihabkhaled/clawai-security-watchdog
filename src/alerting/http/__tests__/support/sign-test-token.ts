import jwt from 'jsonwebtoken';

export const TEST_JWT_SECRET = 'test-secret-do-not-use-in-production';

/** The roles tests sign tokens with. `ADMIN` is the default admin role. */
export enum UserRole {
  ADMIN = 'ADMIN',
  USER = 'USER',
  OPERATOR = 'OPERATOR',
  VIEWER = 'VIEWER',
}

/** Signs an HS256 token as an application would, for HTTP-layer tests only. */
export function signTestAccessToken(overrides: {
  sub?: string;
  email?: string;
  role?: UserRole;
}): string {
  return jwt.sign(
    {
      sub: overrides.sub ?? 'user-1',
      email: overrides.email ?? 'admin@example.com',
      role: overrides.role ?? UserRole.ADMIN,
    },
    TEST_JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' },
  );
}
