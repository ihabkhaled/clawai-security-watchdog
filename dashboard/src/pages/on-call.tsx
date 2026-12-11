import { getOnCall, type WatcherStatus } from '../api/features';
import { acknowledgeAlert } from '../api/watchdog';
import { useAction } from '../components/toast';
import { OutcomeBadge, QueryView, Section, SeverityBadge, Time } from '../components/ui';
import { Link } from '../lib/router';
import { useQuery } from '../lib/use-query';

function Watchers({ status }: { status: WatcherStatus }) {
  return (
    <div className={status.allReporting ? 'card' : 'card card-danger'}>
      <p className="strong">
        {status.allReporting
          ? `All ${status.total} watchers are reporting.`
          : `Only ${status.reporting} of ${status.total} watchers are reporting.`}
      </p>
      <ul className="plain stack">
        {status.problems.map((problem) => (
          <li key={problem.name} className="break">
            {problem.name}:{' '}
            {problem.state === 'silenced' ? 'Stopped reporting' : 'Not receiving input'}.{' '}
            <span className="muted">{problem.message}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OnCallPage() {
  const query = useQuery('on-call', getOnCall, { pollMs: 15_000, keepPrevious: true });
  const action = useAction();
  const acknowledge = async (id: string): Promise<void> => {
    const ok = await action.run(
      () => acknowledgeAlert(id),
      'Alert acknowledged.',
      'Could not acknowledge the alert.',
    );
    if (ok) query.reload();
  };
  return (
    <Section
      title="On call"
      description="Open high alerts, and attacks the server answered with content."
    >
      <QueryView query={query} loading="Loading..." failed="This could not be loaded.">
        {(data) => (
          <>
            <Watchers status={data.watchers} />
            <h3>Needs action now</h3>
            {data.alerts.length === 0 ? (
              <p className="muted">Nothing needs you right now.</p>
            ) : null}
            <ul className="plain stack">
              {data.alerts.map((alert) => (
                <li key={alert.id} className="card">
                  <div className="row">
                    <SeverityBadge severity={alert.severity} />
                    <OutcomeBadge outcome={alert.outcome} />
                    <span className="grow" />
                    <span className="muted small">
                      <Time value={alert.lastSeenAt ?? alert.createdAt} />
                    </span>
                  </div>
                  <Link to={`/alerts/${encodeURIComponent(alert.id)}`} className="title-link break">
                    {alert.explanation}
                  </Link>
                  <button
                    type="button"
                    disabled={action.isPending}
                    onClick={() => void acknowledge(alert.id)}
                  >
                    Acknowledge
                  </button>
                </li>
              ))}
            </ul>
            {data.total > data.alerts.length ? (
              <p className="muted">
                Showing {data.alerts.length} of {data.total}.{' '}
                <Link to="/alerts">See all alerts</Link>
              </p>
            ) : null}
            {data.lastDeployment === null ? null : (
              <p className="muted">
                Last deployment: <Time value={data.lastDeployment.at} />
              </p>
            )}
          </>
        )}
      </QueryView>
    </Section>
  );
}
