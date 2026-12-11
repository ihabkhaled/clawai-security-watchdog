/**
 * Bait addresses. You pick them: addresses where nothing real lives and nothing on your site links
 * to, so a request for one was guessed. Your web server answers them itself
 * (`deploy/nginx/security-watchdog-decoys.conf`). Never use a real route, and never put one in
 * robots.txt, a sitemap or a page. Both lists empty = no decoys are watched.
 */
export interface DecoyPaths {
  /** Answered with a static sign-in form that submits nothing. */
  login: readonly string[];
  /** Answered 403: looks like a file is there, gives nothing. */
  file: readonly string[];
}

function list(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((path) => path.trim().toLowerCase())
    .filter((path) => path.startsWith('/') && path.length > 1)
    .map((path) => (path.endsWith('/') ? path.slice(0, -1) : path));
}

export function loadDecoyPaths(env: NodeJS.ProcessEnv = process.env): DecoyPaths {
  return {
    login: list(env['WATCHDOG_DECOY_LOGIN_PATHS']),
    file: list(env['WATCHDOG_DECOY_FILE_PATHS']),
  };
}
