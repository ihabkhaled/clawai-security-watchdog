import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import type { ContainerSummary } from '../types';

const BACKEND = ['chat-service', 'file-service', 'worker-service'];

/** A made-up deployment. Set on import, before any test loads the watcher config. */
Object.assign(process.env, {
  WATCHDOG_EXTRA_KNOWN_CONTAINERS: [
    ...BACKEND,
    'nginx',
    'redis',
    'log-shipper',
    'pg-chat',
    'security-watchdog',
    'mongo-security-watchdog',
  ].join(','),
  WATCHDOG_BACKEND_CONTAINERS: BACKEND.join(','),
  WATCHDOG_CONTAINER_PROJECT_PREFIXES: 'app,myproj',
  WATCHDOG_EXTRA_ROOT_ALLOWED_CONTAINERS: 'file-service,worker-service',
  WATCHDOG_EXPECTED_BACKEND_IMAGE_PREFIXES: 'app',
  WATCHDOG_ALLOWED_READ_ONLY_BINDS:
    'app-nginx:/etc/letsencrypt,app-log-shipper:/var/lib/docker/containers',
});

export function makeContainer(overrides: Partial<ContainerSummary> = {}): ContainerSummary {
  return {
    id: 'c1',
    name: 'app-chat-service-1',
    composeService: 'chat-service',
    image: 'app-chat-service:latest',
    state: 'running',
    status: 'Up 2 hours',
    health: 'healthy',
    restartCount: 0,
    oomKilled: false,
    exitCode: 0,
    startedAt: new Date('2026-12-01T00:00:00Z'),
    privileged: false,
    networkMode: 'app-net',
    user: 'nestjs',
    runningAsRoot: false,
    ports: [],
    mounts: [],
    ...overrides,
  };
}

/** A raw `docker.json` container entry as the collector writes it. */
export function rawContainer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'c1',
    name: 'app-chat-service-1',
    image: 'app-chat-service:latest',
    state: 'running',
    status: 'Up 2 hours',
    health: 'healthy',
    restartCount: 0,
    oomKilled: false,
    exitCode: 0,
    startedAt: '2026-12-01T00:00:00Z',
    privileged: false,
    networkMode: 'app-net',
    user: 'nestjs',
    ports: [],
    mounts: [],
    ...overrides,
  };
}

export interface TmpCollector {
  dir: string;
  write(fileName: string, body: unknown): Promise<void>;
  cleanup(): Promise<void>;
}

/** A throwaway collector directory under the OS temp dir, removed by `cleanup()`. */
export async function makeTmpCollector(): Promise<TmpCollector> {
  const dir = await mkdtemp(path.join(tmpdir(), 'app-collector-test-'));
  return {
    dir,
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- test fixture inside a mkdtemp dir.
    write: (fileName, body) => writeFile(path.join(dir, fileName), JSON.stringify(body)),
    cleanup: () => rm(dir, { recursive: true, force: true }),
  };
}
