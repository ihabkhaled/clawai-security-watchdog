import { classifyHttpOutcome } from '../../outcome/classify-outcome';
import type { NginxFinding, ParsedNginxAccessLine } from './types';

export interface InternalPathLeakConfig {
  /** Path prefixes that must never be reachable from the edge (they must always answer 404). */
  internalOnlyPathPrefixes: string[];
}

/**
 * Flags a request to a route that must always answer 404 at the edge (your service-to-service
 * routes, say). Anything else means that block is missing, mis-ordered or shadowed by a broader
 * `location`, so the control has already failed: 'confirmed-threat' on the first occurrence.
 */
export function detectInternalPathLeak(
  line: ParsedNginxAccessLine,
  config: InternalPathLeakConfig,
): NginxFinding | null {
  const matchedPrefix = config.internalOnlyPathPrefixes.find((prefix) =>
    line.path.startsWith(prefix),
  );
  if (matchedPrefix === undefined) return null;
  if (line.status === 404) return null;

  return {
    severity: 'confirmed-threat',
    kind: 'internal-path-leak',
    outcome: classifyHttpOutcome({ status: line.status, path: line.path, crawlerVerdict: 'none' }),
    source: line.remoteAddr,
    summary: `Internal-only route "${matchedPrefix}" answered ${line.status} instead of 404: "${line.method} ${line.path}" reached the edge`,
    evidence: {
      matchedPrefix,
      method: line.method,
      path: line.path,
      status: line.status,
      userAgent: line.userAgent,
    },
  };
}
