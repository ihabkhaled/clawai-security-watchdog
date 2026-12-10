import { getAddress } from '../api/watchdog';
import {
  Badge,
  CountList,
  Fields,
  OutcomeBadge,
  QueryView,
  Section,
  Time,
} from '../components/ui';
import { formatDateTime, formatNumber, isIpAddress, labelOf } from '../lib/format';
import { ADDRESS_TAG_LABELS, OUTCOME_LABELS } from '../lib/labels';
import { Link } from '../lib/router';
import { sourceEventsLink } from '../lib/table-state';
import { useQuery } from '../lib/use-query';

const when = (value: string | null): string => (value === null ? 'Unknown' : formatDateTime(value));

function Profile({ address }: { address: string }) {
  const query = useQuery(`address:${address}`, () => getAddress(address));
  return (
    <QueryView
      query={query}
      loading="Loading the address profile..."
      failed="The address profile could not be loaded."
    >
      {(data) => (
        <div className="stack">
          {data.tags.length === 0 ? null : (
            <ul className="row plain" aria-label="Address labels">
              {data.tags.map((tag) => (
                <li key={tag}>
                  <Badge tone="warn">{labelOf(ADDRESS_TAG_LABELS, tag)}</Badge>
                </li>
              ))}
            </ul>
          )}
          <div className="grid2">
            <section className="card">
              <h3>Location and network</h3>
              {data.databaseAvailable ? (
                <Fields
                  fields={[
                    { label: 'Country', value: data.location?.country ?? 'Unknown' },
                    {
                      label: 'Network number (ASN)',
                      value: String(data.location?.asn ?? 'Unknown'),
                    },
                    { label: 'Network owner', value: data.location?.organisation ?? 'Unknown' },
                  ]}
                />
              ) : (
                <p className="muted">
                  No address database is installed, so the country and network of this address are
                  unknown.
                </p>
              )}
            </section>
            <section className="card">
              <h3>Activity</h3>
              <Fields
                fields={[
                  { label: 'First seen', value: when(data.firstSeenAt) },
                  { label: 'Last seen', value: when(data.lastSeenAt) },
                  { label: 'Events', value: formatNumber(data.events) },
                ]}
              />
              <Link to={sourceEventsLink(data.address)}>Open related events</Link>
            </section>
            <CountList title="Alerts by kind" items={data.alertsByKind} render={(value) => value} />
            <CountList
              title="What the requests got"
              items={data.outcomes}
              render={(value) => labelOf(OUTCOME_LABELS, value)}
            />
          </div>
          <section className="card">
            <h3>Bans</h3>
            {data.bans.length === 0 ? <p className="muted">Nothing recorded.</p> : null}
            <ul>
              {data.bans.map((ban) => (
                <li key={`${ban.at}-${ban.jail}`} className="break">
                  Banned on {formatDateTime(ban.at)} by jail {ban.jail}
                </li>
              ))}
            </ul>
          </section>
          <section className="card">
            <h3>Recent events</h3>
            {data.recent.length === 0 ? <p className="muted">Nothing recorded.</p> : null}
            <ul className="plain stack">
              {data.recent.map((entry) => (
                <li key={entry.id}>
                  <div className="row small muted">
                    <Time value={entry.detectedAt} />
                    <span className="break">{entry.kind}</span>
                    <OutcomeBadge outcome={entry.outcome} />
                  </div>
                  <p className="break" dir="auto">
                    {entry.summary}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </QueryView>
  );
}

export function Address({ address }: { address: string }) {
  return (
    <Section title={`Address ${address}`}>
      <Link to="/alerts">Back to alerts</Link>
      {isIpAddress(address) ? (
        <Profile address={address} />
      ) : (
        <p className="notice notice-warn">This is not an IP address.</p>
      )}
    </Section>
  );
}
