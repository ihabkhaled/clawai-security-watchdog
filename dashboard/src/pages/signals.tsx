import type { ReactNode } from 'react';
import { getSignals, type Signals } from '../api/features';
import { AddressLink, QueryView, Section, Time, WindowSwitch } from '../components/ui';
import { formatDateTime, formatNumber, labelOf } from '../lib/format';
import { updateParams, useLocation } from '../lib/router';
import { useQuery } from '../lib/use-query';

const LAYERS: Record<string, string> = {
  edge: 'Web server',
  connections: 'Connection limit',
  service: 'The application',
};

const VISITORS: Record<string, string> = {
  'verified-crawler': 'Verified crawler',
  'fake-crawler': 'Fake crawler',
  'unchecked-crawler': 'Unverified crawler',
  automation: 'Automation',
  browser: 'Browser',
};

const address = (value: string | null): ReactNode =>
  value === null || value === '' ? '-' : <AddressLink source={value} />;

/** One titled table. Every cell is a React node, so log text can never become markup. */
function Table({
  title,
  description,
  columns,
  rows,
}: {
  title: string;
  description: string;
  columns: readonly string[];
  rows: readonly ReactNode[][];
}) {
  return (
    <Section title={title} description={description}>
      {rows.length === 0 ? (
        <p className="muted">Nothing recorded in this period.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {row.map((cell, position) => (
                  <td key={position} data-label={columns[position]} className="break">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}

function feedNote({ signInFeed }: Signals): string | null {
  if (!signInFeed.configured) {
    return 'Off: no sign-in feed is set up (WATCHDOG_AUTH_ACTIVITY_URL and WATCHDOG_AUTH_ACTIVITY_TOKEN).';
  }
  if (signInFeed.error !== null) return `Sign-ins cannot be read: ${signInFeed.error}`;
  return signInFeed.lastSuccessAt === null ? 'Sign-ins have not been read yet.' : null;
}

function Content({ data }: { data: Signals }) {
  const note = feedNote(data);
  return (
    <>
      <Table
        title="Leaked keys"
        description="Key shapes found in logs or public pages. The key itself is never stored or shown."
        columns={['When', 'Key type', 'Found in', 'Proven yours']}
        rows={data.secrets.map((row) => [
          <Time value={row.at} />,
          row.shape,
          `${row.place}: ${row.where}`,
          row.verified ? 'Yes' : 'No',
        ])}
      />
      <p className="muted">
        {data.responseScan === null
          ? 'Public pages have not been scanned yet. The scan runs only when WATCHDOG_SELF_TEST_URL is set.'
          : `Public pages last scanned ${formatDateTime(data.responseScan.lastRunAt)}: ${data.responseScan.checked} checked.`}
      </p>
      <Table
        title="New outbound connections"
        description="Hosts a service reached for the first time. A filled attacker column means an attack request came just before."
        columns={['When', 'Service', 'Destination', 'Attacker', 'Attack request']}
        rows={data.outbound.map((row) => [
          <Time value={row.at} />,
          row.containerName,
          `${row.remoteAddress}:${row.remotePort}`,
          address(row.attackAddress),
          row.attackRequest ?? '-',
        ])}
      />
      <Table
        title="Decoy hits"
        description="Requests for bait pages and files that nothing links to. Off until you set decoy paths."
        columns={['When', 'Address', 'Request', 'Browser or tool']}
        rows={data.decoys.map((row) => [
          <Time value={row.at} />,
          address(row.address),
          `${row.method} ${row.path}`,
          row.userAgent,
        ])}
      />
      {note === null ? null : <p className="notice">{note}</p>}
      <Table
        title="Sign-ins per account"
        description="Failed and successful sign-ins for each account, across all addresses."
        columns={['Account', 'Failed', 'Successful', 'Addresses', 'Last failure']}
        rows={data.accounts.map((row) => [
          row.account,
          formatNumber(row.failed),
          formatNumber(row.succeeded),
          formatNumber(row.addresses),
          <Time value={row.lastFailedAt} />,
        ])}
      />
      <Table
        title="Sessions that changed"
        description="Signed-in sessions next used from another address, country or browser."
        columns={['When', 'Account', 'What changed', 'From', 'To', 'Alert raised']}
        rows={data.sessions.map((row) => [
          <Time value={row.at} />,
          row.account,
          row.changes.join(', '),
          [row.fromAddress, row.fromCountry, row.fromProgram].filter(Boolean).join(' '),
          [row.toAddress, row.toCountry, row.toProgram].filter(Boolean).join(' '),
          row.alerted ? 'Yes' : 'No',
        ])}
      />
      <Table
        title="Rate limits by address"
        description="Who was told to slow down most often."
        columns={['Address', 'Limit', 'Times']}
        rows={data.rateLimits.addresses.map((row) => [
          address(row.address),
          row.budget,
          formatNumber(row.count),
        ])}
      />
      <Table
        title="Rate limits by budget"
        description="Which limit refused the requests."
        columns={['Limit', 'Refused by', 'Times']}
        rows={data.rateLimits.budgets.map((row) => [
          row.budget,
          labelOf(LAYERS, row.layer),
          formatNumber(row.count),
        ])}
      />
      <Table
        title="Visitors by type"
        description="Real search crawlers, pretend ones, other automation and browsers."
        columns={['Visitor type', 'Requests']}
        rows={data.bots.classes.map((row) => [
          labelOf(VISITORS, row.botClass),
          formatNumber(row.count),
        ])}
      />
      <Table
        title="Crawlers and tools"
        description="Which crawlers and tools asked the most."
        columns={['Visitor type', 'Name', 'Requests']}
        rows={data.bots.names.map((row) => [
          labelOf(VISITORS, row.botClass),
          row.name,
          formatNumber(row.count),
        ])}
      />
      <Table
        title="Busiest automated addresses"
        description="Pretend crawlers and automated tools, by address."
        columns={['Address', 'Visitor type', 'Name', 'Requests']}
        rows={data.bots.addresses.map((row) => [
          address(row.address),
          labelOf(VISITORS, row.botClass),
          row.name,
          formatNumber(row.count),
        ])}
      />
    </>
  );
}

export function SignalsPage() {
  const { params } = useLocation();
  const requested = params.get('window') ?? '';
  const window = ['24h', '7d', '30d'].includes(requested) ? requested : '24h';
  const query = useQuery(`signals:${window}`, () => getSignals(window), { pollMs: 30_000 });
  return (
    <div className="main-stack">
      <Section title="Security signals" description="Early signs that someone is trying to get in.">
        <WindowSwitch
          value={window}
          onChange={(value) => updateParams((next) => next.set('window', value))}
        />
      </Section>
      <QueryView
        query={query}
        loading="Loading signals..."
        failed="The signals could not be loaded."
      >
        {(data) => <Content data={data} />}
      </QueryView>
    </div>
  );
}
