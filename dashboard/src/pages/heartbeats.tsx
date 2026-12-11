import { getRowFlagging, setRowFlagging, type RowFlagging } from '../api/features';
import type { HistoryItem } from '../api/types';
import { listHeartbeats, searchHistory } from '../api/watchdog';
import { ExportButtons } from '../components/export-buttons';
import { TableBody, Toolbar, useTable } from '../components/table';
import { useAction } from '../components/toast';
import { Badge, QueryView, Section, Segmented, SeverityBadge, Time } from '../components/ui';
import { watcherRows } from '../lib/domain';
import { labelOf } from '../lib/format';
import { DOMAIN_LABELS, STATE_LABELS, STATE_TONES } from '../lib/labels';
import { navigate, useLocation } from '../lib/router';
import { toExportQuery } from '../lib/table-state';
import { useQuery } from '../lib/use-query';

function State({ state }: { state: string }) {
  return <Badge tone={STATE_TONES[state] ?? 'muted'}>{labelOf(STATE_LABELS, state)}</Badge>;
}

function Current() {
  const query = useQuery('heartbeats', listHeartbeats, { pollMs: 10_000 });
  return (
    <QueryView
      query={query}
      loading="Loading watcher status..."
      failed="The watcher status could not be loaded."
    >
      {(data) => (
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Domain</th>
              <th scope="col">Status</th>
              <th scope="col">Severity</th>
              <th scope="col">Last heartbeat</th>
              <th scope="col">Reason code</th>
              <th scope="col">Message</th>
            </tr>
          </thead>
          <tbody>
            {watcherRows(data).map((row) => (
              <tr key={row.domain}>
                <td data-label="Domain" className="strong">
                  {labelOf(DOMAIN_LABELS, row.domain)}
                </td>
                <td data-label="Status">
                  <State state={row.state} />
                </td>
                <td data-label="Severity">
                  {row.severity === null ? '-' : <SeverityBadge severity={row.severity} />}
                </td>
                <td data-label="Last heartbeat">
                  <span>
                    {row.lastHeartbeatAt === null ? (
                      'Never reported'
                    ) : (
                      <Time value={row.lastHeartbeatAt} />
                    )}
                    {row.intervalSeconds === null ? null : (
                      <span className="muted small">
                        {' '}
                        every {Math.round(row.intervalSeconds)} s
                      </span>
                    )}
                  </span>
                </td>
                <td data-label="Reason code" className="break">
                  {row.reason ?? '-'}
                </td>
                <td data-label="Message" className="break" dir="auto">
                  {row.message || '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </QueryView>
  );
}

function HistoryTable() {
  const table = useTable<HistoryItem>('history', searchHistory, 60_000);
  return (
    <>
      <p className="muted">
        A row for every change of state, plus a sample of each watcher every five minutes.
      </p>
      <Toolbar table={table} />
      <ExportButtons
        dataset="history"
        formats={['csv', 'json']}
        filters={() => toExportQuery(table.apiQuery)}
      />
      <TableBody table={table}>
        {(rows) => (
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Domain</th>
                <th scope="col">State</th>
                <th scope="col">Severity</th>
                <th scope="col">Reason code</th>
                <th scope="col">Message</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td data-label="Time">
                    <Time value={row.at} />
                  </td>
                  <td data-label="Domain">{labelOf(DOMAIN_LABELS, row.domain)}</td>
                  <td data-label="State">
                    <State state={row.state} />
                  </td>
                  <td data-label="Severity">
                    <SeverityBadge severity={row.severity} />
                  </td>
                  <td data-label="Reason code" className="break">
                    {row.reason ?? '-'}
                  </td>
                  <td data-label="Message" className="break" dir="auto">
                    {row.message}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableBody>
    </>
  );
}

function RowFlaggingSwitch({ data, onChanged }: { data: RowFlagging; onChanged: () => void }) {
  const action = useAction();
  const toggle = async (): Promise<void> => {
    const ok = await action.run(
      () => setRowFlagging(!data.enabled),
      'Setting saved.',
      'Could not save the setting.',
    );
    if (ok) onChanged();
  };
  return (
    <div className="card">
      <div className="row">
        <span className="strong">
          Flagging of sensitive database names is {data.enabled ? 'on' : 'off'}
        </span>
        <span className="grow" />
        <button type="button" disabled={action.isPending} onClick={() => void toggle()}>
          {data.enabled ? 'Turn off' : 'Turn on'}
        </button>
      </div>
      <p className="muted">
        Raises an alert when a Postgres query names a table or column such as password, token or
        card. Only the names are recorded, never the data in them. A change applies within a minute.
      </p>
    </div>
  );
}

function RowFlaggingCard() {
  const query = useQuery('row-flagging', getRowFlagging, { keepPrevious: true });
  return (
    <QueryView query={query} loading="Loading the setting..." failed="Could not load the setting.">
      {(data) => <RowFlaggingSwitch data={data} onChanged={query.reload} />}
    </QueryView>
  );
}

export function Heartbeats() {
  const { params } = useLocation();
  const view = params.get('view') === 'history' ? 'history' : 'current';
  return (
    <Section
      title="Watcher status"
      description="Every watcher's last heartbeat, so one that stopped reporting stands out."
    >
      <Segmented
        label="Watcher status views"
        options={[
          { value: 'current', label: 'Current' },
          { value: 'history', label: 'History' },
        ]}
        value={view}
        // Each view has its own filters, so switching starts clean.
        onChange={(next) =>
          navigate(next === 'history' ? '/heartbeats?view=history' : '/heartbeats', true)
        }
      />
      {view === 'history' ? (
        <HistoryTable />
      ) : (
        <>
          <Current />
          <RowFlaggingCard />
        </>
      )}
    </Section>
  );
}
