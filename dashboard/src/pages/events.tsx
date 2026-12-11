import { Fragment, useState } from 'react';
import type { WatchdogEvent } from '../api/types';
import { searchEvents } from '../api/watchdog';
import { ExportButtons } from '../components/export-buttons';
import { TableBody, Toolbar, useTable } from '../components/table';
import {
  AddressLink,
  OutcomeBadge,
  Section,
  SeverityBadge,
  Time,
  VerdictBadge,
} from '../components/ui';
import { formatEvidence, labelOf } from '../lib/format';
import { DOMAIN_LABELS } from '../lib/labels';
import { toExportQuery } from '../lib/table-state';

function Evidence({ evidence }: { evidence: unknown }) {
  const { text, truncated } = formatEvidence(evidence);
  if (text === '') return <p className="muted">No evidence was recorded for this event.</p>;
  return (
    <div className="stack">
      <pre dir="ltr">{text}</pre>
      {truncated ? <p className="muted small">Evidence shortened to 4000 characters.</p> : null}
    </div>
  );
}

export function Events() {
  const table = useTable<WatchdogEvent>('events', searchEvents, 30_000);
  const [expanded, setExpanded] = useState<string | null>(null);
  return (
    <Section
      title="Events explorer"
      description="Every event the watchdog recorded. Search, filter, sort and open a row to read its evidence."
    >
      <Toolbar table={table} />
      <ExportButtons
        dataset="events"
        formats={['csv', 'json', 'cef', 'ocsf']}
        filters={() => toExportQuery(table.apiQuery)}
      />
      <TableBody table={table}>
        {(rows) => (
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Severity</th>
                <th scope="col">Verdict</th>
                <th scope="col">Domain</th>
                <th scope="col">Source</th>
                <th scope="col">Kind</th>
                <th scope="col">Summary</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((event) => {
                const open = expanded === event.id;
                return (
                  <Fragment key={event.id}>
                    <tr>
                      <td data-label="Time">
                        <Time value={event.detectedAt} />
                      </td>
                      <td data-label="Severity">
                        <SeverityBadge severity={event.severity} />
                      </td>
                      <td data-label="Verdict">
                        <span className="row tight">
                          <VerdictBadge verdict={event.verdict} />
                          <OutcomeBadge outcome={event.outcome} />
                        </span>
                      </td>
                      <td data-label="Domain">{labelOf(DOMAIN_LABELS, event.domain)}</td>
                      <td data-label="Source">
                        <AddressLink source={event.source} />
                      </td>
                      <td data-label="Kind" className="break">
                        {event.kind ?? '-'}
                      </td>
                      <td data-label="Summary" className="summary">
                        <span className="break" dir="auto">
                          {event.summary}
                        </span>
                        <button
                          type="button"
                          className="link"
                          aria-expanded={open}
                          onClick={() => setExpanded(open ? null : event.id)}
                        >
                          {open ? 'Hide evidence' : 'Show evidence'}
                        </button>
                      </td>
                    </tr>
                    {open ? (
                      <tr className="detail-row">
                        <td colSpan={7}>
                          <Evidence evidence={event.evidence} />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </TableBody>
    </Section>
  );
}
