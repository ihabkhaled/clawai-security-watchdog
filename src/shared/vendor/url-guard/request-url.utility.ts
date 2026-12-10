import { isCloudMetadataHost } from './cloud-metadata.utility';

const ALLOWED_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);

/**
 * The only URL shapes this service will open on an operator's behalf. Refused: any protocol other
 * than http/https, embedded credentials, cloud metadata addresses (always, in every spelling) and
 * any host the caller did not declare. Callers pass `declaredHost(configuredValue)`, so a request
 * can only go where the configuration says.
 */
export function assertSafeRequestUrl(url: string, allowedHosts: ReadonlySet<string>): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('refusing a URL that is not absolute');
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error(`refusing protocol "${parsed.protocol}"`);
  }
  if (parsed.username !== '' || parsed.password !== '') {
    throw new Error('refusing a URL with embedded credentials');
  }
  if (isCloudMetadataHost(parsed.hostname)) {
    throw new Error('refusing a cloud metadata address');
  }
  if (!allowedHosts.has(parsed.host)) {
    throw new Error(`refusing a host this service does not call: ${parsed.host}`);
  }
  return parsed;
}

/** The host of a configured URL. A value that is not a URL gives an empty set, so the call is refused. */
export function declaredHost(configuredUrl: string): ReadonlySet<string> {
  try {
    return new Set([new URL(configuredUrl).host]);
  } catch {
    return new Set();
  }
}
