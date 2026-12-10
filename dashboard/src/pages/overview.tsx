import type { Heartbeat } from '../api/types';
import { listHeartbeats, searchAlerts, searchEvents } from '../api/watchdog';
import { ExportButtons } from '../components/export-buttons';
import { QueryView, Section, VerdictBadge, WindowSwitch } from '../components/ui';
import { outcomeTiles, watcherRows } from '../lib/domain';
import { formatNumber, labelOf } from '../lib/format';
import { DOMAIN_LABELS, STATE_LABELS, STATE_TONES, VERDICT_LABELS } from '../lib/labels';
import { Link, updateParams, useLocation } from '../lib/router';
import { WINDOWS, eventsLink, parseWindow, windowStart } from '../lib/table-state';
import { useQuery } from '../lib/use-query';

const POLL_MS = 10_000;
const SLOW_POLL_MS = 60_000;

function NotMonitoring({ rows, hasAlerts }: { rows: Heartbeat[]; hasAlerts: boolean }) {
  return (
    <div role="status" className="notice notice-warn">
      <p className="strong">
        {hasAlerts
          ? 'Some watchers are not monitoring'
          : 'No alerts, but some watchers are not monitoring'}
      </p>
      <ul>
        {rows.map((row) => (
          <li key={row.domain} className="break" dir="auto">
            {labelOf(DOMAIN_LABELS, row.domain)}:{' '}
            {row.message === '' ? labelOf(STATE_LABELS, row.state) : row.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Overview() {
  const { params } = useLocation();
  const report = parseWindow(params.get('report'));
  const heartbeats = useQuery('heartbeats', listHeartbeats, { pollMs: POLL_MS });
  const alerts = useQuery(
    'open-count',
    () => searchAlerts({ acknowledged: 'false', page: 1, pageSize: 1 }),
    { pollMs: POLL_MS },
  );
  // One row is asked for: the facets carry the counts.
  const events = useQuery(
    'verdict-counts',
    async () => {
      const since = windowStart(WINDOWS[0].ms);
      const page = await searchEvents({ from: since, page: 1, pageSize: 1 });
      return { since, facets: page.facets };
    },
    { pollMs: SLOW_POLL_MS },
  );

  const rows = heartbeats.data === null ? null : watcherRows(heartbeats.data);
  const notMonitoring = rows?.filter((row) => row.state !== 'active') ?? [];
  const open = alerts.data?.total ?? null;

  return (
    <>
      <Section title="Watcher status">
        <QueryView
          query={heartbeats}
          loading="Loading watcher status..."
          failed="The watcher status could not be loaded."
        >
          {() => (
            <>
              {notMonitoring.length > 0 ? (
                <NotMonitoring rows={notMonitoring} hasAlerts={open !== 0} />
              ) : null}
              <ul className="row plain">
                {Object.entries(STATE_LABELS).map(([state, label]) => (
                  <li key={state} className="inline">
                    <span
                      className={`dot tone-${STATE_TONES[state] ?? 'muted'}`}
                      aria-hidden="true"
                    />
                    {label}
                    <strong className="num">
                      {rows?.filter((row) => row.state === state).length}
                    </strong>
                  </li>
                ))}
              </ul>
            </>
          )}
        </QueryView>
        <Link to="/heartbeats">View all watchers</Link>
      </Section>

      <Section
        title="What attacks got in the last 24 hours"
        description="Only events with a recorded outcome are counted."
      >
        <QueryView
          query={events}
          loading="Loading..."
          failed="The attack outcomes could not be loaded."
        >
          {({ since, facets }) => (
            <ul className="tiles">
              {outcomeTiles(facets['outcome'] ?? []).map((tile) => (
                <li key={tile.key}>
                  <Link
                    to={eventsLink('outcome', tile.outcomes, since)}
                    className={tile.key !== 'refused' && tile.count > 0 ? 'tile tile-alarm' : 'tile'}
                  >
                    <span>{tile.label}</span>
                    <span className="big">{formatNumber(tile.count)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </QueryView>
      </Section>

      <Section title="Events in the last 24 hours, by verdict">
        <QueryView
          query={events}
          loading="Loading..."
          failed="The verdict counts could not be loaded."
        >
          {({ since, facets }) => (
            <ul className="tiles">
              {Object.keys(VERDICT_LABELS).map((verdict) => (
                <li key={verdict}>
                  <Link to={eventsLink('verdict', [verdict], since)} className="tile">
                    <VerdictBadge verdict={verdict} />
                    <span className="big">
                      {formatNumber(
                        facets['verdict']?.find((entry) => entry.value === verdict)?.count ?? 0,
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </QueryView>
      </Section>

      <Section title="Active alerts">
        <QueryView query={alerts} loading="Loading alerts..." failed="The alerts could not be loaded.">
          {(page) => (
            <>
              <p className="big">{formatNumber(page.total)} open alerts</p>
              {page.total === 0 && rows === null ? (
                <p className="muted">
                  The watcher status could not be checked, so this does not confirm that everything
                  is monitored.
                </p>
              ) : null}
              {page.total === 0 && rows !== null && notMonitoring.length === 0 ? (
                <p className="muted">Every watcher is quiet right now.</p>
              ) : null}
            </>
          )}
        </QueryView>
        <Link to="/alerts">View all alerts</Link>
      </Section>

      <Section
        title="Incident report"
        description="A summary of the chosen window, as a file you can keep or share."
      >
        <WindowSwitch
          value={report.value}
          onChange={(value) => updateParams((next) => next.set('report', value))}
        />
        <ExportButtons
          dataset="report"
          formats={['md', 'json']}
          filters={() => ({ from: windowStart(report.ms), to: new Date().toISOString() })}
        />
      </Section>
    </>
  );
}
