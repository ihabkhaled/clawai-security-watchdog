import { authenticateLiveAdmin } from '../../alerting/http/authenticate-admin-request.js';
import { HttpError } from '../../alerting/http/http-error.js';
import { WatchdogHttpError } from '../types/http-route.types.js';
import type { AuthenticatedUser } from '../types/authenticated-user.type.js';

/**
 * The settings routes use the same admin guard as every other route (an admin is an admin); only
 * the error type differs.
 */
export async function assertWatchdogAdminPermission(
  authorizationHeader: string | undefined,
): Promise<AuthenticatedUser> {
  try {
    const admin = await authenticateLiveAdmin(authorizationHeader);
    return { id: admin.id, role: admin.role, email: admin.email };
  } catch (error) {
    if (error instanceof HttpError) {
      throw new WatchdogHttpError(error.statusCode, error.errorCode, error.message);
    }
    throw error;
  }
}
