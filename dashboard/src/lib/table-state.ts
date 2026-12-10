import type { QueryValue } from './query-string';

export type TableKind = 'alerts' | 'events' | 'actions' | 'history';
export type FilterField =
  | 'severity'
  | 'status'
  | 'domain'
  | 'source'
  | 'kind'
  | 'verdict'
  | 'outcome'
  | 'state';

interface TableSpec {
  filters: readonly FilterField[];
  /** The service takes one value only for these. */
  single: readonly FilterField[];
  /** First entry is the default. Empty: the service sorts by time only. */
  sorts: readonly { value: string; label: string }[];
}

export const TABLES: Readonly<Record<TableKind, TableSpec>> = {
  alerts: {
    filters: ['severity', 'status', 'domain', 'verdict', 'outcome'],
    single: [],
    sorts: [
      { value: 'createdAt', label: 'Time' },
      { value: 'severity', label: 'Severity' },
      { value: 'lastSeenAt', label: 'Last seen' },
    ],
  },
  events: {
    filters: ['severity', 'domain', 'source', 'kind', 'verdict', 'outcome'],
    single: ['source', 'kind'],
    sorts: [
      { value: 'detectedAt', label: 'Time' },
      { value: 'severity', label: 'Severity' },
    ],
  },
  actions: { filters: ['domain', 'outcome'], single: [], sorts: [] },
  history: {
    filters: ['severity', 'domain', 'state'],
    single: ['state'],
    sorts: [
      { value: 'at', label: 'Time' },
      { value: 'domain', label: 'Domain' },
      { value: 'severity', label: 'Severity' },
    ],
  },
};

export const PAGE_SIZES: readonly number[] = [10, 25, 50, 100];
const DEFAULT_PAGE_SIZE = 25;
/** The service refuses a page past this. */
const MAX_PAGE = 10_000;
export const SEARCH_MAX_LENGTH = 200;

export type Acknowledged = 'false' | 'true' | 'all';
export type Noise = 'exclude' | 'only';

export interface TableState {
  q: string;
  filters: Partial<Record<FilterField, string[]>>;
  acknowledged: Acknowledged;
  noise: Noise;
  from: string;
  to: string;
  sort: string;
  order: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

/** A day from the date inputs, or a full UTC instant from a "last 24 hours" link. */
function readDate(raw: string | null): string {
  if (raw === null) return '';
  const ok = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/.test(raw) && !Number.isNaN(Date.parse(raw));
  return ok ? raw : '';
}

function readInt(raw: string | null, fallback: number): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

/** Anything unreadable in the URL falls back to the default. */
export function parseTableState(params: URLSearchParams, kind: TableKind): TableState {
  const spec = TABLES[kind];
  const filters: TableState['filters'] = {};
  for (const field of spec.filters) {
    const values = (params.get(field) ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part !== '');
    if (values.length > 0) {
      filters[field] = spec.single.includes(field) ? values.slice(0, 1) : values;
    }
  }
  const ack = params.get('ack');
  const size = readInt(params.get('size'), DEFAULT_PAGE_SIZE);
  return {
    q: (params.get('q') ?? '').slice(0, SEARCH_MAX_LENGTH),
    filters,
    acknowledged: ack === 'true' || ack === 'all' ? ack : 'false',
    noise: params.get('noise') === 'only' ? 'only' : 'exclude',
    from: readDate(params.get('from')),
    to: readDate(params.get('to')),
    sort:
      spec.sorts.find((sort) => sort.value === params.get('sort'))?.value ??
      spec.sorts[0]?.value ??
      '',
    order: params.get('order') === 'asc' ? 'asc' : 'desc',
    page: Math.min(readInt(params.get('page'), 1), MAX_PAGE),
    pageSize: PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE,
  };
}

/** Writes the state, leaving defaults out so a clean URL means a clean view. */
export function writeTableState(params: URLSearchParams, kind: TableKind, state: TableState): void {
  const spec = TABLES[kind];
  const set = (name: string, value: string, fallback = ''): void => {
    if (value === '' || value === fallback) params.delete(name);
    else params.set(name, value);
  };
  set('q', state.q);
  for (const field of spec.filters) set(field, (state.filters[field] ?? []).join(','));
  if (kind === 'alerts') {
    set('ack', state.acknowledged, 'false');
    set('noise', state.noise, 'exclude');
  }
  set('from', state.from);
  set('to', state.to);
  set('sort', state.sort, spec.sorts[0]?.value ?? '');
  set('order', state.order, 'desc');
  set('page', String(state.page), '1');
  set('size', String(state.pageSize), String(DEFAULT_PAGE_SIZE));
}

function dayToIso(day: string, endOfDay: boolean): string | undefined {
  if (day === '') return undefined;
  if (day.includes('T')) return day;
  return `${day}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`;
}

export function toApiQuery(kind: TableKind, state: TableState): Record<string, QueryValue> {
  const query: Record<string, QueryValue> = {
    q: state.q.trim(),
    from: dayToIso(state.from, false),
    to: dayToIso(state.to, true),
    order: state.order,
    page: state.page,
    pageSize: state.pageSize,
  };
  if (TABLES[kind].sorts.length > 0) query['sort'] = state.sort;
  for (const field of TABLES[kind].filters) query[field] = state.filters[field];
  if (kind === 'alerts') {
    query['acknowledged'] = state.acknowledged;
    query['noise'] = state.noise;
  }
  return query;
}

/** An export covers every matching row, so paging is dropped. */
export function toExportQuery(query: Record<string, QueryValue>): Record<string, QueryValue> {
  return Object.fromEntries(
    Object.entries(query).filter(([key]) => key !== 'page' && key !== 'pageSize'),
  );
}

export function hasActiveFilters(state: TableState): boolean {
  return (
    state.q !== '' ||
    state.from !== '' ||
    state.to !== '' ||
    state.acknowledged !== 'false' ||
    Object.values(state.filters).some((values) => values.length > 0)
  );
}

/** The events page narrowed to one filter, from a given instant ('' = no start). */
export function eventsLink(field: FilterField, values: readonly string[], from = ''): string {
  const params = new URLSearchParams({ [field]: values.join(',') });
  if (from !== '') params.set('from', from);
  return `/events?${params.toString()}`;
}

const TOKEN = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,99}$/;

/** Events of one source. A source the filter cannot carry (like `::1`) becomes a search instead. */
export function sourceEventsLink(source: string): string {
  return TOKEN.test(source)
    ? eventsLink('source', [source])
    : `/events?${new URLSearchParams({ q: `source:"${source}"` }).toString()}`;
}

export const WINDOWS = [
  { value: '24h', label: '24 hours', ms: 24 * 3_600_000 },
  { value: '7d', label: '7 days', ms: 7 * 24 * 3_600_000 },
  { value: '30d', label: '30 days', ms: 30 * 24 * 3_600_000 },
] as const;

export function parseWindow(raw: string | null): (typeof WINDOWS)[number] {
  return WINDOWS.find((window) => window.value === raw) ?? WINDOWS[0];
}

export function windowStart(ms: number, now: number = Date.now()): string {
  return new Date(now - ms).toISOString();
}
