import { afterEach, describe, expect, it } from 'vitest';

import { loadNetworkWatcherConfig } from '../config';

const KEYS = [
  'WATCHDOG_NETWORK_MONITORED_CONTAINERS',
  'WATCHDOG_NETWORK_EGRESS_ALLOWED_CONTAINERS',
  'WATCHDOG_NETWORK_EGRESS_HOSTS',
  'WATCHDOG_NETWORK_EXPECTED_PORTS',
  'WATCHDOG_NETWORK_PROCESS_BOUND_PORTS',
];

afterEach(() => {
  for (const key of KEYS) Reflect.deleteProperty(process.env, key);
});

describe('network deployment settings', () => {
  it('assumes nothing about your containers', () => {
    const config = loadNetworkWatcherConfig();
    expect(config.monitoredContainers).toEqual([]);
    expect(config.egressAllowedContainers).toEqual([]);
    expect(config.egressHosts.size).toBe(0);
    expect(config.processBoundPorts.size).toBe(0);
    expect(config.expectedPorts).toEqual([22, 80, 443]);
  });

  it('reads containers, hosts and ports, dropping entries it cannot read', () => {
    process.env['WATCHDOG_NETWORK_EGRESS_HOSTS'] = 'api=a.example.com|b.example.com,broken,=x';
    process.env['WATCHDOG_NETWORK_EXPECTED_PORTS'] = '443,nope,8443';
    process.env['WATCHDOG_NETWORK_PROCESS_BOUND_PORTS'] = '2224=host-agent';
    const config = loadNetworkWatcherConfig();
    expect([...config.egressHosts]).toEqual([['api', ['a.example.com', 'b.example.com']]]);
    expect(config.expectedPorts).toEqual([443, 8443]);
    expect(config.processBoundPorts.get(2224)).toBe('host-agent');
  });
});
