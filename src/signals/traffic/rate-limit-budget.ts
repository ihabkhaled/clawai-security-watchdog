/**
 * Which budget a 429 came out of. nginx does not log the zone that refused, so the route decides:
 * your sign-in paths, then the routes you name in `WATCHDOG_RATE_LIMIT_ROUTES`, then a verified
 * crawler, a static file, or everything else.
 */
import { loadLogWatcherConfig } from '../../watchers/log/config';
import { isLoginRequest } from '../../watchers/log/detectors/credential-attack.detector';
import type { ParsedNginxAccessLine } from '../../watchers/log/types';

/**
 * `edge`: nginx's request limiter. `connections`: nginx's per-address connection cap.
 * `service`: nginx passed the request on and the application itself answered 429.
 */
export type RateLimitLayer = 'edge' | 'connections' | 'service';

export interface RateLimitHit {
  budget: string;
  layer: RateLimitLayer;
}

export interface BudgetRoutes {
  loginPaths: readonly string[];
  /** First match wins, so list a narrow prefix before the one that holds it. */
  named: readonly { budget: string; prefix: string }[];
}

export const CONNECTION_BUDGET = 'connection-cap';
export const GENERAL_BUDGET = 'general';
export const SIGN_IN_BUDGET = 'sign-in';
export const CRAWLER_BUDGET = 'crawler';
export const STATIC_BUDGET = 'static';

const STATIC_ASSET =
  /^\/(?:_next\/static|static|assets|fonts)\/|^\/[^/]+\.(?:png|jpe?g|webp|avif|svg|ico|woff2?|css|js)$/i;

/** `WATCHDOG_RATE_LIMIT_ROUTES`: `name=/path/prefix` pairs, comma separated. */
export function loadBudgetRoutes(env: NodeJS.ProcessEnv = process.env): BudgetRoutes {
  const named = (env['WATCHDOG_RATE_LIMIT_ROUTES'] ?? '').split(',').flatMap((pair) => {
    const [budget = '', prefix = ''] = pair.split('=').map((part) => part.trim());
    return budget !== '' && prefix.startsWith('/') ? [{ budget: budget.slice(0, 40), prefix }] : [];
  });
  return { loginPaths: loadLogWatcherConfig().loginPaths, named };
}

export function edgeBudgetFor(
  method: string,
  target: string,
  crawlerVerdict: string,
  routes: BudgetRoutes,
): string {
  if (isLoginRequest({ method, path: target }, routes.loginPaths)) return SIGN_IN_BUDGET;
  const path = target.split('?')[0] ?? '';
  const own = routes.named.find((entry) => path.startsWith(entry.prefix));
  if (own) return own.budget;
  if (crawlerVerdict === 'verified') return CRAWLER_BUDGET;
  return STATIC_ASSET.test(path) ? STATIC_BUDGET : GENERAL_BUDGET;
}

/** null for any request that was not answered 429. */
export function classifyRateLimit(
  line: ParsedNginxAccessLine,
  routes: BudgetRoutes,
): RateLimitHit | null {
  if (line.status !== 429) return null;
  const budget = edgeBudgetFor(line.method, line.path, line.crawlerVerdict, routes);
  const { edge } = line;
  if (edge === undefined) return { budget, layer: 'edge' };
  if (edge.upstreamStatus !== '') return { budget, layer: 'service' };
  // nginx answered by itself: either a request budget refused, or the connection cap did.
  return edge.limitReqStatus.startsWith('REJECTED')
    ? { budget, layer: 'edge' }
    : { budget: CONNECTION_BUDGET, layer: 'connections' };
}
