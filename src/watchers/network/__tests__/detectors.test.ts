import { describe, expect, it } from 'vitest';

import {
  detectBanSpike,
  detectOutboundAnomalies,
  detectUnexpectedPorts,
  toBanCounts,
} from '../detectors';
import type { EgressAllowRule, JailStatus, OutboundConnection } from '../types';

describe('detectUnexpectedPorts', () => {
  it('flags a port outside the allow-list', () => {
    expect(detectUnexpectedPorts([22, 80, 443, 6380], [22, 80, 443])).toEqual([{ port: 6380 }]);
  });

  it('flags nothing when every open port is expected', () => {
    expect(detectUnexpectedPorts([22, 80, 443], [22, 80, 443])).toEqual([]);
  });

  it('flags every unexpected port in a mixed batch', () => {
    const result = detectUnexpectedPorts([22, 3000, 80, 443, 27017], [22, 80, 443]);
    expect(result.map((anomaly) => anomaly.port).sort((a, b) => a - b)).toEqual([3000, 27017]);
  });
});

describe('detectBanSpike', () => {
  const makeStatus = (jail: string, totalBanned: number): JailStatus => ({
    jail,
    currentlyFailed: 0,
    totalFailed: 0,
    currentlyBanned: 0,
    totalBanned,
    bannedIPs: [],
  });

  it('reports no spike on the first check (no previous snapshot)', () => {
    const current = toBanCounts([makeStatus('app-nginx-scan', 5)]);
    expect(detectBanSpike(undefined, current, 10)).toBeNull();
  });

  it('reports no spike when the delta stays below the threshold', () => {
    const previous = toBanCounts([makeStatus('app-nginx-scan', 5)]);
    const current = toBanCounts([makeStatus('app-nginx-scan', 8)]);
    expect(detectBanSpike(previous, current, 10)).toBeNull();
  });

  it('reports a spike once the combined delta across jails reaches the threshold', () => {
    const previous = toBanCounts([
      makeStatus('app-nginx-scan', 5),
      makeStatus('app-nginx-flood', 2),
    ]);
    const current = toBanCounts([
      makeStatus('app-nginx-scan', 12),
      makeStatus('app-nginx-flood', 5),
    ]);
    expect(detectBanSpike(previous, current, 10)).toEqual({
      totalDelta: 10,
      byJail: { 'app-nginx-scan': 7, 'app-nginx-flood': 3 },
    });
  });

  it('ignores a jail whose total somehow decreased, and never produces a negative delta', () => {
    const previous = toBanCounts([
      makeStatus('app-nginx-scan', 20),
      makeStatus('app-nginx-flood', 1),
    ]);
    const current = toBanCounts([
      makeStatus('app-nginx-scan', 15),
      makeStatus('app-nginx-flood', 11),
    ]);
    // only app-nginx-flood grew, by 10 — that alone should trip a threshold of 10.
    expect(detectBanSpike(previous, current, 10)).toEqual({
      totalDelta: 10,
      byJail: { 'app-nginx-flood': 10 },
    });
  });

  it('treats a jail missing from the previous snapshot as starting from zero', () => {
    const previous = toBanCounts([makeStatus('app-nginx-scan', 5)]);
    const current = toBanCounts([
      makeStatus('app-nginx-scan', 5),
      makeStatus('app-nginx-fakebot', 11),
    ]);
    expect(detectBanSpike(previous, current, 10)).toEqual({
      totalDelta: 11,
      byJail: { 'app-nginx-fakebot': 11 },
    });
  });
});

describe('detectOutboundAnomalies', () => {
  const allowList: EgressAllowRule[] = [
    { containerPattern: 'app-connector-service', reason: 'calls the cloud LLM providers' },
  ];

  const makeConnection = (containerName: string): OutboundConnection => ({
    containerName,
    remoteAddress: '93.184.216.34',
    remotePort: 443,
    protocol: 'tcp',
  });

  it('flags an outbound connection from a service with no allow-list entry', () => {
    const connection = makeConnection('app-chat-service');
    expect(detectOutboundAnomalies([connection], allowList)).toEqual([connection]);
  });

  it('allows a connection from a service on the allow-list', () => {
    expect(detectOutboundAnomalies([makeConnection('app-connector-service')], allowList)).toEqual(
      [],
    );
  });

  it('only flags the disallowed connection in a mixed batch', () => {
    const allowed = makeConnection('app-connector-service');
    const disallowed = makeConnection('app-memory-service');
    expect(detectOutboundAnomalies([allowed, disallowed], allowList)).toEqual([disallowed]);
  });
});
