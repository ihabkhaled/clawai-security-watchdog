/** Blocks, AI analysis, signals, on call and posture. Dates arrive as ISO text. */
import { ApiError, getJson, postJson } from './client';
import type { Alert } from './types';

/** A thin answer is an error, never an empty page that reads as "all is well". */
function requireShape<T>(value: unknown, keys: readonly string[]): T {
  const record = value as Record<string, unknown> | null;
  if (record === null || typeof record !== 'object' || keys.some((key) => !(key in record))) {
    throw new ApiError(200, 'MALFORMED', 'The answer was not in the expected shape.');
  }
  return value as T;
}

async function read<T>(path: string, keys: readonly string[]): Promise<T> {
  return requireShape<T>(await getJson<unknown>(path), keys);
}

const id = encodeURIComponent;

export interface BlockOverview {
  enabled: boolean;
  activeCount: number;
  blockedLastHour: number;
  limits: {
    blockHours: number;
    maxActive: number;
    maxPerHour: number;
    adminProtectionDays: number;
  };
  blocker: { state: string; checkedAt: string | null };
  adminAddressesKnown: boolean;
  listWriteFailing: boolean;
}

export interface Block {
  id: string;
  address: string;
  status: string;
  kind: string;
  reason: string;
  requests: number;
  createdAt: string;
  expiresAt: string | null;
  endedAt: string | null;
  endedByUserId: string | null;
  skipReason: string | null;
  enforcement: string | null;
}

export const getBlockOverview = () =>
  read<BlockOverview>('/response', ['enabled', 'limits', 'blocker']);
export const getBlocks = () =>
  read<{ active: Block[]; history: Block[] }>('/response/blocks', ['active', 'history']);
export const setAutoBlock = (enabled: boolean) => postJson('/response/settings', { enabled });
export const unblock = (blockId: string) => postJson(`/response/blocks/${id(blockId)}/unblock`);

export interface RowFlagging {
  enabled: boolean;
  updatedAt: string | null;
  updatedByUserId: string | null;
}

export const getRowFlagging = () => read<RowFlagging>('/row-flagging', ['enabled', 'updatedAt']);
export const setRowFlagging = (enabled: boolean) => postJson('/row-flagging/settings', { enabled });

export interface AiSettings {
  enabled: boolean;
  provider: string;
  model: string;
  dailyCapUsd: number;
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
}

export interface AiAnalysis {
  alertId: string;
  status: string;
  verdict: {
    assessment: string;
    confidence: number;
    explanation: string;
    suggestedSteps: string[];
  } | null;
  failure: string | null;
  model: string;
  costUsd: number;
  automatic: boolean;
  createdAt: string;
}

export interface AiOverview {
  settings: AiSettings;
  providers: string[];
  today: { spentUsd: number; calls: number; maxCalls: number };
  analyses: AiAnalysis[];
}

export interface AlertAi {
  enabled: boolean;
  analysis: AiAnalysis | null;
}

export const getAiOverview = () => read<AiOverview>('/ai', ['settings', 'today', 'analyses']);
export const saveAiSettings = (settings: AiSettings) => postJson('/ai/settings', settings);
export const getAlertAi = (alertId: string) =>
  read<AlertAi>(`/ai/analyses/${id(alertId)}`, ['enabled', 'analysis']);
export const analyseAlert = (alertId: string) => postJson(`/ai/analyses/${id(alertId)}`);

export interface Signals {
  decoys: { at: string; address: string; method: string; path: string; userAgent: string }[];
  sessions: {
    at: string;
    account: string;
    changes: string[];
    fromAddress: string | null;
    toAddress: string | null;
    fromCountry: string | null;
    toCountry: string | null;
    fromProgram: string;
    toProgram: string;
    alerted: boolean;
  }[];
  accounts: {
    account: string;
    failed: number;
    succeeded: number;
    addresses: number;
    lastFailedAt: string | null;
    lastSucceededAt: string | null;
  }[];
  signInFeed: { configured: boolean; lastSuccessAt: string | null; error: string | null };
  secrets: { at: string; shape: string; place: string; where: string; verified: boolean }[];
  responseScan: { lastRunAt: string; checked: number } | null;
  rateLimits: {
    budgets: { budget: string; layer: string; count: number }[];
    addresses: { address: string; budget: string; count: number }[];
  };
  bots: {
    classes: { botClass: string; name: string; count: number }[];
    names: { botClass: string; name: string; count: number }[];
    addresses: { address: string; botClass: string; name: string; count: number }[];
  };
  outbound: {
    at: string;
    containerName: string;
    remoteAddress: string;
    remotePort: number;
    attackAddress: string | null;
    attackRequest: string | null;
  }[];
}

export const getSignals = (window: string) =>
  read<Signals>(`/signals?window=${id(window)}`, [
    'decoys',
    'sessions',
    'accounts',
    'signInFeed',
    'secrets',
    'rateLimits',
    'bots',
    'outbound',
  ]);

export interface WatcherStatus {
  allReporting: boolean;
  total: number;
  reporting: number;
  problems: { name: string; state: string; message: string }[];
}

export interface OnCall {
  watchers: WatcherStatus;
  alerts: Alert[];
  total: number;
  lastDeployment: { at: string; sha: string } | null;
}

export interface Posture {
  month: string;
  isCurrent: boolean;
  record: {
    score: number;
    deductions: { rule: string; points: number; count: number; examples: string[] }[];
  } | null;
  history: { month: string; score: number }[];
}

export interface OpsStatus {
  exposure: {
    hostname: string | null;
    report: {
      checkedAt: string;
      openPorts: number[];
      tls: { expiresAt: string | null } | null;
      issues: { id: string; severity: string; summary: string }[];
      inconclusive: string[];
    } | null;
  };
  exploitWatch: {
    rows: {
      cve: string;
      probeName: string;
      requests: number;
      served: number;
      verdict: string;
      running: string | null;
    }[];
    inventory: { packages: boolean; images: boolean };
  } | null;
  deployments: {
    at: string;
    sha: string;
    services: string[];
    alertsHourBefore: number;
    alertsHourAfter: number;
  }[];
}

export const getOnCall = () => read<OnCall>('/on-call', ['watchers', 'alerts', 'total']);
export const getPosture = (month: string) =>
  read<Posture>(`/posture${month === '' ? '' : `?month=${id(month)}`}`, ['month', 'history']);
export const getOpsStatus = () =>
  read<OpsStatus>('/ops-status', ['exposure', 'exploitWatch', 'deployments']);
