import type { Dashboard } from '../api/types';
import { getDashboard } from '../api/watchdog';
import {
  AddressLink,
  Badge,
  OutcomeBadge,
  QueryView,
  Section,
  Time,
  WindowSwitch,
} from '../components/ui';
import { familyRows, funnelSteps, hourCells, selfTestStatus } from '../lib/domain';
import { formatDateTime, formatNumber } from '../lib/format';
import { OUTCOME_MEANINGS } from '../lib/labels';
import { Link, updateParams, useLocation } from '../lib/router';
import { parseWindow } from '../lib/table-state';
import { useQuery } from '../lib/use-query';

function Attention({ items }: { items: Dashboard['needsAttention'] }) {
  return (
    <Section
      title="Needs attention"
      description="Requests that were served or ended in an error, unknown results, tampering and monitoring gaps."
    >
      {items.length === 0 ? (
        <p className="notice">
          Nothing in this period is listed here. That only counts if every watcher was running.{' '}
          <Link to="/heartbeats">Check watcher status</Link>
        </p>
      ) : (
        <>
          <ul className="plain stack">
            {items.map((item) => (
              <li key={item.id} className="card card-danger">
                <p className="break" dir="auto">
                  <Link to={`/alerts/${encodeURIComponent(item.id)}`} className="title-link">
                    {item.explanation || item.kind}
                  </Link>
                </p>
                <div className="row small muted">
                  <span className="break">{item.kind}</span>
                  <OutcomeBadge outcome={item.outcome} />
                  {item.source === null ? null : <AddressLink source={item.source} />}
                  <span>
                    Last seen <Time value={item.lastSeenAt} />
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <Link to="/alerts">Open all alerts</Link>
        </>
      )}
    </Section>
  );
}

function Funnel({ funnel }: { funnel: Dashboard['funnel'] }) {
  return (
    <Section title="How far attacks got" description="Attack requests, and where they stopped.">
      <ol className="bars">
        {funnelSteps(funnel).map((step) => (
          <li key={step.key}>
            <div className="bar-label">
              <span className="strong">{step.label}</span>
              <span className="num">
                {formatNumber(step.count)}{' '}
                <span className="muted small">({step.percent}% of attack requests)</span>
              </span>
            </div>
            <div className="meter" aria-hidden="true">
              <div style={{ width: `${step.percent}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Attackers({ attackers }: { attackers: Dashboard['topAttackers'] }) {
  return (
    <Section title="Top attackers" description="The addresses that sent the most attack requests.">
      {attackers.length === 0 ? (
        <p className="muted">No attacking addresses in this period.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Address</th>
              <th scope="col">Requests</th>
              <th scope="col">What they got</th>
              <th scope="col">Ban</th>
              <th scope="col">Last seen</th>
            </tr>
          </thead>
          <tbody>
            {attackers.map((row) => (
              <tr key={row.source}>
                <td data-label="Address">
                  <AddressLink source={row.source} />
                </td>
                <td data-label="Requests" className="num">
                  {formatNumber(row.requests)}
                </td>
                <td data-label="What they got">
                  <span className="row tight">
                    {Object.keys(row.outcomes).length === 0 ? 'Not recorded' : null}
                    {Object.entries(row.outcomes).map(([outcome, count]) => (
                      <span key={outcome} className="inline">
                        <OutcomeBadge outcome={outcome} />
                        <span className="num small">{formatNumber(count)}</span>
                      </span>
                    ))}
                  </span>
                </td>
                <td data-label="Ban">
                  <Badge tone={row.banned ? 'muted' : 'warn'}>
                    {row.banned ? 'Banned' : 'Not banned'}
                  </Badge>
                </td>
                <td data-label="Last seen">
                  <Time value={row.lastSeenAt} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

/** One small bar chart per family, told apart by its name and never by a colour. */
function Families({ families }: { families: Dashboard['families'] }) {
  const rows = familyRows(families);
  return (
    <Section
      title="Attack families over time"
      description="One chart per kind of attack, all on the same scale."
    >
      {rows.length === 0 ? <p className="muted">No attack families in this period.</p> : null}
      <ul className="grid2 plain">
        {rows.map((row) => (
          <li key={row.name} className="min0">
            <div className="bar-label">
              <span className="strong break" dir="auto">
                {row.name}
              </span>
              <span className="muted num">Requests: {formatNumber(row.total)}</span>
            </div>
            <div className="chart" role="img" aria-label={`${row.name}: ${row.total} requests`}>
              {row.points.map((point) => (
                <div
                  key={point.at}
                  style={{ height: `${point.percent}%` }}
                  title={`${formatDateTime(point.at)}: ${point.count} requests`}
                />
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Heatmap({ hours }: { hours: number[] }) {
  return (
    <Section
      title="Hour of the day"
      description="Attack requests per hour, in UTC. A darker cell means more requests."
    >
      <ol className="heatmap">
        {hourCells(hours).map((cell) => {
          const label = `${cell.hour}:00 UTC, requests: ${cell.count}`;
          return (
            <li key={cell.hour} className={`heat-${cell.level}`} title={label} aria-label={label}>
              <span className="muted small">{cell.hour}</span>
              <span className="num">{cell.count}</span>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

const SELF_TEST = {
  passed: ['ok', 'Passed'],
  failed: ['danger', 'Failed'],
  never: ['warn', 'No result yet'],
} as const;

function Health({ data }: { data: Dashboard }) {
  const { timeToAcknowledge: ack, selfTest } = data;
  const [tone, label] = SELF_TEST[selfTestStatus(selfTest)];
  return (
    <div className="grid2">
      <section className="card" aria-label="Watchdog self-test">
        <h3>Watchdog self-test</h3>
        <p className="muted">
          The watchdog sends itself a harmless bad request and checks that it notices. Anything but a
          pass means detection is not proven.
        </p>
        <Badge tone={tone}>{label}</Badge>
        <ul className="plain muted">
          {selfTest.lastOkAt === null ? null : (
            <li>
              Last pass: <Time value={selfTest.lastOkAt} />
            </li>
          )}
          {selfTest.lastFailedAt === null ? null : (
            <li>
              Last failure: <Time value={selfTest.lastFailedAt} />
            </li>
          )}
          <li>
            {selfTest.logToAlertSeconds === null
              ? 'The delay from log line to alert has not been measured.'
              : `From log line to alert: ${Math.round(selfTest.logToAlertSeconds)} seconds`}
          </li>
        </ul>
      </section>
      <section className="card" aria-label="Time to acknowledge">
        <h3>Time to acknowledge</h3>
        <p className="muted">How long an alert waits before someone acknowledges it.</p>
        <p className="strong">
          {ack.medianMinutes === null
            ? 'No acknowledged alerts to measure in this period.'
            : `Typical (median) wait: ${Math.round(ack.medianMinutes)} minutes`}
        </p>
        <p className="muted">Alerts acknowledged: {formatNumber(ack.count)}</p>
      </section>
    </div>
  );
}

function Glossary() {
  return (
    <details className="card">
      <summary className="strong">What the labels mean</summary>
      <dl className="stack">
        {Object.entries(OUTCOME_MEANINGS).map(([outcome, meaning]) => (
          <div key={outcome} className="row">
            <dt>
              <OutcomeBadge outcome={outcome} />
            </dt>
            <dd>{meaning}</dd>
          </div>
        ))}
        <div className="row">
          <dt>
            <Badge>Banned</Badge>
          </dt>
          <dd>A ban was recorded for this address.</dd>
        </div>
        <div className="row">
          <dt>
            <Badge tone="warn">Not banned</Badge>
          </dt>
          <dd>No ban was recorded, so this address may still be able to send requests.</dd>
        </div>
      </dl>
    </details>
  );
}

export function AttackDashboard() {
  const { params } = useLocation();
  const window = parseWindow(params.get('window'));
  const query = useQuery(`dashboard:${window.value}`, () => getDashboard(window.value), {
    pollMs: 60_000,
  });
  return (
    <Section
      title="Attack dashboard"
      description="What needs a person first, then how the attacks went."
      actions={
        <WindowSwitch
          value={window.value}
          onChange={(value) => updateParams((next) => next.set('window', value))}
        />
      }
    >
      <QueryView
        query={query}
        loading="Loading the dashboard..."
        failed="The dashboard could not be loaded."
      >
        {(data) => (
          <div className="main-stack">
            <Attention items={data.needsAttention} />
            <Funnel funnel={data.funnel} />
            <Attackers attackers={data.topAttackers} />
            <Families families={data.families} />
            <Heatmap hours={data.hourOfDay} />
            <Health data={data} />
            <Glossary />
          </div>
        )}
      </QueryView>
    </Section>
  );
}
