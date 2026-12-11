import { analyseAlert, getAlertAi, type AiAnalysis } from '../api/features';
import { labelOf } from '../lib/format';
import { Link } from '../lib/router';
import { useQuery } from '../lib/use-query';
import { useAction } from './toast';
import { Badge, QueryView, Time } from './ui';

const ASSESSMENT: Record<string, string> = {
  'likely-real': 'Likely a real attack',
  'likely-false-positive': 'Likely a false alarm',
  unclear: 'Unclear',
};

const FAILURE: Record<string, string> = {
  'not-configured': 'No API key is set for this provider on the server.',
  'model-unreachable': 'The model could not be reached.',
  'model-refused': 'The provider refused the request.',
  'unreadable-reply': 'The model answered in an unreadable form.',
};

/** The model's words are untrusted: React text nodes only. */
export function Analysis({ analysis }: { analysis: AiAnalysis }) {
  const { verdict } = analysis;
  return (
    <>
      {verdict === null ? (
        <p className="danger-text">{labelOf(FAILURE, analysis.failure ?? '')}</p>
      ) : (
        <>
          <div className="row">
            <Badge tone={verdict.assessment === 'likely-real' ? 'danger' : 'info'}>
              {labelOf(ASSESSMENT, verdict.assessment)}
            </Badge>
            <span className="muted small">Confidence {Math.round(verdict.confidence * 100)}%</span>
          </div>
          <p className="break" dir="auto">
            {verdict.explanation}
          </p>
          {verdict.suggestedSteps.length === 0 ? null : (
            <ul>
              {verdict.suggestedSteps.map((step, index) => (
                <li key={index} className="break">
                  {step}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="muted small">
        {analysis.model}, <Time value={analysis.createdAt} />, ${analysis.costUsd.toFixed(4)}
      </p>
    </>
  );
}

export function AlertAiCard({ alertId }: { alertId: string }) {
  const query = useQuery(`alert-ai:${alertId}`, () => getAlertAi(alertId), { keepPrevious: true });
  const action = useAction();
  const analyse = async (): Promise<void> => {
    const ok = await action.run(
      () => analyseAlert(alertId),
      'Analysis finished.',
      'Could not analyse this alert.',
    );
    if (ok) query.reload();
  };
  return (
    <section className="card">
      <h3>AI analysis</h3>
      <QueryView query={query} loading="Loading..." failed="The analysis could not be loaded.">
        {(data) => (
          <>
            {data.analysis === null ? null : <Analysis analysis={data.analysis} />}
            {data.enabled ? (
              <button type="button" disabled={action.isPending} onClick={() => void analyse()}>
                {action.isPending ? 'Analysing...' : 'Analyse this alert'}
              </button>
            ) : (
              <p className="muted">
                AI analysis is switched off. <Link to="/ai">AI settings</Link>
              </p>
            )}
          </>
        )}
      </QueryView>
    </section>
  );
}
