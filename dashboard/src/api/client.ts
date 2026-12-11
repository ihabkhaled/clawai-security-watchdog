import { endSession, getToken } from './session';

export const API_BASE = '/api/admin/watchdog';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** These 503s mean "try again"; every other one means the service has no way to check a token. */
const RETRY_CODES: ReadonlySet<string> = new Set([
  'SESSION_CHECK_UNAVAILABLE',
  'AI_CATALOG_UNAVAILABLE',
]);

export function isNotConfigured(error: ApiError): boolean {
  return error.status === 503 && !RETRY_CODES.has(error.code);
}

async function readError(response: Response): Promise<ApiError> {
  let code = '';
  let message = '';
  try {
    const body = (await response.json()) as { errorCode?: unknown; message?: unknown };
    if (typeof body.errorCode === 'string') code = body.errorCode;
    if (typeof body.message === 'string') message = body.message;
  } catch {
    // A proxy error page, not JSON.
  }
  return new ApiError(response.status, code, message);
}

export async function send(path: string, token: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = { authorization: `Bearer ${token}` };
  const init: RequestInit = { headers, cache: 'no-store', credentials: 'omit', redirect: 'error' };
  if (body !== undefined) {
    init.method = 'POST';
    headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new ApiError(0, 'NETWORK', 'The watchdog service could not be reached.');
  }
  if (!response.ok) throw await readError(response);
  return response;
}

/** A signed-in request. A refused token or an unconfigured service goes back to the sign-in page. */
export async function request(path: string, body?: unknown): Promise<Response> {
  const token = getToken();
  if (token === null) {
    endSession('signed-out');
    throw new ApiError(401, 'UNAUTHORIZED', 'Not signed in');
  }
  try {
    return await send(path, token, body);
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401 || error.status === 403) endSession('refused');
      else if (isNotConfigured(error)) endSession('not-configured');
    }
    throw error;
  }
}

export async function getJson<T>(path: string): Promise<T> {
  const response = await request(path);
  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError(response.status, 'MALFORMED', 'The answer was not readable.');
  }
}

/** A body is always sent, because the service reads JSON on its POST routes. */
export async function postJson(path: string, body: unknown = {}): Promise<unknown> {
  const response = await request(path, body);
  return response.json().catch(() => null);
}
