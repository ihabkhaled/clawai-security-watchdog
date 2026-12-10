import { getDetectorGuidance } from '../../catalog/detector-catalog';
import { classifyVerdict } from '../../explorer/classify-verdict';
import { isNoise, noiseLine } from '../../notify/report-text';
import { OUTCOME_LABELS, OUTCOME_MEANINGS } from '../../outcome/attack-outcome.constants';
import type { NotifyReport } from '../../notify/notify.types';
import type { WatchdogAlertSummary } from '../types/alerting.types';

export interface RenderedWatchdogEmail {
  subject: string;
  text: string;
  html: string;
}

/**
 * Escapes the five HTML-significant characters. `explanation`, `domain` and `source` ultimately
 * come from the AI analysis module reading untrusted log/network evidence, so none of it is
 * trusted to be safe markup.
 */
function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatConfidence(confidence: number): string {
  return `${Math.round(confidence * 100)}%`;
}

function formatDetectedAt(detectedAt: Date | null): string | null {
  return detectedAt ? detectedAt.toISOString() : null;
}

function actionLabel(recommendedAction: WatchdogAlertSummary['recommendedAction']): string {
  return recommendedAction === 'auto-act' ? 'Action recommended' : 'Possible threat';
}

type OutcomeFacts = Pick<
  WatchdogAlertSummary,
  'kind' | 'outcome' | 'occurrenceCount' | 'severity' | 'explanation' | 'domain' | 'source'
>;

/** Label/value rows that answer "did it work, and what now". Empty parts are left out. */
function explainingRows(alert: OutcomeFacts): [string, string][] {
  const guidance = getDetectorGuidance(alert.kind);
  const verdict = classifyVerdict({
    domain: alert.domain,
    source: alert.source,
    severity: alert.severity === 'high' ? 'confirmed-threat' : 'suspicious',
    summary: alert.explanation,
    rawEvidence: alert.kind === undefined ? {} : { kind: alert.kind },
  });
  const rows: [string, string | undefined][] = [
    [
      'Outcome',
      alert.outcome === undefined
        ? undefined
        : `${OUTCOME_LABELS[alert.outcome]}. ${OUTCOME_MEANINGS[alert.outcome]}`,
    ],
    ['Kind', alert.kind],
    ['Verdict', verdict],
    [
      'Occurrences',
      alert.occurrenceCount === undefined ? undefined : String(alert.occurrenceCount),
    ],
    ['What to check', guidance?.check],
    ['Act when', guidance?.escalate],
  ];
  return rows.filter((row): row is [string, string] => row[1] !== undefined);
}

function immediateSubject(
  alert: Pick<WatchdogAlertSummary, 'recommendedAction' | 'outcome'>,
  severityLabel: string,
): string {
  if (alert.outcome === 'served') {
    return `[Security Watchdog] ATTACK SERVED — ${severityLabel} severity`;
  }
  const answer =
    alert.outcome === undefined ? '' : ` (${OUTCOME_LABELS[alert.outcome].toLowerCase()})`;
  return `[Security Watchdog] ${actionLabel(alert.recommendedAction)} — ${severityLabel} severity${answer}`;
}

/** An operator-mailbox notification, deliberately in plain English. */
export function renderImmediateAlertEmail(
  alert: Pick<
    WatchdogAlertSummary,
    | 'recommendedAction'
    | 'severity'
    | 'confidence'
    | 'explanation'
    | 'domain'
    | 'source'
    | 'detectedAt'
    | 'kind'
    | 'outcome'
    | 'occurrenceCount'
  >,
  dashboardUrl: string,
): RenderedWatchdogEmail {
  const severityLabel = alert.severity === 'high' ? 'High' : 'Low';
  const subject = immediateSubject(alert, severityLabel);
  const detectedAt = formatDetectedAt(alert.detectedAt);
  const explaining = explainingRows(alert);

  const textLines = [
    `Severity: ${severityLabel}`,
    `Recommended action: ${alert.recommendedAction}`,
    `Confidence: ${formatConfidence(alert.confidence)}`,
    alert.domain ? `Domain: ${alert.domain}` : null,
    alert.source ? `Source: ${alert.source}` : null,
    detectedAt ? `Detected at: ${detectedAt}` : null,
    ...explaining.map(([label, value]) => `${label}: ${value}`),
    '',
    'What the watchdog found:',
    alert.explanation,
    '',
    `Dashboard: ${dashboardUrl}`,
  ].filter((line): line is string => line !== null);

  const metaRows = [
    `<tr><td><strong>Severity</strong></td><td>${escapeHtml(severityLabel)}</td></tr>`,
    `<tr><td><strong>Recommended action</strong></td><td>${escapeHtml(alert.recommendedAction)}</td></tr>`,
    `<tr><td><strong>Confidence</strong></td><td>${escapeHtml(formatConfidence(alert.confidence))}</td></tr>`,
    alert.domain
      ? `<tr><td><strong>Domain</strong></td><td>${escapeHtml(alert.domain)}</td></tr>`
      : '',
    alert.source
      ? `<tr><td><strong>Source</strong></td><td>${escapeHtml(alert.source)}</td></tr>`
      : '',
    detectedAt
      ? `<tr><td><strong>Detected at</strong></td><td>${escapeHtml(detectedAt)}</td></tr>`
      : '',
    ...explaining.map(
      ([label, value]) =>
        `<tr><td><strong>${escapeHtml(label)}</strong></td><td>${escapeHtml(value)}</td></tr>`,
    ),
  ].join('');

  const html = [
    `<p>Security Watchdog — <strong>${escapeHtml(actionLabel(alert.recommendedAction))}</strong>.</p>`,
    `<table>${metaRows}</table>`,
    '<p><strong>What the watchdog found:</strong></p>',
    `<p>${escapeHtml(alert.explanation)}</p>`,
    `<p><a href="${escapeHtml(dashboardUrl)}">Open the watchdog dashboard</a></p>`,
  ].join('\n');

  return { subject, text: textLines.join('\n'), html };
}

/** "12 got nothing back, 0 served, 1 needs review." Empty when no alert is about a request. */
function digestOutcomeLine(alerts: readonly Pick<WatchdogAlertSummary, 'outcome'>[]): string {
  const outcomes = alerts.flatMap((alert) => (alert.outcome === undefined ? [] : [alert.outcome]));
  if (outcomes.length === 0) return '';
  const served = outcomes.filter((outcome) => outcome === 'served').length;
  const review = outcomes.filter(
    (outcome) => outcome === 'server-error' || outcome === 'unknown',
  ).length;
  const nothing = outcomes.length - served - review;
  return `Attack requests: ${nothing} got nothing back, ${served} served, ${review} need review.`;
}

/** Alerts written out in one digest; the rest are counted and left to the dashboard. */
const DIGEST_LISTED_MAX = 100;

type DigestAlert = Pick<
  WatchdogAlertSummary,
  'findingId' | 'confidence' | 'explanation' | 'domain' | 'source' | 'detectedAt' | 'outcome'
> &
  Partial<Pick<WatchdogAlertSummary, 'campaign' | 'outcomeCounts'>>;

/**
 * One email for every low-severity alert claimed into a digest batch. `lead` is the one-sentence
 * summary it opens with. Noise campaigns take one line between them.
 */
export function renderDigestEmail(
  alerts: readonly DigestAlert[],
  dashboardUrl: string,
  lead?: string,
): RenderedWatchdogEmail {
  const subject = `[Security Watchdog] Low-severity digest — ${alerts.length} finding${alerts.length === 1 ? '' : 's'}`;

  const notable = alerts.filter((alert) => !isNoise(alert));
  const listed = notable.slice(0, DIGEST_LISTED_MAX);
  const summaryLines = [
    lead ?? digestOutcomeLine(alerts),
    noiseLine(alerts) ?? '',
    notable.length > listed.length
      ? `${notable.length - listed.length} more are on the dashboard.`
      : '',
  ].filter((line) => line !== '');

  const textItems = listed.map((alert, index) => {
    const detectedAt = formatDetectedAt(alert.detectedAt);
    return [
      `${index + 1}. ${alert.domain ?? alert.source ?? alert.findingId} (confidence ${formatConfidence(alert.confidence)})`,
      detectedAt ? `   Detected at: ${detectedAt}` : null,
      alert.outcome === undefined ? null : `   Outcome: ${OUTCOME_LABELS[alert.outcome]}`,
      `   ${alert.explanation}`,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');
  });

  const text = [
    ...summaryLines,
    '',
    `${alerts.length} low-severity watchdog finding${alerts.length === 1 ? '' : 's'} since the last digest:`,
    '',
    ...textItems,
    '',
    `Dashboard: ${dashboardUrl}`,
  ].join('\n');

  const htmlItems = listed
    .map((alert) => {
      const detectedAt = formatDetectedAt(alert.detectedAt);
      return [
        '<li>',
        `<strong>${escapeHtml(alert.domain ?? alert.source ?? alert.findingId)}</strong> `,
        `(confidence ${escapeHtml(formatConfidence(alert.confidence))})`,
        detectedAt ? `<br/><em>${escapeHtml(detectedAt)}</em>` : '',
        alert.outcome === undefined ? '' : `<br/>${escapeHtml(OUTCOME_LABELS[alert.outcome])}`,
        `<br/>${escapeHtml(alert.explanation)}`,
        '</li>',
      ].join('');
    })
    .join('\n');

  const html = [
    ...summaryLines.map((line) => `<p>${escapeHtml(line)}</p>`),
    `<p>${alerts.length} low-severity watchdog finding${alerts.length === 1 ? '' : 's'} since the last digest.</p>`,
    `<ul>${htmlItems}</ul>`,
    `<p><a href="${escapeHtml(dashboardUrl)}">Open the watchdog dashboard</a></p>`,
  ].join('\n');

  return { subject, text, html };
}

/** A plain-text report (the weekly one). Every line is escaped for the HTML part. */
export function renderReportEmail(
  report: NotifyReport,
  dashboardUrl: string,
): RenderedWatchdogEmail {
  return {
    subject: report.subject,
    text: [...report.lines, '', `Dashboard: ${dashboardUrl}`].join('\n'),
    html: [
      ...report.lines.map((line) => (line === '' ? '<br/>' : `<div>${escapeHtml(line)}</div>`)),
      `<p><a href="${escapeHtml(dashboardUrl)}">Open the watchdog dashboard</a></p>`,
    ].join('\n'),
  };
}
