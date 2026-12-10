import type { Dashboard, FacetCount, Heartbeat, NewSuppression, Suppression } from '../api/types';
import { DOMAIN_LABELS } from './labels';

/**
 * Every known domain gets a row. A domain the service never mentions is "unknown", never healthy:
 * that silence is the failure this view exists to show.
 */
export function watcherRows(heartbeats: readonly Heartbeat[]): Heartbeat[] {
  const byDomain = new Map(heartbeats.map((row) => [row.domain, row]));
  const known = Object.keys(DOMAIN_LABELS);
  const domains = [...known, ...[...byDomain.keys()].filter((name) => !known.includes(name))];
  return domains.map(
    (domain) =>
      byDomain.get(domain) ?? {
        domain,
        state: 'unknown',
        reason: null,
        message: '',
        lastHeartbeatAt: null,
        lastEventAt: null,
        severity: null,
        intervalSeconds: null,
      },
  );
}

/** Refused and served are never added together. "Needs review" shows only when it counts something. */
export function outcomeTiles(facet: readonly FacetCount[]) {
  const groups = [
    {
      key: 'refused',
      label: 'Attacks refused',
      outcomes: ['refused-at-edge', 'rate-limited', 'refused', 'not-found', 'redirected'],
    },
    { key: 'served', label: 'Attacks served', outcomes: ['served'] },
    { key: 'review', label: 'Needs review', outcomes: ['server-error', 'unknown'] },
  ];
  return groups
    .map((group) => ({
      ...group,
      count: facet
        .filter((entry) => group.outcomes.includes(entry.value))
        .reduce((sum, entry) => sum + entry.count, 0),
    }))
    .filter((tile) => tile.key !== 'review' || tile.count > 0);
}

export function funnelSteps(funnel: Dashboard['funnel']) {
  const steps = [
    ['attackRequests', 'Attack requests'],
    ['refusedAtEdge', 'Refused at the edge'],
    ['reachedApp', 'Reached the application'],
    ['served', 'Served'],
  ] as const;
  return steps.map(([key, label]) => ({
    key,
    label,
    count: funnel[key],
    percent:
      funnel.attackRequests > 0
        ? Math.min(100, Math.round((funnel[key] / funnel.attackRequests) * 100))
        : 0,
  }));
}

/** One row per attack family, all on the same scale, busiest first. */
export function familyRows({ names, timeline }: Dashboard['families']) {
  const max = Math.max(1, ...timeline.flatMap((bucket) => Object.values(bucket.counts)));
  return names
    .map((name) => {
      const points = timeline.map((bucket) => {
        const count = bucket.counts[name] ?? 0;
        return { at: bucket.bucketStart, count, percent: (count / max) * 100 };
      });
      return { name, points, total: points.reduce((sum, point) => sum + point.count, 0) };
    })
    .sort((a, b) => b.total - a.total);
}

/** Level 0 is an empty hour; any request at all is at least level 1. */
export function hourCells(hours: readonly number[]) {
  const max = Math.max(1, ...hours);
  return Array.from({ length: 24 }, (_, hour) => {
    const count = hours[hour] ?? 0;
    return {
      hour: String(hour).padStart(2, '0'),
      count,
      level: count > 0 ? Math.ceil((count / max) * 4) : 0,
    };
  });
}

/** A failure stands unless a later pass replaced it. */
export function selfTestStatus({
  lastOkAt,
  lastFailedAt,
}: Dashboard['selfTest']): 'passed' | 'failed' | 'never' {
  if (lastFailedAt !== null) {
    return lastOkAt !== null && Date.parse(lastOkAt) > Date.parse(lastFailedAt)
      ? 'passed'
      : 'failed';
  }
  return lastOkAt === null ? 'never' : 'passed';
}

/** Revoked wins over expired; a date that cannot be read counts as still active, never as gone. */
export function suppressionStatus(
  rule: Suppression,
  now: number = Date.now(),
): 'active' | 'expired' | 'revoked' {
  if (rule.revokedAt !== null) return 'revoked';
  return Date.parse(rule.expiresAt) <= now ? 'expired' : 'active';
}

export interface SuppressionDraft {
  kind: string;
  source: string;
  pathPrefix: string;
  reason: string;
  days: string;
}

/** The request body for a draft, or null while it is not complete. */
export function toNewSuppression(draft: SuppressionDraft): NewSuppression | null {
  const kind = draft.kind.trim();
  const reason = draft.reason.trim();
  const source = draft.source.trim();
  const pathPrefix = draft.pathPrefix.trim();
  const days = Number(draft.days);
  if (kind === '' || reason === '' || !Number.isInteger(days) || days < 1 || days > 90) return null;
  return {
    kind,
    reason,
    days,
    ...(source === '' ? {} : { source }),
    ...(pathPrefix === '' ? {} : { pathPrefix }),
  };
}
