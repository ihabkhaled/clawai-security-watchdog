import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadContainerWatcherConfig } from '../config';
import { detectDangerousMounts, detectUnknownContainer } from '../detectors';
import { parseDockerSnapshot } from '../docker-snapshot';
import type { ContainerSummary } from '../types';
import { ContainerWatcher } from '../watcher';
import { makeContainer, makeTmpCollector, rawContainer, type TmpCollector } from './fixtures';

const policy = loadContainerWatcherConfig();

function parsed(overrides: Record<string, unknown>): ContainerSummary {
  const [container] = parseDockerSnapshot(
    { containers: [rawContainer(overrides)] },
    policy.knownComposeServices,
    policy.projectPrefixes,
  );
  if (!container) throw new Error('fixture did not parse');
  return container;
}

function mountKinds(name: string, composeService: string, source: string, rw: boolean): string[] {
  const container = makeContainer({
    name,
    composeService,
    mounts: [{ source, destination: '/x', rw }],
  });
  return detectDangerousMounts(container, policy).map((finding) => finding.kind);
}

describe('volume data directories and intended binds', () => {
  it('treats exactly a volume data directory as normal', () => {
    expect(
      mountKinds('app-redis', 'redis', '/var/lib/docker/volumes/app_redis-data/_data', true),
    ).toEqual([]);
  });

  it.each([
    '/var/lib/docker/volumes',
    '/var/lib/docker/volumes/a',
    '/var/lib/docker/volumes/a/_data/sub',
    '/var/lib/docker/volumes/a/b/_data',
    '/var/lib/docker/volumes/../_data',
    '/var/lib/docker',
  ])('still reports %s', (source) => {
    expect(mountKinds('app-redis', 'redis', source, true)).toEqual(['sensitive-mount']);
  });

  it('allows the declared binds only read-only, for their own container', () => {
    expect(mountKinds('app-nginx', 'nginx', '/etc/letsencrypt', false)).toEqual([]);
    expect(
      mountKinds('app-log-shipper', 'log-shipper', '/var/lib/docker/containers', false),
    ).toEqual([]);
  });

  it.each([
    ['app-nginx', 'nginx', '/etc/letsencrypt', true],
    ['app-log-shipper', 'log-shipper', '/var/lib/docker/containers', true],
    ['app-nginx', 'nginx', '/etc', false],
    ['app-nginx', 'nginx', '/var/lib/docker/containers', false],
    ['app-redis', 'redis', '/etc/letsencrypt', false],
    ['evil-nginx', 'nginx', '/etc/letsencrypt', false],
  ])('still reports %s (%s) mounting %s rw=%s', (name, service, source, rw) => {
    expect(mountKinds(name, service, source, rw)).toEqual(['sensitive-mount']);
  });
});

describe('known containers', () => {
  it('resolves the watchdog and its database', () => {
    expect(parsed({ name: 'security-watchdog' }).composeService).toBe('security-watchdog');
    const mongo = parsed({ name: 'app-mongo-security-watchdog' });
    expect(mongo.composeService).toBe('mongo-security-watchdog');
    expect(detectUnknownContainer(mongo, policy)).toBeNull();
  });

  it('knows a recreate temp name only while it is created', () => {
    const name = '0123456789ab_app-file-service';
    expect(detectUnknownContainer(parsed({ name, state: 'created' }), policy)).toBeNull();
    for (const state of ['running', 'exited', 'paused', 'something-else']) {
      expect(detectUnknownContainer(parsed({ name, state }), policy)?.kind).toBe(
        'unknown-container',
      );
    }
    const wrong = parsed({ name: 'abc_app-nginx', state: 'created' });
    expect(detectUnknownContainer(wrong, policy)?.kind).toBe('unknown-container');
    const unknown = parsed({ name: '0123456789ab_app-miner', state: 'created' });
    expect(detectUnknownContainer(unknown, policy)?.kind).toBe('unknown-container');
  });

  it('lowers, but still reports, a running temp name with that service image', () => {
    const name = '0123456789ab_app-file-service';
    for (const image of ['app-file-service', 'app-file-service:latest']) {
      const container = parsed({ name, image, state: 'running' });
      expect(detectUnknownContainer(container, policy)?.severity).toBe('suspicious');
    }
    for (const image of ['alpine:3', 'evil/app-file-service', 'app-file-service:evil']) {
      const container = parsed({ name, image, state: 'running' });
      expect(detectUnknownContainer(container, policy)?.severity).toBe('confirmed-threat');
    }
    const miner = parsed({ name: '0123456789ab_app-miner', image: 'app-miner' });
    expect(detectUnknownContainer(miner, policy)?.severity).toBe('confirmed-threat');
  });

  it('keeps reporting a sensitive mount on such a leftover', () => {
    const container = parsed({
      name: '0123456789ab_app-nginx',
      image: 'app-nginx',
      state: 'running',
      mounts: [{ source: '/etc/letsencrypt', destination: '/x', rw: false }],
    });
    expect(detectDangerousMounts(container, policy).map((found) => found.kind)).toEqual([
      'sensitive-mount',
    ]);
  });
});

describe('recreate temp names are never "missing"', () => {
  let collector: TmpCollector | null = null;

  afterEach(async () => {
    await collector?.cleanup();
  });

  it('reports a vanished service but not a vanished temp name', async () => {
    collector = await makeTmpCollector();
    const clock = { now: Date.parse('2026-12-07T00:00:00Z') };
    const watcher = new ContainerWatcher({
      config: { collectorDir: collector.dir, missingSnapshotsThreshold: 1 },
      emit: vi.fn(),
      now: () => clock.now,
    });
    await collector.write('docker.json', {
      collectedAt: new Date(clock.now).toISOString(),
      containers: [
        rawContainer({ id: 'a', name: '0123456789ab_app-nginx', state: 'created' }),
        rawContainer({ id: 'b', name: 'app-redis' }),
      ],
    });
    await watcher.poll();
    clock.now += 1_000;
    await collector.write('docker.json', {
      collectedAt: new Date(clock.now).toISOString(),
      containers: [],
    });
    const findings = await watcher.poll();
    expect(findings.map((finding) => [finding.kind, finding.containerName])).toEqual([
      ['container-missing', 'app-redis'],
    ]);
  });
});

describe('nothing configured', () => {
  it('never calls a container unknown while no known list exists', () => {
    const idle = { ...policy, knownComposeServices: new Set<string>() };
    expect(detectUnknownContainer(parsed({ name: 'anything' }), idle)).toBeNull();
  });
});
