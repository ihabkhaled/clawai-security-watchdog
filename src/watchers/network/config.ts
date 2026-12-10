/**
 * Default configuration for the network/firewall watcher. Every value is overridable via env
 * var, same convention as `watchers/mcp/config.ts` and `watchers/log/config.ts` — this is the
 * one place in this watcher that reads `process.env` (backend baseline: no `process.env` outside
 * a dedicated config reader).
 */
export interface NetworkWatcherConfig {
  /** How often to run a full check (ports + fail2ban + outbound). */
  intervalMs: number;

  /** Combined new-ban count across every fail2ban jail, since the previous check, that counts as a spike. */
  banSpikeThreshold: number;

  /** Container names whose outbound connections are checked. Empty: the outbound check is idle. */
  monitoredContainers: string[];

  /** Containers allowed to reach any destination (substring match on the container name). */
  egressAllowedContainers: string[];

  /** Per container, the only hostnames it may reach on port 443. */
  egressHosts: ReadonlyMap<string, readonly string[]>;

  /** Ports expected to listen publicly. */
  expectedPorts: number[];

  /** Ports expected only while one named process holds them. */
  processBoundPorts: ReadonlyMap<number, string>;
}

const DEFAULT_EXPECTED_PORTS: readonly string[] = ['22', '80', '443'];

function envInt(name: string, fallback: number): number {
  // `name` is always a literal env-var key passed by this function's call sites below, never
  // request/user input.
  // eslint-disable-next-line security/detect-object-injection
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function envList(name: string, fallback: readonly string[]): string[] {
  // `name` is always a literal env-var key passed by this function's call sites below, never
  // request/user input.
  // eslint-disable-next-line security/detect-object-injection
  const raw = process.env[name];
  if (!raw) return [...fallback];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** `key=value` entries of a list variable; entries without both halves are dropped. */
function envPairs(name: string): [string, string][] {
  return envList(name, []).flatMap((entry): [string, string][] => {
    const at = entry.indexOf('=');
    const key = entry.slice(0, at).trim();
    const value = entry.slice(at + 1).trim();
    return at > 0 && key !== '' && value !== '' ? [[key, value]] : [];
  });
}

export function loadNetworkWatcherConfig(): NetworkWatcherConfig {
  return {
    intervalMs: envInt('WATCHDOG_NETWORK_INTERVAL_MS', 30_000),
    banSpikeThreshold: envInt('WATCHDOG_NETWORK_BAN_SPIKE_THRESHOLD', 10),
    monitoredContainers: envList('WATCHDOG_NETWORK_MONITORED_CONTAINERS', []),
    egressAllowedContainers: envList('WATCHDOG_NETWORK_EGRESS_ALLOWED_CONTAINERS', []),
    egressHosts: new Map(
      envPairs('WATCHDOG_NETWORK_EGRESS_HOSTS').map(([container, hosts]) => [
        container,
        hosts
          .split('|')
          .map((host) => host.trim())
          .filter(Boolean),
      ]),
    ),
    expectedPorts: envList('WATCHDOG_NETWORK_EXPECTED_PORTS', DEFAULT_EXPECTED_PORTS)
      .map(Number)
      .filter((port) => Number.isInteger(port) && port > 0),
    processBoundPorts: new Map(
      envPairs('WATCHDOG_NETWORK_PROCESS_BOUND_PORTS').map(([port, process_]) => [
        Number(port),
        process_,
      ]),
    ),
  };
}
