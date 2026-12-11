import { asArray, asBoolean, asNumber, asString, isRecord } from '../host/json-guards';
import type { ContainerHealth, ContainerMount, ContainerState, ContainerSummary } from './types';

const KNOWN_STATES: ReadonlySet<string> = new Set([
  'running',
  'restarting',
  'exited',
  'created',
  'paused',
  'dead',
]);
const KNOWN_HEALTH: ReadonlySet<string> = new Set(['healthy', 'unhealthy', 'starting']);

function toState(raw: string): ContainerState {
  const lower = raw.toLowerCase();
  return KNOWN_STATES.has(lower) ? (lower as ContainerState) : 'unknown';
}

function toHealth(raw: string): ContainerHealth {
  const lower = raw.toLowerCase();
  return KNOWN_HEALTH.has(lower) ? (lower as ContainerHealth) : 'none';
}

/** True when a docker `user` value resolves to root (uid 0). Empty is "not asserted", not root. */
export function isRootUser(user: string): boolean {
  const trimmed = user.trim().toLowerCase();
  if (!trimmed) return false;
  return (
    trimmed === '0' || trimmed === 'root' || trimmed.startsWith('0:') || trimmed.startsWith('root:')
  );
}

/**
/**
 * Resolves the compose service from a container name: strips the replica suffix and one of your own
 * project prefixes (`WATCHDOG_CONTAINER_PROJECT_PREFIXES`). Any other leading text stays, so
 * `x-mongodb` is not taken for `mongodb` and the unknown-container detector can flag it.
 */
export function resolveComposeService(
  name: string,
  known: ReadonlySet<string>,
  projectPrefixes: readonly string[] = [],
): string {
  const bare = name.replace(/^\//, '').replace(/-\d+$/, '');
  if (known.has(bare)) return bare;
  const prefix = projectPrefixes.find((entry) => bare.startsWith(`${entry}-`));
  return prefix === undefined ? bare : bare.slice(prefix.length + 1) || bare;
}

/** Compose names a replacement container `<12 hex>_<name>` until it renames it. */
const RECREATE_TEMP_NAME = /^[0-9a-f]{12}_(.+)$/;
const HEX_PREFIXED_NAME = /^[0-9a-f]+_/;

export function isRecreateTempName(name: string): boolean {
  return RECREATE_TEMP_NAME.test(name);
}

/**
 * True for a temp name of a known service that runs that service's image: what an interrupted deploy
 * leaves behind. Anyone who can run Docker can fake it, so it lowers the alert and never clears it.
 */
export function isDeployLeftover(
  name: string,
  image: string,
  known: ReadonlySet<string>,
  projectPrefixes: readonly string[] = [],
): boolean {
  const target = RECREATE_TEMP_NAME.exec(name)?.[1];
  if (target === undefined) return false;
  if (!known.has(resolveComposeService(target, known, projectPrefixes))) return false;
  return image.replace(/:latest$/, '') === target.replace(/-\d+$/, '');
}

/**
 * The service of one container. A recreate temp name counts as its service only while the container
 * is still `created`; any other `<hex>_...` name keeps its full name, so it stays unknown.
 */
function serviceOf(
  name: string,
  state: ContainerState,
  known: ReadonlySet<string>,
  projectPrefixes: readonly string[],
): string {
  if (!HEX_PREFIXED_NAME.test(name)) return resolveComposeService(name, known, projectPrefixes);
  const target = RECREATE_TEMP_NAME.exec(name)?.[1];
  return state === 'created' && target !== undefined
    ? resolveComposeService(target, known, projectPrefixes)
    : name;
}

function parseMounts(value: unknown): ContainerMount[] {
  return asArray(value).flatMap((entry) =>
    isRecord(entry)
      ? [
          {
            source: asString(entry['source']),
            destination: asString(entry['destination']),
            rw: entry['rw'] !== false,
          },
        ]
      : [],
  );
}

function parsePorts(value: unknown): string[] {
  return asArray(value).map((entry) => (typeof entry === 'string' ? entry : JSON.stringify(entry)));
}

/** Normalizes the parsed `docker.json`. Entries without an id or name are dropped. */
export function parseDockerSnapshot(
  data: Record<string, unknown>,
  knownServices: ReadonlySet<string>,
  projectPrefixes: readonly string[] = [],
): ContainerSummary[] {
  return asArray(data['containers']).flatMap((entry): ContainerSummary[] => {
    if (!isRecord(entry)) return [];
    const id = asString(entry['id']);
    const name = asString(entry['name']).replace(/^\//, '');
    if (id === '' || name === '') return [];
    const user = asString(entry['user']);
    const exitCode = entry['exitCode'];
    const startedAt = Date.parse(asString(entry['startedAt']));
    return [
      {
        id,
        name,
        composeService: serviceOf(
          name,
          toState(asString(entry['state'])),
          knownServices,
          projectPrefixes,
        ),
        image: asString(entry['image'], 'unknown'),
        state: toState(asString(entry['state'])),
        status: asString(entry['status']),
        health: toHealth(asString(entry['health'])),
        restartCount: Math.max(0, Math.floor(asNumber(entry['restartCount']))),
        oomKilled: asBoolean(entry['oomKilled']),
        exitCode: typeof exitCode === 'number' ? exitCode : null,
        startedAt: Number.isFinite(startedAt) ? new Date(startedAt) : null,
        privileged: asBoolean(entry['privileged']),
        networkMode: asString(entry['networkMode']),
        user,
        runningAsRoot: isRootUser(user),
        ports: parsePorts(entry['ports']),
        mounts: parseMounts(entry['mounts']),
      },
    ];
  });
}
