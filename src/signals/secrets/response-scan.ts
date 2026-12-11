/**
 * Reads your own public pages and their scripts through the web server and looks for key shapes in what
 * comes back. A key built into a script bundle is the usual way one reaches the browser.
 */
import { assertSafeRequestUrl, declaredHost } from '../../shared/vendor/url-guard/index';
import type { DetectorFinding } from '../../watchers/log/types';
import type { SecretLeakDetector } from './secret-leak.detector';

const DEFAULT_PAGES: readonly string[] = ['/', '/robots.txt'];
const MAX_SCRIPTS = 40;
const MAX_BODY_BYTES = 3 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 15_000;
/** A script of this site as a page names it: quoted, starting with one slash. */
const SCRIPT_PATH = /(?<=["'])\/(?!\/)[A-Za-z0-9_./-]{1,200}\.js(?=["'?])/g;
export const RESPONSE_SCAN_USER_AGENT = 'Security-Watchdog-ResponseScan/1.0';

/** `WATCHDOG_RESPONSE_SCAN_PATHS`: the public pages to read. Their scripts are followed. */
export function loadResponseScanPaths(env: NodeJS.ProcessEnv = process.env): readonly string[] {
  const paths = (env['WATCHDOG_RESPONSE_SCAN_PATHS'] ?? '')
    .split(',')
    .map((path) => path.trim())
    .filter((path) => path.startsWith('/'));
  return paths.length > 0 ? paths : DEFAULT_PAGES;
}

export type PageFetcher = (url: string) => Promise<string | null>;

export interface ResponseScanResult {
  /** Pages and scripts that were read. 0 means nothing could be checked. */
  checked: number;
  findings: DetectorFinding[];
}

/** The start of a body: a huge or endless answer is cut, never held whole. */
async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BODY_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel();
  return Buffer.concat(chunks).subarray(0, MAX_BODY_BYTES).toString('utf8');
}

async function fetchPage(url: string): Promise<string | null> {
  try {
    // The only host allowed is the one the operator configured, which is the host of this URL.
    const response = await fetch(assertSafeRequestUrl(url, declaredHost(url)), {
      headers: { 'user-agent': RESPONSE_SCAN_USER_AGENT },
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      return null;
    }
    return await readCapped(response);
  } catch {
    return null;
  }
}

export async function scanPublicResponses(
  edgeUrl: string,
  detector: SecretLeakDetector,
  nowMs: number,
  fetcher: PageFetcher = fetchPage,
  pages: readonly string[] = loadResponseScanPaths(),
): Promise<ResponseScanResult> {
  const origin = edgeUrl.replace(/\/+$/, '');
  const result: ResponseScanResult = { checked: 0, findings: [] };
  const scripts = new Set<string>();
  const check = async (path: string): Promise<string | null> => {
    const body = await fetcher(`${origin}${path}`);
    if (body === null) return null;
    result.checked += 1;
    result.findings.push(...detector.observe(body, { type: 'response', where: path }, nowMs));
    return body;
  };
  for (const page of pages) {
    const body = await check(page);
    for (const script of body?.match(SCRIPT_PATH) ?? []) {
      if (scripts.size < MAX_SCRIPTS) scripts.add(script);
    }
  }
  for (const script of scripts) await check(script);
  return result;
}
