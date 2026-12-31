/** Shapes of the watchdog admin API (`/api/admin/watchdog/*`). Dates arrive as ISO text. */

export interface FacetCount {
  value: string;
  count: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: Record<string, FacetCount[]>;
}

export interface Campaign {
  family: string;
  requests: number;
  paths: string[];
  sources: string[];
  sourceCount: number;
  startedAt: string;
  lastAt: string;
  noise: boolean;
}

export interface Alert {
  id: string;
  domain: string | null;
  source: string | null;
  severity: string;
  explanation: string;
  status: string;
  acknowledged: boolean;
  acknowledgedAt: string | null;
  createdAt: string;
  occurrenceCount?: number;
  firstSeenAt?: string;
  lastSeenAt?: string;
  resolvedReason?: string | null;
  verdict?: string;
  kind?: string | null;
  outcome?: string;
  outcomeCounts?: Record<string, number>;
  campaign?: Campaign;
  /** Set when a signed own-work pass explains this alert. It labels; it never hides. */
  ownWorkActor?: string;
}

export interface Evidence {
  method: string | null;
  path: string | null;
  status: number | null;
  bytesSent: number | null;
  userAgent: string | null;
  referer: string | null;
  logFile: string | null;
  line: string | null;
  matches: { category: string; part: string; pattern: string }[];
  probeFamily?: { id: string; name: string; cves: string[] };
}

export interface Guidance {
  title: string;
  meaning: string;
  falsePositives: string;
  check: string;
  escalate: string;
}

export interface Ban {
  at: string;
  jail: string;
}

export interface AlertDetail {
  alert: Alert;
  evidence: Evidence | null;
  guidance: Guidance | null;
  context: {
    windowHours: number;
    relatedAlerts: number;
    relatedEvents: number;
    bans: Ban[];
    signedInAt: string | null;
    adminAccessAt: string | null;
  };
}

export type Resolution = 'false-positive' | 'handled';

export interface Triage {
  notes: { id: string; text: string; authorId: string; at: string }[];
  snoozedUntil: string | null;
  resolution: { resolution: Resolution; reason: string; at: string; authorId: string } | null;
}

export interface Suppression {
  id: string;
  kind: string;
  source: string | null;
  pathPrefix: string | null;
  reason: string;
  authorId: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  hits: number;
}

export interface NewSuppression {
  kind: string;
  reason: string;
  days: number;
  source?: string;
  pathPrefix?: string;
}

export interface FalsePositive {
  kind: string;
  pattern: string | null;
  count: number;
  lastAt: string;
}

export interface WatchdogEvent {
  id: string;
  detectedAt: string;
  domain: string;
  source: string;
  kind: string | null;
  severity: string;
  rawSeverity: string;
  verdict: string;
  outcome: string | null;
  summary: string;
  evidence: unknown;
}

export interface Heartbeat {
  domain: string;
  state: string;
  reason: string | null;
  message: string;
  lastHeartbeatAt: string | null;
  lastEventAt: string | null;
  severity: string | null;
  intervalSeconds: number | null;
}

export interface HistoryItem {
  id: string;
  at: string;
  domain: string;
  state: string;
  reason: string | null;
  message: string;
  severity: string;
}

export interface Action {
  id: string;
  domain: string;
  actionType: string;
  description: string;
  dryRun: boolean;
  outcome: string;
  createdAt: string;
  source: string | null;
  target: string | null;
}

export interface Insights {
  window: string;
  totals: { events: number; bySeverity: Record<string, number> };
  timeline: { bucketStart: string; count: number }[];
  topSources: FacetCount[];
  topKinds: FacetCount[];
  topDomains: FacetCount[];
  anomalies: { bucketStart: string; count: number; expected: number; score: number }[];
}

export interface Dashboard {
  funnel: { attackRequests: number; refusedAtEdge: number; reachedApp: number; served: number };
  topAttackers: {
    source: string;
    requests: number;
    outcomes: Record<string, number>;
    banned: boolean;
    lastSeenAt: string | null;
  }[];
  families: { names: string[]; timeline: { bucketStart: string; counts: Record<string, number> }[] };
  hourOfDay: number[];
  needsAttention: {
    id: string;
    kind: string | null;
    source: string | null;
    outcome: string | null;
    explanation: string;
    lastSeenAt: string | null;
  }[];
  timeToAcknowledge: { medianMinutes: number | null; count: number };
  selfTest: {
    lastOkAt: string | null;
    lastFailedAt: string | null;
    logToAlertSeconds: number | null;
  };
}

export interface AddressProfile {
  address: string;
  databaseAvailable: boolean;
  location: { country: string | null; asn: number | null; organisation: string | null } | null;
  tags: string[];
  firstSeenAt: string | null;
  lastSeenAt: string | null;
  events: number;
  alertsByKind: FacetCount[];
  outcomes: FacetCount[];
  bans: Ban[];
  recent: {
    id: string;
    detectedAt: string;
    kind: string | null;
    summary: string;
    outcome: string | null;
  }[];
}
