import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Page } from '../api/types';
import { formatNumber, labelOf } from '../lib/format';
import {
  ACTION_OUTCOME_LABELS,
  DELIVERY_LABELS,
  DOMAIN_LABELS,
  OUTCOME_LABELS,
  SEVERITY_LABELS,
  STATE_LABELS,
  VERDICT_LABELS,
} from '../lib/labels';
import type { QueryValue } from '../lib/query-string';
import { updateParams, useLocation } from '../lib/router';
import {
  PAGE_SIZES,
  SEARCH_MAX_LENGTH,
  TABLES,
  hasActiveFilters,
  parseTableState,
  toApiQuery,
  writeTableState,
  type FilterField,
  type TableKind,
  type TableState,
} from '../lib/table-state';
import { useQuery, type QueryState } from '../lib/use-query';
import { ErrorNotice } from './ui';

const SEARCH_DEBOUNCE_MS = 300;

export interface Table<T> {
  kind: TableKind;
  state: TableState;
  query: QueryState<Page<T>>;
  apiQuery: Record<string, QueryValue>;
  /** Any change except paging starts again at page one. */
  change: (patch: Partial<TableState>) => void;
}

/** One list whose search, filters, sort and page all live in the URL. */
export function useTable<T>(
  kind: TableKind,
  fetcher: (query: Record<string, QueryValue>) => Promise<Page<T>>,
  pollMs: number,
): Table<T> {
  const { params } = useLocation();
  const state = parseTableState(params, kind);
  const apiQuery = toApiQuery(kind, state);
  const query = useQuery(`${kind}:${JSON.stringify(apiQuery)}`, () => fetcher(apiQuery), {
    pollMs,
    keepPrevious: true,
  });
  const change = (patch: Partial<TableState>): void => {
    updateParams((next) => {
      writeTableState(next, kind, { ...parseTableState(next, kind), page: 1, ...patch });
    });
  };
  return { kind, state, query, apiQuery, change };
}

const FILTER_LABELS: Record<FilterField, string> = {
  severity: 'Severity',
  status: 'Delivery status',
  domain: 'Domain',
  source: 'Source',
  kind: 'Kind',
  verdict: 'Verdict',
  outcome: 'Outcome',
  state: 'State',
};

const VALUE_LABELS: Partial<Record<FilterField, Readonly<Record<string, string>>>> = {
  severity: SEVERITY_LABELS,
  status: DELIVERY_LABELS,
  domain: DOMAIN_LABELS,
  verdict: VERDICT_LABELS,
  outcome: { ...OUTCOME_LABELS, ...ACTION_OUTCOME_LABELS },
  state: STATE_LABELS,
};

function FacetFilter<T>({ table, field }: { table: Table<T>; field: FilterField }) {
  const selected = table.state.filters[field] ?? [];
  // The service counts rows without a value as ''. It cannot be filtered on, so it is not offered.
  const values = (table.query.data?.facets[field] ?? []).filter((entry) => entry.value !== '');
  const options = [
    ...values,
    ...selected
      .filter((value) => !values.some((entry) => entry.value === value))
      .map((value) => ({ value, count: 0 })),
  ];
  const single = TABLES[table.kind].single.includes(field);
  const toggle = (value: string): void => {
    let next: string[];
    if (selected.includes(value)) next = selected.filter((entry) => entry !== value);
    else next = single ? [value] : [...selected, value];
    table.change({ filters: { ...table.state.filters, [field]: next } });
  };
  return (
    <details className="facet">
      <summary>
        {FILTER_LABELS[field]}
        {selected.length > 0 ? (
          <span className="muted small"> {selected.length} selected</span>
        ) : null}
      </summary>
      <ul>
        {options.length === 0 ? <li className="muted small">No values yet</li> : null}
        {options.map((option) => (
          <li key={option.value}>
            <label>
              <input
                type="checkbox"
                checked={selected.includes(option.value)}
                onChange={() => toggle(option.value)}
              />
              <span className="min0 break grow">
                {labelOf(VALUE_LABELS[field] ?? {}, option.value)}
              </span>
              <span className="muted num">{option.count}</span>
            </label>
          </li>
        ))}
      </ul>
    </details>
  );
}

function SearchBox<T>({ table }: { table: Table<T> }) {
  const { q } = table.state;
  const [text, setText] = useState(q);
  const sent = useRef(q);
  const change = useRef(table.change);
  change.current = table.change;
  // The URL changed under us (Clear, Back, a link): follow it.
  useEffect(() => {
    if (q !== sent.current) {
      sent.current = q;
      setText(q);
    }
  }, [q]);
  useEffect(() => {
    if (text === sent.current) return undefined;
    const timer = window.setTimeout(() => {
      sent.current = text;
      change.current({ q: text });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [text]);
  return (
    <div>
      <input
        type="search"
        className="wide"
        aria-label="Search"
        placeholder="Search text, source, summary..."
        maxLength={SEARCH_MAX_LENGTH}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <p className="muted small">
        Search syntax: words, "exact phrase", ip:192.0.2.1, kind:..., verdict:incident, -word to
        exclude
      </p>
    </div>
  );
}

export function Toolbar<T>({ table, children }: { table: Table<T>; children?: ReactNode }) {
  const { state, kind } = table;
  const spec = TABLES[kind];
  const sorts = spec.sorts.length > 0 ? spec.sorts : [{ value: '', label: 'Time' }];
  return (
    <div className="toolbar" role="search">
      <SearchBox table={table} />
      {children}
      <div className="row top">
        {spec.filters.map((field) => (
          <FacetFilter key={field} table={table} field={field} />
        ))}
      </div>
      <div className="row">
        <label className="inline">
          <span className="muted">From</span>
          <input
            type="date"
            value={state.from.slice(0, 10)}
            onChange={(event) => table.change({ from: event.target.value })}
          />
        </label>
        <label className="inline">
          <span className="muted">To</span>
          <input
            type="date"
            value={state.to.slice(0, 10)}
            onChange={(event) => table.change({ to: event.target.value })}
          />
        </label>
        {hasActiveFilters(state) ? (
          <button
            type="button"
            onClick={() =>
              table.change({ q: '', filters: {}, from: '', to: '', acknowledged: 'false' })
            }
          >
            Clear filters
          </button>
        ) : null}
      </div>
      <div className="row" role="group" aria-label="Sort by">
        <span className="muted">Sort by</span>
        {sorts.map((sort) => {
          const active = state.sort === sort.value;
          const arrow = state.order === 'asc' ? ' ↑' : ' ↓';
          return (
            <button
              key={sort.value}
              type="button"
              aria-pressed={active}
              onClick={() =>
                table.change({
                  sort: sort.value,
                  order: active && state.order === 'desc' ? 'asc' : 'desc',
                })
              }
            >
              {sort.label}
              {active ? arrow : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Pager<T>({ table, page }: { table: Table<T>; page: Page<T> }) {
  const { state } = table;
  const from = page.total === 0 ? 0 : (state.page - 1) * state.pageSize + 1;
  const to = Math.min(page.total, state.page * state.pageSize);
  const pages = Math.max(1, page.totalPages);
  return (
    <nav className="row pager" aria-label="Pagination">
      <span className="muted">
        {formatNumber(from)} to {formatNumber(to)} of {formatNumber(page.total)}
      </span>
      <label className="inline">
        <span className="muted">Rows per page</span>
        <select
          value={state.pageSize}
          onChange={(event) => table.change({ pageSize: Number(event.target.value) })}
        >
          {PAGE_SIZES.map((size) => (
            <option key={size} value={size}>
              {size}
            </option>
          ))}
        </select>
      </label>
      <span className="grow" />
      <button
        type="button"
        disabled={state.page <= 1}
        onClick={() => table.change({ page: Math.max(1, Math.min(state.page - 1, pages)) })}
      >
        Previous
      </button>
      <span>
        Page {state.page} of {pages}
      </span>
      <button
        type="button"
        disabled={state.page >= pages}
        onClick={() => table.change({ page: state.page + 1 })}
      >
        Next
      </button>
    </nav>
  );
}

/** The rows with their loading, failed and empty states, and the pager. */
export function TableBody<T>({
  table,
  empty = 'Nothing recorded yet.',
  children,
}: {
  table: Table<T>;
  empty?: string;
  children: (rows: T[]) => ReactNode;
}) {
  const { query, state } = table;
  if (query.error !== null) {
    return (
      <ErrorNotice title="This list could not be loaded." error={query.error} onRetry={query.reload} />
    );
  }
  if (query.data === null) {
    return (
      <p role="status" className="muted">
        Loading...
      </p>
    );
  }
  return (
    <>
      {query.data.items.length === 0 ? (
        <p className="notice">{hasActiveFilters(state) ? 'No rows match these filters.' : empty}</p>
      ) : (
        children(query.data.items)
      )}
      <Pager table={table} page={query.data} />
    </>
  );
}
