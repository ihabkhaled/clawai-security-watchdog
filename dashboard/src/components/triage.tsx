import { useState } from 'react';
import type { Resolution } from '../api/types';
import { addNote, getTriage, resolveAlert, snoozeAlert } from '../api/watchdog';
import { useQuery } from '../lib/use-query';
import { useAction } from './toast';
import { QueryView, Time } from './ui';

const NOTE_MAX = 1000;
const REASON_MAX = 500;
const SNOOZE_PRESETS = [
  [60, '1 hour'],
  [240, '4 hours'],
  [1440, '24 hours'],
  [4320, '3 days'],
  [10_080, '7 days'],
] as const;

/** Notes, snooze and resolution of one alert. Every stored value is shown as plain text. */
export function AlertTriage({ alertId }: { alertId: string }) {
  const triage = useQuery(`triage:${alertId}`, () => getTriage(alertId), { keepPrevious: true });
  const action = useAction();
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');

  const change = async (run: () => Promise<unknown>, done: string, failed: string) => {
    const ok = await action.run(run, done, failed);
    if (ok) triage.reload();
    return ok;
  };
  const saveNote = async (): Promise<void> => {
    const ok = await change(
      () => addNote(alertId, note.trim()),
      'Note added.',
      'The note could not be saved.',
    );
    if (ok) setNote('');
  };
  const resolve = async (resolution: Resolution): Promise<void> => {
    const ok = await change(
      () => resolveAlert(alertId, resolution, reason.trim()),
      'Resolution saved.',
      'The resolution could not be saved.',
    );
    if (ok) setReason('');
  };

  return (
    <section className="card" aria-label="Triage">
      <h2>Triage</h2>
      <QueryView
        query={triage}
        loading="Loading triage..."
        failed="Notes and status could not be loaded."
      >
        {(data) => (
          <div className="stack">
            <h3>Notes</h3>
            {data.notes.length === 0 ? <p className="muted">No notes yet.</p> : null}
            <ul className="plain stack">
              {data.notes.map((entry) => (
                <li key={entry.id}>
                  <p className="pre" dir="auto">
                    {entry.text}
                  </p>
                  <p className="muted small">
                    By {entry.authorId}, <Time value={entry.at} />
                  </p>
                </li>
              ))}
            </ul>
            <textarea
              aria-label="Write a note"
              placeholder="Write a note"
              rows={2}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <div>
              <button
                type="button"
                disabled={action.isPending || note.trim() === ''}
                onClick={() => void saveNote()}
              >
                Add note
              </button>
            </div>
            <h3>Snooze</h3>
            {data.snoozedUntil === null ? null : (
              <p>
                Snoozed until <Time value={data.snoozedUntil} />
              </p>
            )}
            <div className="row">
              {SNOOZE_PRESETS.map(([minutes, label]) => (
                <button
                  key={minutes}
                  type="button"
                  disabled={action.isPending}
                  onClick={() =>
                    void change(
                      () => snoozeAlert(alertId, minutes),
                      'Alert snoozed.',
                      'The alert could not be snoozed.',
                    )
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            <h3>Resolution</h3>
            {data.resolution === null ? null : (
              <div>
                <p className="strong">
                  {data.resolution.resolution === 'false-positive' ? 'False positive' : 'Handled'}
                </p>
                <p className="pre" dir="auto">
                  {data.resolution.reason}
                </p>
                <p className="muted small">
                  By {data.resolution.authorId}, <Time value={data.resolution.at} />
                </p>
              </div>
            )}
            <textarea
              aria-label="Reason (required)"
              placeholder="Reason (required)"
              rows={2}
              maxLength={REASON_MAX}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <div className="row">
              <button
                type="button"
                disabled={action.isPending || reason.trim() === ''}
                onClick={() => void resolve('false-positive')}
              >
                Mark as false positive
              </button>
              <button
                type="button"
                disabled={action.isPending || reason.trim() === ''}
                onClick={() => void resolve('handled')}
              >
                Mark as handled
              </button>
            </div>
          </div>
        )}
      </QueryView>
    </section>
  );
}
