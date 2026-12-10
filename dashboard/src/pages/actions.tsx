import type { Action } from '../api/types';
import { searchActions } from '../api/watchdog';
import { ExportButtons } from '../components/export-buttons';
import { TableBody, Toolbar, useTable } from '../components/table';
import { Badge, Section, Time } from '../components/ui';
import { labelOf } from '../lib/format';
import {
  ACTION_OUTCOME_LABELS,
  ACTION_SOURCE_LABELS,
  DOMAIN_LABELS,
  type Tone,
} from '../lib/labels';
import { toExportQuery } from '../lib/table-state';

const TONES: Record<string, Tone> = { SUCCEEDED: 'ok', FAILED: 'danger' };

export function Actions() {
  const table = useTable<Action>('actions', searchActions, 10_000);
  return (
    <Section
      title="Actions"
      description="What the automatic actions did, or would have done in a dry run."
    >
      <Toolbar table={table} />
      <ExportButtons
        dataset="actions"
        formats={['csv', 'json']}
        filters={() => toExportQuery(table.apiQuery)}
      />
      <TableBody
        table={table}
        empty="No actions recorded yet. Automatic actions are off unless you switch them on."
      >
        {(rows) => (
          <ul className="plain stack">
            {rows.map((action) => (
              <li key={action.id} className="card">
                <div className="row">
                  <Badge>{labelOf(DOMAIN_LABELS, action.domain)}</Badge>
                  <span className="strong break">{action.actionType}</span>
                  {action.dryRun ? <Badge>Dry run</Badge> : null}
                  <Badge tone={TONES[action.outcome] ?? 'muted'}>
                    {labelOf(ACTION_OUTCOME_LABELS, action.outcome)}
                  </Badge>
                  <span className="grow" />
                  <span className="muted small">
                    <Time value={action.createdAt} />
                  </span>
                </div>
                <p className="break" dir="auto">
                  {action.description}
                </p>
                <div className="row small muted">
                  {action.source ? (
                    <span>Source: {labelOf(ACTION_SOURCE_LABELS, action.source)}</span>
                  ) : null}
                  {action.target ? <span className="break">Target: {action.target}</span> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </TableBody>
    </Section>
  );
}
