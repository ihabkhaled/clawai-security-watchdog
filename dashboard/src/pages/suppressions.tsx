import { useState, type FormEvent } from 'react';
import type { Suppression } from '../api/types';
import {
  createSuppression,
  listFalsePositives,
  listSuppressions,
  revokeSuppression,
} from '../api/watchdog';
import { useAction } from '../components/toast';
import { Badge, Fields, QueryView, Section, Time } from '../components/ui';
import { suppressionStatus, toNewSuppression, type SuppressionDraft } from '../lib/domain';
import { formatDateTime } from '../lib/format';
import { useQuery } from '../lib/use-query';

const STATUS_LABELS = { active: 'Active', expired: 'Expired', revoked: 'Revoked' };
const EMPTY_DRAFT: SuppressionDraft = {
  kind: '',
  source: '',
  pathPrefix: '',
  reason: '',
  days: '30',
};

function RuleForm({
  busy,
  onCreate,
}: {
  busy: boolean;
  onCreate: (draft: SuppressionDraft) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const set = (field: keyof SuppressionDraft, value: string): void => {
    setDraft((current) => ({ ...current, [field]: value }));
  };
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (await onCreate(draft)) setDraft(EMPTY_DRAFT);
  };
  return (
    <form className="card form" aria-label="New rule" onSubmit={(event) => void submit(event)}>
      <h3 className="full">New rule</h3>
      <label>
        Alert kind
        <input
          required
          maxLength={100}
          value={draft.kind}
          onChange={(event) => set('kind', event.target.value)}
        />
      </label>
      <label>
        Days until it expires (1 to 90)
        <input
          type="number"
          required
          min={1}
          max={90}
          value={draft.days}
          onChange={(event) => set('days', event.target.value)}
        />
      </label>
      <label>
        Source (optional)
        <input
          maxLength={200}
          value={draft.source}
          onChange={(event) => set('source', event.target.value)}
        />
      </label>
      <label>
        Path prefix (optional)
        <input
          maxLength={200}
          value={draft.pathPrefix}
          onChange={(event) => set('pathPrefix', event.target.value)}
        />
      </label>
      <label className="full">
        Reason
        <textarea
          required
          rows={2}
          maxLength={500}
          value={draft.reason}
          onChange={(event) => set('reason', event.target.value)}
        />
      </label>
      <div className="full">
        <button type="submit" className="primary" disabled={busy || toNewSuppression(draft) === null}>
          Create rule
        </button>
      </div>
    </form>
  );
}

function Rule({
  rule,
  busy,
  onRevoke,
}: {
  rule: Suppression;
  busy: boolean;
  onRevoke: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const status = suppressionStatus(rule);
  const active = status === 'active';
  return (
    <li className="card">
      <div className="row">
        <span className="strong break">{rule.kind}</span>
        <Badge tone={active ? 'info' : 'muted'}>{STATUS_LABELS[status]}</Badge>
        <span className="grow" />
        {active && !confirming ? (
          <button type="button" aria-label={`Revoke: ${rule.kind}`} onClick={() => setConfirming(true)}>
            Revoke
          </button>
        ) : null}
      </div>
      {active && confirming ? (
        <div className="notice notice-warn" role="alertdialog" aria-label="Revoke this rule?">
          <p className="strong">Revoke this rule?</p>
          <p className="break">
            Alerts of kind "{rule.kind}" that this rule quieted will show again.
          </p>
          <div className="row">
            <button type="button" className="primary" disabled={busy} onClick={onRevoke}>
              Yes, revoke
            </button>
            <button type="button" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      <Fields
        fields={[
          { label: 'Source', value: rule.source ?? 'Any source' },
          { label: 'Path prefix', value: rule.pathPrefix ?? 'Any path' },
          { label: 'Reason', value: rule.reason },
          { label: 'Created by', value: rule.authorId },
          { label: 'Expires', value: formatDateTime(rule.expiresAt) },
          { label: 'Matches', value: String(rule.hits) },
        ]}
      />
    </li>
  );
}

export function Suppressions() {
  const rules = useQuery('suppressions', listSuppressions, { keepPrevious: true });
  const report = useQuery('false-positives', listFalsePositives);
  const action = useAction();

  const create = async (draft: SuppressionDraft): Promise<boolean> => {
    const rule = toNewSuppression(draft);
    if (rule === null) return false;
    const ok = await action.run(
      () => createSuppression(rule),
      'Rule created.',
      'The rule could not be created.',
    );
    if (ok) rules.reload();
    return ok;
  };
  const revoke = async (rule: Suppression): Promise<void> => {
    const ok = await action.run(
      () => revokeSuppression(rule.id),
      'Rule revoked.',
      'The rule could not be revoked.',
    );
    if (ok) rules.reload();
  };

  return (
    <>
      <Section
        title="Suppression rules"
        description="Rules that quiet alerts you already know about. Every rule expires."
      >
        <p className="notice strong">
          A rule never hides an attack that was served, ended in a server error, or has an unknown
          outcome.
        </p>
        <RuleForm busy={action.isPending} onCreate={create} />
        <QueryView query={rules} loading="Loading rules..." failed="The rules could not be loaded.">
          {(items) =>
            items.length === 0 ? (
              <p className="muted">No suppression rules.</p>
            ) : (
              <ul className="plain stack">
                {items.map((rule) => (
                  <Rule
                    key={rule.id}
                    rule={rule}
                    busy={action.isPending}
                    onRevoke={() => void revoke(rule)}
                  />
                ))}
              </ul>
            )
          }
        </QueryView>
      </Section>
      <Section
        title="False positives"
        description="Which detector and pattern are marked as wrong, and how often."
      >
        <QueryView
          query={report}
          loading="Loading the report..."
          failed="The report could not be loaded."
        >
          {(items) =>
            items.length === 0 ? (
              <p className="muted">Nothing has been marked as a false positive.</p>
            ) : (
              <ul className="plain stack">
                {items.map((item) => (
                  <li key={`${item.kind}|${item.pattern ?? ''}`} className="card">
                    <span className="strong break">{item.kind}</span>
                    <p className="break">{item.pattern ?? 'No pattern recorded'}</p>
                    <p className="muted">
                      Times marked: {item.count}. Last: <Time value={item.lastAt} />
                    </p>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryView>
      </Section>
    </>
  );
}
