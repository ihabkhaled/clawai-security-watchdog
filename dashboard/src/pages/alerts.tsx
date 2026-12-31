import { useState } from 'react';
import type { Alert } from '../api/types';
import { acknowledgeAlert, bulkAcknowledge, searchAlerts } from '../api/watchdog';
import { CampaignSummary } from '../components/campaign';
import { ExportButtons } from '../components/export-buttons';
import { TableBody, Toolbar, useTable } from '../components/table';
import { useAction } from '../components/toast';
import {
  AddressLink,
  Badge,
  OutcomeBadge,
  Section,
  Segmented,
  SeverityBadge,
  Time,
  VerdictBadge,
} from '../components/ui';
import { formatDateTime, labelOf } from '../lib/format';
import { DELIVERY_LABELS, DOMAIN_LABELS } from '../lib/labels';
import { Link } from '../lib/router';
import { toExportQuery } from '../lib/table-state';

const BULK_MAX = 200;

function AlertRow({
  alert,
  selected,
  onSelect,
  onAcknowledge,
  busy,
}: {
  alert: Alert;
  selected: boolean;
  onSelect: () => void;
  onAcknowledge: () => void;
  busy: boolean;
}) {
  const occurrences = alert.occurrenceCount ?? 1;
  const detail = `/alerts/${encodeURIComponent(alert.id)}`;
  return (
    <li className="card">
      <div className="row">
        {alert.acknowledged ? null : (
          <label className="check">
            <input
              type="checkbox"
              checked={selected}
              onChange={onSelect}
              aria-label={`Select alert: ${alert.explanation}`}
            />
          </label>
        )}
        {alert.domain === null ? null : <Badge>{labelOf(DOMAIN_LABELS, alert.domain)}</Badge>}
        <SeverityBadge severity={alert.severity} />
        {alert.verdict ? <VerdictBadge verdict={alert.verdict} /> : null}
        <OutcomeBadge outcome={alert.outcome} />
        {alert.ownWorkActor ? <Badge>Our work: {alert.ownWorkActor}</Badge> : null}
        {alert.acknowledged ? <Badge>Acknowledged</Badge> : null}
        {alert.status === 'stored' || alert.status === 'email-failed' ? (
          <Badge tone={alert.status === 'email-failed' ? 'danger' : 'muted'}>
            {labelOf(DELIVERY_LABELS, alert.status)}
          </Badge>
        ) : null}
        <span className="grow" />
        <span className="muted small">
          <Time value={alert.createdAt} />
        </span>
      </div>
      <p className="break" dir="auto">
        <Link to={detail} className="title-link">
          {alert.explanation}
        </Link>
      </p>
      {alert.campaign ? <CampaignSummary campaign={alert.campaign} kind={alert.kind} /> : null}
      <div className="row small muted">
        {alert.source === null ? null : <AddressLink source={alert.source} />}
        {occurrences > 1 ? (
          <span>
            x{occurrences}, last seen {formatDateTime(alert.lastSeenAt ?? alert.createdAt)}
          </span>
        ) : null}
      </div>
      <div className="row">
        {alert.acknowledged ? null : (
          <button type="button" disabled={busy} onClick={onAcknowledge}>
            Acknowledge
          </button>
        )}
        <Link to={detail} className="button">
          Show details
        </Link>
      </div>
    </li>
  );
}

export function Alerts() {
  const table = useTable<Alert>('alerts', searchAlerts, 10_000);
  const action = useAction();
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  // Only what is on screen: a row that left the page is never acknowledged unseen.
  const selectable = (table.query.data?.items ?? [])
    .filter((row) => !row.acknowledged)
    .map((row) => row.id)
    .slice(0, BULK_MAX);
  const selected = selectable.filter((id) => picked.has(id));
  const allSelected = selectable.length > 0 && selected.length === selectable.length;

  const toggle = (id: string): void => {
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const acknowledgeOne = async (id: string): Promise<void> => {
    const ok = await action.run(
      () => acknowledgeAlert(id),
      'Alert acknowledged.',
      'Could not acknowledge the alert.',
    );
    if (ok) table.query.reload();
  };
  const acknowledgeSelected = async (): Promise<void> => {
    const ok = await action.run(
      () => bulkAcknowledge(selected),
      'Alerts acknowledged:',
      'The selected alerts could not be acknowledged.',
    );
    if (ok) {
      setPicked(new Set());
      table.query.reload();
    }
  };

  return (
    <Section
      title="Alerts"
      description="Search, filter and acknowledge every alert the watchdog raised."
    >
      <Segmented
        label="Alert views"
        options={[
          { value: 'exclude', label: 'Main list' },
          { value: 'only', label: 'Refused at edge' },
        ]}
        value={table.state.noise}
        onChange={(noise) => table.change({ noise })}
      />
      {table.state.noise === 'only' ? (
        <p className="muted">Grouped scans that the edge refused. Nothing was served to them.</p>
      ) : null}
      <Toolbar table={table}>
        <div className="row">
          <span className="muted">Acknowledgement</span>
          <Segmented
            label="Acknowledgement"
            options={[
              { value: 'false', label: 'Open' },
              { value: 'true', label: 'Acknowledged' },
              { value: 'all', label: 'All' },
            ]}
            value={table.state.acknowledged}
            onChange={(acknowledged) => table.change({ acknowledged })}
          />
        </div>
      </Toolbar>
      <ExportButtons
        dataset="alerts"
        formats={['csv', 'json']}
        filters={() => toExportQuery(table.apiQuery)}
      />
      {selectable.length === 0 ? null : (
        <div className="row">
          <label className="inline">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => setPicked(new Set(allSelected ? [] : selectable))}
            />
            Select all open alerts on this page
          </label>
          {selected.length === 0 ? null : (
            <>
              <span className="muted" aria-live="polite">
                {selected.length} selected
              </span>
              <button
                type="button"
                className="primary"
                disabled={action.isPending}
                onClick={() => void acknowledgeSelected()}
              >
                Acknowledge selected
              </button>
              <button type="button" onClick={() => setPicked(new Set())}>
                Clear selection
              </button>
            </>
          )}
        </div>
      )}
      <TableBody
        table={table}
        empty="No active alerts. An empty list does not prove that everything is monitored. Check the overview for watcher status."
      >
        {(items) => (
          <ul className="plain stack">
            {items.map((alert) => (
              <AlertRow
                key={alert.id}
                alert={alert}
                selected={picked.has(alert.id)}
                onSelect={() => toggle(alert.id)}
                onAcknowledge={() => void acknowledgeOne(alert.id)}
                busy={action.isPending}
              />
            ))}
          </ul>
        )}
      </TableBody>
    </Section>
  );
}
