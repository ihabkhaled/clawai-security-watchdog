import { useState } from 'react';
import {
  getBlockOverview,
  getBlocks,
  setAutoBlock,
  unblock,
  type Block,
  type BlockOverview,
} from '../api/features';
import { useAction } from '../components/toast';
import { AddressLink, Badge, QueryView, Section, Time } from '../components/ui';
import { labelOf } from '../lib/format';
import { useQuery } from '../lib/use-query';

const STATUS: Record<string, string> = {
  active: 'Blocked',
  lifted: 'Unblocked',
  expired: 'Ended',
  skipped: 'Not blocked',
};

const SKIPPED_BECAUSE: Record<string, string> = {
  'protected-network': 'Private or internal network address.',
  'own-address': "This server's own address.",
  'search-crawler': 'Verified search-engine crawler.',
  'crawler-ranges-unavailable':
    'The search-engine crawler list could not be read, so nothing was blocked.',
  'recent-admin': 'An administrator used the site from this address recently.',
  'admin-check-unavailable': 'Recent admin requests could not be checked, so nothing was blocked.',
  'unblocked-by-admin': 'An administrator unblocked this address recently.',
  'active-cap': 'Too many addresses are already blocked.',
  'hourly-cap': 'The hourly block limit was reached.',
};

const ENFORCEMENT: Record<string, string> = {
  applied: 'Applied on the server',
  waiting: 'Waiting for the server',
  refused: 'Refused by the server',
};

const HELPER: Record<string, string> = {
  ok: 'The server is applying blocks.',
  missing: 'The blocking helper is not installed on the server, so nothing is really blocked.',
  stale: 'The blocking helper has stopped reporting, so new blocks may not be applied.',
  'jail-missing': 'The fail2ban jail is missing on the server, so nothing is really blocked.',
  failing: 'The blocking helper reports errors, so some blocks may not be applied.',
};

function Switch({ data, onChanged }: { data: BlockOverview; onChanged: () => void }) {
  const action = useAction();
  const toggle = async (): Promise<void> => {
    const ok = await action.run(
      () => setAutoBlock(!data.enabled),
      'Setting saved.',
      'Could not save the setting.',
    );
    if (ok) onChanged();
  };
  const { limits } = data;
  return (
    <div className="card">
      <div className="row">
        <span className="strong">Automatic blocking is {data.enabled ? 'on' : 'off'}</span>
        <span className="grow" />
        <button type="button" disabled={action.isPending} onClick={() => void toggle()}>
          {data.enabled ? 'Turn off' : 'Turn on'}
        </button>
      </div>
      <p className="muted">
        A block lasts {limits.blockHours} hours. An address an administrator used in the last{' '}
        {limits.adminProtectionDays} days is never blocked. At most {limits.maxPerHour} new blocks
        an hour and {limits.maxActive} at once.
      </p>
      <p>
        {data.activeCount} blocked now, {data.blockedLastHour} in the last hour.
      </p>
      <p className={data.blocker.state === 'ok' ? 'muted' : 'notice notice-warn'}>
        {labelOf(HELPER, data.blocker.state)}
      </p>
      {data.listWriteFailing ? (
        <p className="notice notice-danger">
          The block list cannot be written, so new blocks are not applied.
        </p>
      ) : null}
      {data.adminAddressesKnown ? null : (
        <p className="notice notice-warn">
          Recent admin requests have not been read yet, so nothing is blocked until they are.
        </p>
      )}
    </div>
  );
}

function BlockCard({ block, onUnblock }: { block: Block; onUnblock?: () => void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li className="card">
      <div className="row">
        <span className="strong">
          <AddressLink source={block.address} />
        </span>
        <Badge tone={block.status === 'active' ? 'danger' : 'muted'}>
          {labelOf(STATUS, block.status)}
        </Badge>
        {block.enforcement === null ? null : (
          <Badge tone={block.enforcement === 'applied' ? 'ok' : 'warn'}>
            {labelOf(ENFORCEMENT, block.enforcement)}
          </Badge>
        )}
        <span className="grow" />
        {onUnblock === undefined ? null : confirming ? (
          <>
            <button type="button" className="primary" onClick={onUnblock}>
              Confirm unblock
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setConfirming(true)}>
            Unblock
          </button>
        )}
      </div>
      <p className="break" dir="auto">
        {block.reason}
      </p>
      {block.skipReason === null ? null : (
        <p className="muted">{labelOf(SKIPPED_BECAUSE, block.skipReason)}</p>
      )}
      <p className="muted small">
        Decided <Time value={block.createdAt} />
        {block.expiresAt === null ? null : (
          <>
            , ends <Time value={block.expiresAt} />
          </>
        )}
      </p>
    </li>
  );
}

export function Blocks() {
  const overview = useQuery('block-overview', getBlockOverview, {
    pollMs: 10_000,
    keepPrevious: true,
  });
  const blocks = useQuery('blocks', getBlocks, { pollMs: 10_000, keepPrevious: true });
  const action = useAction();
  const reload = (): void => {
    overview.reload();
    blocks.reload();
  };
  const lift = async (block: Block): Promise<void> => {
    const ok = await action.run(
      () => unblock(block.id),
      'Address unblocked.',
      'Could not unblock the address.',
    );
    if (ok) reload();
  };
  return (
    <>
      <Section
        title="Blocked addresses"
        description="Addresses blocked after a confirmed attack. You can undo any block. Nobody is ever signed out."
      >
        <QueryView query={overview} loading="Loading..." failed="The settings could not be loaded.">
          {(data) => <Switch data={data} onChanged={reload} />}
        </QueryView>
      </Section>
      <QueryView
        query={blocks}
        loading="Loading blocks..."
        failed="The blocks could not be loaded."
      >
        {(data) => (
          <>
            <Section title="Blocked now">
              {data.active.length === 0 ? <p className="muted">No address is blocked.</p> : null}
              <ul className="plain stack">
                {data.active.map((block) => (
                  <BlockCard key={block.id} block={block} onUnblock={() => void lift(block)} />
                ))}
              </ul>
            </Section>
            <Section
              title="Block history"
              description="Blocks that ended, and confirmed attacks that were not blocked."
            >
              {data.history.length === 0 ? <p className="muted">Nothing yet.</p> : null}
              <ul className="plain stack">
                {data.history.map((block) => (
                  <BlockCard key={block.id} block={block} />
                ))}
              </ul>
            </Section>
          </>
        )}
      </QueryView>
    </>
  );
}
