import type { ReactNode } from 'react';
import { ApiError } from '../api/client';
import { bareAddress, formatDateTime, formatNumber, isIpAddress, labelOf } from '../lib/format';
import {
  OUTCOME_LABELS,
  SEVERITY_LABELS,
  SEVERITY_TONES,
  VERDICT_LABELS,
  VERDICT_TONES,
  outcomeTone,
  type Tone,
} from '../lib/labels';
import { Link } from '../lib/router';
import { WINDOWS } from '../lib/table-state';
import type { QueryState } from '../lib/use-query';

// Much of what these components print can come from an attacker. React text nodes only.

export function Badge({ tone = 'muted', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge tone-${tone}`}>{children}</span>;
}

export function SeverityBadge({ severity }: { severity: string }) {
  return (
    <Badge tone={SEVERITY_TONES[severity] ?? 'muted'}>{labelOf(SEVERITY_LABELS, severity)}</Badge>
  );
}

export function VerdictBadge({ verdict }: { verdict: string }) {
  return (
    <Badge tone={VERDICT_TONES[verdict] ?? 'muted'}>{labelOf(VERDICT_LABELS, verdict)}</Badge>
  );
}

export function OutcomeBadge({ outcome }: { outcome: string | null | undefined }) {
  if (!outcome) return null;
  return <Badge tone={outcomeTone(outcome)}>{labelOf(OUTCOME_LABELS, outcome)}</Badge>;
}

export function AddressLink({ source }: { source: string }) {
  const address = bareAddress(source);
  return isIpAddress(address) ? (
    <Link to={`/addresses/${encodeURIComponent(address)}`} className="break">
      {address}
    </Link>
  ) : (
    <span className="break">{source}</span>
  );
}

function describeError(error: Error): { text: string; detail: string } {
  if (!(error instanceof ApiError)) return { text: '', detail: error.message };
  const detail = [error.status || null, error.code || null].filter(Boolean).join(' ');
  if (error.status === 503) {
    return { text: 'The session check is unavailable right now. Try again in a moment.', detail };
  }
  if (error.status === 502 || error.status === 504) {
    return { text: 'The watchdog service could not be reached.', detail };
  }
  return { text: error.message, detail };
}

export function ErrorNotice({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: Error;
  onRetry: () => void;
}) {
  const { text, detail } = describeError(error);
  return (
    <div role="alert" className="notice notice-danger">
      <p className="strong">{title}</p>
      {text === '' ? null : <p className="break">{text}</p>}
      {detail === '' ? null : <p className="muted small break">Details: {detail}</p>}
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

/** Loading, failed, or the content. */
export function QueryView<T>({
  query,
  loading,
  failed,
  children,
}: {
  query: QueryState<T>;
  loading: string;
  failed: string;
  children: (data: T) => ReactNode;
}) {
  if (query.error !== null) {
    return <ErrorNotice title={failed} error={query.error} onRetry={query.reload} />;
  }
  if (query.data === null) {
    return (
      <p role="status" className="muted">
        {loading}
      </p>
    );
  }
  return <>{children(query.data)}</>;
}

export function Section({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="section" aria-label={title}>
      <div className="section-head">
        <div className="min0">
          <h2 className="break">{title}</h2>
          {description === undefined ? null : <p className="muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Fields({ fields }: { fields: readonly { label: string; value: ReactNode }[] }) {
  return (
    <dl className="fields">
      {fields.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd dir="auto">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function WindowSwitch({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return <Segmented label="Time window" options={WINDOWS} value={value} onChange={onChange} />;
}

/** Labelled bars; the number is always written out. */
export function CountList({
  title,
  items,
  render,
}: {
  title: string;
  items: readonly { value: string; count: number }[];
  render: (value: string) => ReactNode;
}) {
  const max = Math.max(1, ...items.map((item) => item.count));
  return (
    <div className="card">
      <h3>{title}</h3>
      {items.length === 0 ? <p className="muted">Nothing recorded.</p> : null}
      <ul className="bars">
        {items.map((item) => (
          <li key={item.value}>
            <div className="bar-label">
              <span className="min0 break">
                {item.value ? render(item.value) : <span className="muted">Not set</span>}
              </span>
              <span className="num">{formatNumber(item.count)}</span>
            </div>
            <div className="meter" aria-hidden="true">
              <div style={{ width: `${(item.count / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Time({ value }: { value: string | null | undefined }) {
  return <time dateTime={value ?? undefined}>{formatDateTime(value)}</time>;
}
