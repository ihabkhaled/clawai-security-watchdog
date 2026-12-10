import { setBounded } from '../../bounded-map';
import { isAdminSuccess, pathnameOf } from '../../request-path';
import type { ParsedNginxAccessLine } from '../types';
import type { LogWatcherConfig } from '../config';

const LOGIN_PATH = '/api/v1/auth/login';
const MAX_TRACKED_SOURCES = 5_000;

export interface PriorSuccess {
  /** ISO time of the address's last successful sign-in, since this process started. */
  signedInAt: string | null;
  /** ISO time of its last successful admin request, since this process started. */
  adminAccessAt: string | null;
}

/** Remembers which addresses were ever let in, so an attack can say "this one has been inside". */
export class SourceSuccessMemory {
  private readonly signedIn = new Map<string, string>();
  private readonly admin = new Map<string, string>();

  constructor(
    private readonly config: Pick<
      LogWatcherConfig,
      'adminRoutePrefixes' | 'adminRouteExemptPrefixes'
    >,
  ) {}

  observe(line: ParsedNginxAccessLine, atMs: number): void {
    const at = new Date(atMs).toISOString();
    const succeeded = line.status >= 200 && line.status <= 299;
    if (succeeded && line.method === 'POST' && pathnameOf(line.path) === LOGIN_PATH) {
      setBounded(this.signedIn, line.remoteAddr, at, MAX_TRACKED_SOURCES);
    }
    const { adminRoutePrefixes, adminRouteExemptPrefixes } = this.config;
    if (isAdminSuccess(line, adminRoutePrefixes, adminRouteExemptPrefixes)) {
      setBounded(this.admin, line.remoteAddr, at, MAX_TRACKED_SOURCES);
    }
  }

  of(address: string): PriorSuccess {
    return {
      signedInAt: this.signedIn.get(address) ?? null,
      adminAccessAt: this.admin.get(address) ?? null,
    };
  }
}
