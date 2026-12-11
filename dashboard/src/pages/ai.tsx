import { useState, type FormEvent } from 'react';
import { getAiOverview, saveAiSettings, type AiOverview, type AiSettings } from '../api/features';
import { Analysis } from '../components/ai-analysis';
import { useAction } from '../components/toast';
import { QueryView, Section } from '../components/ui';
import { Link } from '../lib/router';
import { useQuery } from '../lib/use-query';

const PROVIDERS: Record<string, string> = { GEMINI: 'Google Gemini', OPENAI: 'OpenAI' };

const NUMBERS = [
  ['dailyCapUsd', 'Daily spend limit (USD)'],
  ['inputUsdPerMillion', 'Input price (USD per million tokens)'],
  ['outputUsdPerMillion', 'Output price (USD per million tokens)'],
] as const;

function SettingsForm({ data, onSaved }: { data: AiOverview; onSaved: () => void }) {
  const [draft, setDraft] = useState<AiSettings>(data.settings);
  const action = useAction();
  const change = (patch: Partial<AiSettings>): void => setDraft({ ...draft, ...patch });
  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const ok = await action.run(
      () => saveAiSettings(draft),
      'AI settings saved.',
      'Could not save the AI settings.',
    );
    if (ok) onSaved();
  };
  return (
    <form className="card form stack" onSubmit={(event) => void save(event)}>
      <label className="inline full">
        <input
          type="checkbox"
          checked={draft.enabled}
          onChange={(event) => change({ enabled: event.target.checked })}
        />
        Analyse alerts with AI
      </label>
      <label>
        Provider
        <select
          value={draft.provider}
          onChange={(event) => change({ provider: event.target.value })}
        >
          {data.providers.map((provider) => (
            <option key={provider} value={provider}>
              {PROVIDERS[provider] ?? provider}
            </option>
          ))}
        </select>
      </label>
      <label>
        Model
        <input value={draft.model} onChange={(event) => change({ model: event.target.value })} />
      </label>
      {NUMBERS.map(([field, label]) => (
        <label key={field}>
          {label}
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={draft[field]}
            onChange={(event) => change({ [field]: Number(event.target.value) })}
          />
        </label>
      ))}
      <div className="full">
        <button type="submit" className="primary" disabled={action.isPending}>
          Save
        </button>
      </div>
    </form>
  );
}

export function Ai() {
  const query = useQuery('ai', getAiOverview, { keepPrevious: true });
  return (
    <QueryView
      query={query}
      loading="Loading AI analysis..."
      failed="The AI settings could not be loaded."
    >
      {(data) => (
        <>
          <Section
            title="AI analysis of alerts"
            description="An AI model explains new alerts and suggests what to check. Off until you turn it on."
          >
            <p className="notice">
              Needs your provider key on the server (WATCHDOG_AI_GEMINI_API_KEY or
              WATCHDOG_AI_OPENAI_API_KEY). Secrets and personal data are masked before anything is
              sent. The answer is advice only: it never blocks anyone.
            </p>
            <SettingsForm data={data} onSaved={query.reload} />
            <p>
              Used today: ${data.today.spentUsd.toFixed(4)} of $
              {data.settings.dailyCapUsd.toFixed(2)}, {data.today.calls} of {data.today.maxCalls}{' '}
              requests.
            </p>
          </Section>
          <Section title="Recent analyses">
            {data.analyses.length === 0 ? (
              <p className="muted">No alert has been analysed yet.</p>
            ) : (
              <ul className="plain stack">
                {data.analyses.map((analysis) => (
                  <li key={analysis.alertId} className="card">
                    <Link to={`/alerts/${encodeURIComponent(analysis.alertId)}`}>
                      Open the alert
                    </Link>
                    <Analysis analysis={analysis} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </>
      )}
    </QueryView>
  );
}
