export interface AuthFeedConfig {
  /** The full URL of your application's sign-in feed. */
  url: string;
  token: string;
}

/** Null unless both are set: the sign-in and session watch is then off. */
export function loadAuthFeedConfig(): AuthFeedConfig | null {
  const url = process.env['WATCHDOG_AUTH_ACTIVITY_URL']?.trim() ?? '';
  const token = process.env['WATCHDOG_AUTH_ACTIVITY_TOKEN']?.trim() ?? '';
  return url === '' || token === '' ? null : { url, token };
}
