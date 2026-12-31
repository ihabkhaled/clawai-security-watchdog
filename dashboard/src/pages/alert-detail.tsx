import type { AlertDetail } from '../api/types';
import { acknowledgeAlert, getAlertDetail } from '../api/watchdog';
import { AlertAiCard } from '../components/ai-analysis';
import { CampaignSummary } from '../components/campaign';
import { showToast, useAction } from '../components/toast';
import { AlertTriage } from '../components/triage';
import {
  AddressLink,
  Badge,
  Fields,
  OutcomeBadge,
  QueryView,
  SeverityBadge,
  VerdictBadge,
} from '../components/ui';
import {
  banCheckCommand,
  formatDateTime,
  formatNumber,
  labelOf,
  logSearchCommand,
} from '../lib/format';
import {
  DELIVERY_LABELS,
  DOMAIN_LABELS,
  MATCH_PART_LABELS,
  OUTCOME_LABELS,
  OUTCOME_MEANINGS,
} from '../lib/labels';
import { Link } from '../lib/router';
import { sourceEventsLink } from '../lib/table-state';
import { useQuery } from '../lib/use-query';

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied.');
  } catch {
    showToast('Could not copy.', true);
  }
}

const dash = (value: string | number | null | undefined): string => String(value ?? '-');

function Outcome({ data }: { data: AlertDetail }) {
  const { alert, evidence } = data;
  return (
    <section className="card">
      <h3>What happened</h3>
      {alert.outcome === undefined ? (
        <p className="muted">No outcome was recorded for this alert.</p>
      ) : (
        <>
          <OutcomeBadge outcome={alert.outcome} />
          <p>{labelOf(OUTCOME_MEANINGS, alert.outcome)}</p>
        </>
      )}
      {evidence === null ? null : (
        <Fields
          fields={[
            { label: 'HTTP status', value: dash(evidence.status) },
            { label: 'Bytes sent', value: dash(evidence.bytesSent) },
          ]}
        />
      )}
    </section>
  );
}

function Request({ data }: { data: AlertDetail }) {
  const { alert, evidence } = data;
  return (
    <section className="card">
      <h3>The request</h3>
      <Fields
        fields={[
          {
            label: 'Source address',
            value: alert.source === null ? '-' : <AddressLink source={alert.source} />,
          },
          { label: 'Method', value: dash(evidence?.method) },
          { label: 'Requested path', value: dash(evidence?.path) },
          { label: 'User agent', value: dash(evidence?.userAgent) },
          { label: 'Referring page', value: dash(evidence?.referer) },
          { label: 'Log file', value: dash(evidence?.logFile) },
        ]}
      />
      {evidence === null ? (
        <p className="muted">The request evidence for this alert is not available.</p>
      ) : null}
      {evidence?.line ? (
        <>
          <p className="muted small">Raw log line</p>
          <pre dir="ltr">{evidence.line}</pre>
        </>
      ) : null}
    </section>
  );
}

function Why({ data }: { data: AlertDetail }) {
  const { alert, evidence, guidance } = data;
  const family = evidence?.probeFamily;
  return (
    <section className="card">
      <h3>Why it fired</h3>
      <Fields fields={[{ label: 'Kind', value: dash(alert.kind) }]} />
      {evidence === null || evidence.matches.length === 0 ? null : (
        <>
          <p className="muted small">Matched attack families</p>
          <ul>
            {evidence.matches.map((match, index) => (
              <li key={index} className="break">
                {match.category}, {labelOf(MATCH_PART_LABELS, match.part)}:{' '}
                <code>{match.pattern}</code>
              </li>
            ))}
          </ul>
        </>
      )}
      {family === undefined ? null : (
        <p className="break">
          Probe family: {family.name}
          {family.cves.length === 0 ? '' : ` (${family.cves.join(', ')})`}
        </p>
      )}
      {guidance === null ? (
        <p className="muted">No guidance is available for this alert.</p>
      ) : (
        <>
          <p className="strong">{guidance.title}</p>
          <Fields
            fields={[
              { label: 'What it means', value: guidance.meaning },
              { label: 'When it is a false alarm', value: guidance.falsePositives },
              { label: 'What to check', value: guidance.check },
              { label: 'When to escalate', value: guidance.escalate },
            ].filter((field) => field.value !== '')}
          />
        </>
      )}
    </section>
  );
}

function CampaignCard({ data }: { data: AlertDetail }) {
  const campaign = data.alert.campaign;
  if (campaign === undefined) return null;
  return (
    <section className="card">
      <h3>Grouped attack run</h3>
      <CampaignSummary
        campaign={campaign}
        kind={data.alert.kind}
        family={data.evidence?.probeFamily?.name}
      />
      <p className="muted small">Paths requested</p>
      <ul>
        {campaign.paths.map((path) => (
          <li key={path} className="break">
            <code>{path}</code>
          </li>
        ))}
      </ul>
      {campaign.sources.length === 0 ? null : (
        <>
          <p className="muted small">Source addresses</p>
          <ul className="row plain">
            {campaign.sources.map((source) => (
              <li key={source}>
                <AddressLink source={source} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function History({ data }: { data: AlertDetail }) {
  const { alert } = data;
  const counts = Object.entries(alert.outcomeCounts ?? {})
    .map(([outcome, count]) => `${labelOf(OUTCOME_LABELS, outcome)}: ${count}`)
    .join('\n');
  return (
    <section className="card">
      <h3>History</h3>
      <Fields
        fields={[
          { label: 'First seen', value: formatDateTime(alert.firstSeenAt ?? alert.createdAt) },
          { label: 'Last seen', value: formatDateTime(alert.lastSeenAt ?? alert.createdAt) },
          { label: 'Occurrences', value: formatNumber(alert.occurrenceCount ?? 1) },
          { label: 'Delivery status', value: labelOf(DELIVERY_LABELS, alert.status) },
          { label: 'Alert ID', value: alert.id },
          ...(counts === '' ? [] : [{ label: 'Requests per outcome', value: counts }]),
        ]}
      />
    </section>
  );
}

function Context({ data }: { data: AlertDetail }) {
  const { context, alert } = data;
  return (
    <section className="card">
      <h3>Related events and bans</h3>
      <p className="muted">Time window checked: {context.windowHours} hours</p>
      {context.signedInAt === null ? null : (
        <p className="danger-text strong">
          This address had signed in successfully before this attack:{' '}
          {formatDateTime(context.signedInAt)}
        </p>
      )}
      {context.adminAccessAt === null ? null : (
        <p className="danger-text strong">
          This address had a successful admin request before this attack:{' '}
          {formatDateTime(context.adminAccessAt)}
        </p>
      )}
      <p>Other alerts from this address: {formatNumber(context.relatedAlerts)}</p>
      <p>Events from this address: {formatNumber(context.relatedEvents)}</p>
      {context.bans.length === 0 ? (
        <p className="muted">No ban of this address is recorded.</p>
      ) : (
        <ul>
          {context.bans.map((ban) => (
            <li key={`${ban.at}-${ban.jail}`} className="break">
              Banned on {formatDateTime(ban.at)} by jail {ban.jail}
            </li>
          ))}
        </ul>
      )}
      {alert.source === null ? null : (
        <Link to={sourceEventsLink(alert.source)}>Open related events</Link>
      )}
    </section>
  );
}

/** Copy only: nothing here runs a command or changes anything. */
function CopyActions({ data }: { data: AlertDetail }) {
  const { source } = data.alert;
  const logCommand = logSearchCommand(source);
  return (
    <>
      <button type="button" onClick={() => void copy(JSON.stringify(data, null, 2))}>
        Copy as JSON
      </button>
      <button type="button" onClick={() => void copy(banCheckCommand(source))}>
        Copy ban status command
      </button>
      {logCommand === null ? null : (
        <button type="button" onClick={() => void copy(logCommand)}>
          Copy log search command
        </button>
      )}
    </>
  );
}

export function AlertDetailPage({ id }: { id: string }) {
  const query = useQuery(`alert:${id}`, () => getAlertDetail(id), { keepPrevious: true });
  const action = useAction();
  const acknowledge = async (): Promise<void> => {
    const ok = await action.run(
      () => acknowledgeAlert(id),
      'Alert acknowledged.',
      'Could not acknowledge the alert.',
    );
    if (ok) query.reload();
  };
  return (
    <div className="stack">
      <Link to="/alerts">Back to alerts</Link>
      <QueryView
        query={query}
        loading="Loading the alert details..."
        failed="The alert details could not be loaded."
      >
        {(data) => (
          <>
            <div className="row">
              {data.alert.domain === null ? null : (
                <Badge>{labelOf(DOMAIN_LABELS, data.alert.domain)}</Badge>
              )}
              <SeverityBadge severity={data.alert.severity} />
              {data.alert.verdict ? <VerdictBadge verdict={data.alert.verdict} /> : null}
              <OutcomeBadge outcome={data.alert.outcome} />
              {data.alert.ownWorkActor ? <Badge>Our work: {data.alert.ownWorkActor}</Badge> : null}
              {data.alert.acknowledged ? <Badge>Acknowledged</Badge> : null}
            </div>
            <h2 className="break" dir="auto">
              {data.alert.explanation}
            </h2>
            <div className="row">
              {data.alert.acknowledged ? null : (
                <button
                  type="button"
                  className="primary"
                  disabled={action.isPending}
                  onClick={() => void acknowledge()}
                >
                  Acknowledge
                </button>
              )}
              <CopyActions data={data} />
            </div>
            <div className="grid2">
              <div className="stack">
                <Outcome data={data} />
                <Request data={data} />
                <CampaignCard data={data} />
              </div>
              <div className="stack">
                <Why data={data} />
                <Context data={data} />
                <History data={data} />
              </div>
            </div>
            <AlertAiCard alertId={id} />
            <AlertTriage alertId={id} />
          </>
        )}
      </QueryView>
    </div>
  );
}
