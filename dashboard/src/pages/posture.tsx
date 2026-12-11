import { getOpsStatus, getPosture, type OpsStatus, type Posture } from '../api/features';
import { Badge, QueryView, Section, Segmented, SeverityBadge, Time } from '../components/ui';
import { labelOf } from '../lib/format';
import { updateParams, useLocation } from '../lib/router';
import { useQuery } from '../lib/use-query';

const RULES: Record<string, string> = {
  'attack-succeeded': 'An attack got through this month',
  'urgent-alert-open': 'High alerts are waiting for someone',
  'old-alert-open': 'Alerts have been open for more than a week',
  'watcher-silent': 'A watcher stopped reporting',
  'watcher-blind': 'A watcher has nothing to read',
  'exposure-critical': 'Something private is reachable from the internet',
  'exposure-weakness': 'The public site has a weak setting',
  'exposure-not-checked': 'The outside-in check has not run',
  'probed-weakness-affected': 'A weakness you have is being probed',
};

const VERDICTS: Record<string, string> = {
  affected: 'You run an affected version',
  'not-affected': 'Your version is not affected',
  'not-running': 'You do not run it',
  unknown: 'Cannot tell',
};

function Score({ data }: { data: Posture }) {
  const { record } = data;
  return (
    <>
      {data.history.length > 1 ? (
        <Segmented
          label="Months"
          options={data.history.map(({ month }) => ({ value: month, label: month }))}
          value={data.month}
          onChange={(month) => updateParams((next) => next.set('month', month))}
        />
      ) : null}
      {record === null ? (
        <p className="muted">No score was recorded for this month.</p>
      ) : (
        <div className="card">
          <p className="big">{record.score} out of 100</p>
          {record.deductions.length === 0 ? <p className="muted">No points lost.</p> : null}
          <ul className="plain stack">
            {record.deductions.map((deduction) => (
              <li key={deduction.rule}>
                <p className="strong">
                  {labelOf(RULES, deduction.rule)} (points lost: {deduction.points})
                </p>
                <p className="muted break">
                  Found: {deduction.count}. {deduction.examples.join(', ')}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Exposure({ exposure }: { exposure: OpsStatus['exposure'] }) {
  const { hostname, report } = exposure;
  if (hostname === null) {
    return (
      <p className="muted">
        No public host name is configured, so this check is off (WATCHDOG_MONITORED_DOMAINS).
      </p>
    );
  }
  if (report === null) return <p className="muted">The check has not run yet.</p>;
  return (
    <div className="card">
      <p className="break">
        Checked {hostname} at <Time value={report.checkedAt} />
      </p>
      <p>Open ports: {report.openPorts.join(', ') || '-'}</p>
      {report.tls?.expiresAt ? (
        <p>
          Certificate valid until <Time value={report.tls.expiresAt} />
        </p>
      ) : null}
      {report.issues.length === 0 ? <p className="muted">No problems found.</p> : null}
      <ul className="plain stack">
        {report.issues.map((issue) => (
          <li key={issue.id} className="row">
            <SeverityBadge severity={issue.severity === 'confirmed-threat' ? 'high' : 'medium'} />
            <span className="break">{issue.summary}</span>
          </li>
        ))}
      </ul>
      {report.inconclusive.length === 0 ? null : (
        <p className="muted">Some parts could not be checked this time.</p>
      )}
    </div>
  );
}

function Weaknesses({ watch }: { watch: OpsStatus['exploitWatch'] }) {
  if (watch === null) return <p className="muted">The exploit watch has not run yet.</p>;
  return (
    <>
      {watch.inventory.packages && watch.inventory.images ? null : (
        <p className="muted">
          The installed versions could not be fully read, so some answers are unknown.
        </p>
      )}
      {watch.rows.length === 0 ? (
        <p className="muted">No published weakness was probed in the last 7 days.</p>
      ) : null}
      <ul className="plain stack">
        {watch.rows.map((row) => (
          <li key={row.cve} className="card">
            <div className="row">
              <span className="strong">{row.cve}</span>
              <Badge tone={row.verdict === 'affected' ? 'danger' : 'muted'}>
                {labelOf(VERDICTS, row.verdict)}
              </Badge>
            </div>
            <p className="break">{row.probeName}</p>
            <p className="muted small">
              Requests: {row.requests}, answered with content: {row.served}
              {row.running === null ? '' : `. Running version: ${row.running}`}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

function Deployments({ items }: { items: OpsStatus['deployments'] }) {
  if (items.length === 0) return <p className="muted">No deployment has been recorded.</p>;
  return (
    <ul className="plain stack">
      {items.map((item) => (
        <li key={`${item.at}-${item.sha}`} className="card">
          <p>
            <code>{item.sha.slice(0, 9)}</code> <Time value={item.at} />
          </p>
          <p>
            New alerts: {item.alertsHourBefore} in the hour before, {item.alertsHourAfter} in the
            hour after
          </p>
          <p className="muted break">Services: {item.services.join(', ') || '-'}</p>
        </li>
      ))}
    </ul>
  );
}

export function PosturePage() {
  const { params } = useLocation();
  const month = params.get('month') ?? '';
  const posture = useQuery(`posture:${month}`, () => getPosture(month), { keepPrevious: true });
  const status = useQuery('ops-status', getOpsStatus, { pollMs: 60_000, keepPrevious: true });
  return (
    <>
      <Section
        title="Security posture"
        description="A score out of 100 for the month. Every point lost has a reason."
      >
        <QueryView
          query={posture}
          loading="Loading the score..."
          failed="The score could not be loaded."
        >
          {(data) => <Score data={data} />}
        </QueryView>
      </Section>
      <QueryView query={status} loading="Loading..." failed="This could not be loaded.">
        {(data) => (
          <>
            <Section title="What the internet can see">
              <Exposure exposure={data.exposure} />
            </Section>
            <Section title="Weaknesses being probed">
              <Weaknesses watch={data.exploitWatch} />
            </Section>
            <Section title="Deployments and what followed">
              <Deployments items={data.deployments} />
            </Section>
          </>
        )}
      </QueryView>
    </>
  );
}
