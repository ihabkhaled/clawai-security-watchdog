import type { Insights as InsightsData } from '../api/types';
import { getInsights } from '../api/watchdog';
import {
  Badge,
  CountList,
  QueryView,
  Section,
  SeverityBadge,
  WindowSwitch,
} from '../components/ui';
import { formatDateTime, formatNumber, labelOf } from '../lib/format';
import { DOMAIN_LABELS, SEVERITY_LABELS } from '../lib/labels';
import { Link, updateParams, useLocation } from '../lib/router';
import { eventsLink, parseWindow, sourceEventsLink, windowStart } from '../lib/table-state';
import { useQuery } from '../lib/use-query';

function Content({ data, windowMs }: { data: InsightsData; windowMs: number }) {
  const max = Math.max(1, ...data.timeline.map((bucket) => bucket.count));
  const since = windowStart(windowMs);
  return (
    <div className="stack">
      <ul className="row plain">
        <li className="strong">{formatNumber(data.totals.events)} events</li>
        {Object.keys(SEVERITY_LABELS).map((severity) => (
          <li key={severity} className="inline">
            <SeverityBadge severity={severity} />
            <span className="num">{formatNumber(data.totals.bySeverity[severity] ?? 0)}</span>
          </li>
        ))}
      </ul>
      <h3>Events over time</h3>
      {data.timeline.length === 0 ? (
        <p className="muted">No data in this window</p>
      ) : (
        <div
          className="chart chart-tall"
          role="img"
          aria-label={`Bar chart: ${data.totals.events} events in ${data.timeline.length} periods`}
        >
          {data.timeline.map((bucket) => (
            <div
              key={bucket.bucketStart}
              style={{ height: `${(bucket.count / max) * 100}%` }}
              title={`${formatDateTime(bucket.bucketStart)}: ${bucket.count} events`}
            />
          ))}
        </div>
      )}
      <h3>Unusual activity</h3>
      {data.anomalies.length === 0 ? (
        <p className="muted">No unusual spikes in this window.</p>
      ) : (
        <ul className="plain stack">
          {data.anomalies.map((anomaly) => (
            <li key={anomaly.bucketStart}>
              <Badge tone="warn">
                Spike at {formatDateTime(anomaly.bucketStart)}: {anomaly.count} events (about{' '}
                {Math.round(anomaly.expected)} expected)
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <div className="grid3">
        <CountList
          title="Top sources"
          items={data.topSources}
          render={(value) => <Link to={sourceEventsLink(value)}>{value}</Link>}
        />
        <CountList
          title="Top kinds"
          items={data.topKinds}
          render={(value) => <Link to={eventsLink('kind', [value], since)}>{value}</Link>}
        />
        <CountList
          title="Top domains"
          items={data.topDomains}
          render={(value) => (
            <Link to={eventsLink('domain', [value], since)}>{labelOf(DOMAIN_LABELS, value)}</Link>
          )}
        />
      </div>
    </div>
  );
}

export function Insights() {
  const { params } = useLocation();
  const window = parseWindow(params.get('window'));
  const query = useQuery(`insights:${window.value}`, () => getInsights(window.value), {
    pollMs: 60_000,
  });
  return (
    <Section
      title="Insights"
      description="What the watchdog saw in the chosen window. Pick a source, kind or domain to filter the events."
      actions={
        <WindowSwitch
          value={window.value}
          onChange={(value) => updateParams((next) => next.set('window', value))}
        />
      }
    >
      <QueryView
        query={query}
        loading="Loading insights..."
        failed="The insights could not be loaded."
      >
        {(data) => <Content data={data} windowMs={window.ms} />}
      </QueryView>
    </Section>
  );
}
