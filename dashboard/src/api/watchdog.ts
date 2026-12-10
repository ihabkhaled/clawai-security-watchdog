import { buildQueryString, type QueryValue } from '../lib/query-string';
import { exportFilename } from '../lib/format';
import { ApiError, getJson, postJson, request } from './client';
import type {
  Action,
  AddressProfile,
  Alert,
  AlertDetail,
  Dashboard,
  FacetCount,
  FalsePositive,
  Heartbeat,
  HistoryItem,
  Insights,
  NewSuppression,
  Page,
  Resolution,
  Suppression,
  Triage,
  WatchdogEvent,
} from './types';

type Query = Readonly<Record<string, QueryValue>>;

const id = encodeURIComponent;

function malformed(): ApiError {
  return new ApiError(200, 'MALFORMED', 'The answer was not in the expected shape.');
}

/** A thin answer is an error, never an empty table that reads as "nothing happened". */
async function getPage<T>(path: string, query: Query): Promise<Page<T>> {
  const raw = await getJson<Partial<Page<T>>>(`${path}?${buildQueryString(query)}`);
  if (!Array.isArray(raw.items) || typeof raw.total !== 'number') throw malformed();
  return {
    items: raw.items,
    total: raw.total,
    page: raw.page ?? 1,
    pageSize: raw.pageSize ?? raw.items.length,
    totalPages: raw.totalPages ?? 1,
    facets: (raw.facets ?? {}) as Record<string, FacetCount[]>,
  };
}

async function getList<T>(path: string): Promise<T[]> {
  const raw = await getJson<{ items?: unknown }>(path);
  if (!Array.isArray(raw.items)) throw malformed();
  return raw.items as T[];
}

export const searchAlerts = (query: Query) => getPage<Alert>('/alerts/search', query);
export const searchEvents = (query: Query) => getPage<WatchdogEvent>('/events', query);
export const searchActions = (query: Query) => getPage<Action>('/actions/search', query);
export const searchHistory = (query: Query) => getPage<HistoryItem>('/heartbeats/history', query);

export async function listHeartbeats(): Promise<Heartbeat[]> {
  const raw = await getJson<unknown>('/heartbeats');
  if (!Array.isArray(raw)) throw malformed();
  return raw as Heartbeat[];
}

export async function getAlertDetail(alertId: string): Promise<AlertDetail> {
  const raw = await getJson<Partial<AlertDetail>>(`/alerts/${id(alertId)}`);
  if (!raw.alert || !raw.context) throw malformed();
  return {
    alert: raw.alert,
    evidence: raw.evidence ? { ...raw.evidence, matches: raw.evidence.matches ?? [] } : null,
    guidance: raw.guidance ?? null,
    context: { ...raw.context, bans: raw.context.bans ?? [] },
  };
}

export const acknowledgeAlert = (alertId: string) => postJson(`/alerts/${id(alertId)}/ack`);

export async function bulkAcknowledge(ids: readonly string[]): Promise<number> {
  const result = (await postJson('/alerts-bulk-ack', { ids })) as { acknowledged?: number } | null;
  return result?.acknowledged ?? 0;
}

export async function getTriage(alertId: string): Promise<Triage> {
  const raw = await getJson<Partial<Triage>>(`/alerts/${id(alertId)}/triage`);
  if (!Array.isArray(raw.notes)) throw malformed();
  return {
    notes: raw.notes,
    snoozedUntil: raw.snoozedUntil ?? null,
    resolution: raw.resolution ?? null,
  };
}

export const addNote = (alertId: string, text: string) =>
  postJson(`/alerts/${id(alertId)}/notes`, { text });

export const snoozeAlert = (alertId: string, minutes: number) =>
  postJson(`/alerts/${id(alertId)}/snooze`, { minutes });

export const resolveAlert = (alertId: string, resolution: Resolution, reason: string) =>
  postJson(`/alerts/${id(alertId)}/resolve`, { resolution, reason });

export const listSuppressions = () => getList<Suppression>('/suppressions');
export const createSuppression = (rule: NewSuppression) => postJson('/suppressions', rule);
export const revokeSuppression = (ruleId: string) => postJson(`/suppressions/${id(ruleId)}/revoke`);
export const listFalsePositives = () => getList<FalsePositive>('/false-positives');

export async function getDashboard(window: string): Promise<Dashboard> {
  const raw = await getJson<Partial<Dashboard>>(`/dashboard?${buildQueryString({ window })}`);
  if (
    !raw.funnel ||
    !raw.families ||
    !raw.selfTest ||
    !raw.timeToAcknowledge ||
    !Array.isArray(raw.topAttackers) ||
    !Array.isArray(raw.needsAttention) ||
    !Array.isArray(raw.hourOfDay)
  ) {
    throw malformed();
  }
  return raw as Dashboard;
}

export async function getInsights(window: string): Promise<Insights> {
  const raw = await getJson<Partial<Insights>>(`/insights?${buildQueryString({ window })}`);
  if (!raw.totals || !Array.isArray(raw.timeline)) throw malformed();
  return {
    ...(raw as Insights),
    topSources: raw.topSources ?? [],
    topKinds: raw.topKinds ?? [],
    topDomains: raw.topDomains ?? [],
    anomalies: raw.anomalies ?? [],
  };
}

export async function getAddress(address: string): Promise<AddressProfile> {
  const raw = await getJson<Partial<AddressProfile>>(`/addresses/${id(address)}`);
  if (typeof raw.address !== 'string') throw malformed();
  return {
    address: raw.address,
    databaseAvailable: raw.databaseAvailable === true,
    location: raw.location ?? null,
    tags: raw.tags ?? [],
    firstSeenAt: raw.firstSeenAt ?? null,
    lastSeenAt: raw.lastSeenAt ?? null,
    events: raw.events ?? 0,
    alertsByKind: raw.alertsByKind ?? [],
    outcomes: raw.outcomes ?? [],
    bans: raw.bans ?? [],
    recent: raw.recent ?? [],
  };
}

export interface ExportFile {
  blob: Blob;
  filename: string;
  truncated: boolean;
}

/** Fetched with the session header: a token is never put in a link. */
export async function fetchExport(
  dataset: string,
  format: string,
  filters: Query,
): Promise<ExportFile> {
  const response = await request(`/export?${buildQueryString({ dataset, format, ...filters })}`);
  return {
    blob: await response.blob(),
    filename: exportFilename(response.headers.get('content-disposition'), dataset, format),
    truncated: response.headers.get('x-watchdog-export-truncated') === 'true',
  };
}
