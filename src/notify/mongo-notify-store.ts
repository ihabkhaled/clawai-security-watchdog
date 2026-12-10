import type { Collection, Document } from 'mongodb';

import {
  WATCHDOG_ALERT_STATUS_EMAIL_FAILED,
  WATCHDOG_ALERT_STATUS_EMAILED,
  WATCHDOG_ALERT_STATUS_PENDING,
  WATCHDOG_ALERTS_OWN_COLLECTION,
  WATCHDOG_MONITORING_GAP_KINDS,
} from '../alerting/constants/alerting.constants';
import { NO_CONTENT_OUTCOMES } from '../outcome/attack-outcome.constants';
import { getDatabase, getWatchdogEventsCollection } from '../shared/mongo-client';
import { TRIAGE_COLLECTION } from '../triage/triage.constants';
import type { WatchdogAlertRecordDocument } from '../alerting/types/alerting.types';
import type { NotifyClockKey, NotifyStorePort, OpenAlertCounts, PeriodStats } from './notify.types';

const CLOCK_COLLECTION = 'watchdog_notify_state';
const QUERY_OPTIONS = { maxTimeMS: 20_000, allowDiskUse: true };
const TOP_FAMILIES = 5;
const LISTED_ROWS = 10;
const MAX_QUIETED_ALERTS = 5_000;

interface ClockRow {
  _id: NotifyClockKey;
  at: Date;
}

interface Counted {
  _id: string | null;
  n: number;
}

interface PeriodFacets {
  outcomes: Counted[];
  addresses: { n: number }[];
  families: Counted[];
  served: { source?: string; summary?: string; detectedAt?: string }[];
}

/** Attack requests: events that carry an HTTP outcome. The watchdog's own self-probe is not one. */
export function attackPipeline(from: Date, to: Date): Document[] {
  return [
    {
      $match: {
        detectedAt: { $gte: from.toISOString(), $lt: to.toISOString() },
        'rawEvidence.outcome': { $exists: true },
        'rawEvidence.kind': { $ne: 'self-probe' },
      },
    },
    {
      $facet: {
        outcomes: [{ $group: { _id: '$rawEvidence.outcome', n: { $sum: 1 } } }],
        addresses: [{ $group: { _id: '$source' } }, { $count: 'n' }],
        families: [
          {
            $group: {
              _id: { $ifNull: ['$rawEvidence.evidence.probeFamily.name', '$rawEvidence.kind'] },
              n: { $sum: 1 },
            },
          },
          { $sort: { n: -1 } },
          { $limit: TOP_FAMILIES },
        ],
        served: [
          { $match: { 'rawEvidence.outcome': 'served' } },
          { $sort: { detectedAt: -1 } },
          { $limit: LISTED_ROWS },
          { $project: { _id: 0, source: 1, summary: 1, detectedAt: 1 } },
        ],
      },
    },
  ];
}

export function toOutcomeTotals(
  outcomes: readonly Counted[],
): Pick<PeriodStats, 'attackRequests' | 'served' | 'needsReview'> {
  let attackRequests = 0;
  let served = 0;
  let nothing = 0;
  for (const { _id, n } of outcomes) {
    attackRequests += n;
    if (_id === 'served') served += n;
    else if (NO_CONTENT_OUTCOMES.some((outcome) => outcome === _id)) nothing += n;
  }
  return { attackRequests, served, needsReview: attackRequests - served - nothing };
}

/** A high alert whose notification time is in the window and that has not been reminded about since. */
export function reminderFilter(notBefore: Date, notAfter: Date, skipIds: string[]): Document {
  const notifiedAt = { $ifNull: ['$emailSentAt', '$createdAt'] };
  return {
    _id: { $nin: skipIds },
    severity: 'high',
    acknowledged: false,
    category: { $ne: 'monitoring-gap' },
    status: { $in: [WATCHDOG_ALERT_STATUS_EMAILED, WATCHDOG_ALERT_STATUS_EMAIL_FAILED] },
    $expr: {
      $and: [
        { $gte: [notifiedAt, notBefore] },
        { $lte: [notifiedAt, notAfter] },
        { $lt: [{ $ifNull: ['$renotifiedAt', new Date(0)] }, notifiedAt] },
      ],
    },
  };
}

async function alertsCollection(): Promise<Collection<WatchdogAlertRecordDocument>> {
  return (await getDatabase()).collection<WatchdogAlertRecordDocument>(
    WATCHDOG_ALERTS_OWN_COLLECTION,
  );
}

async function clockCollection(): Promise<Collection<ClockRow>> {
  return (await getDatabase()).collection<ClockRow>(CLOCK_COLLECTION);
}

export class MongoNotifyStore implements NotifyStorePort {
  async readPeriodStats(from: Date, to: Date): Promise<PeriodStats> {
    const events = await getWatchdogEventsCollection();
    const range = { detectedAt: { $gte: from.toISOString(), $lt: to.toISOString() } };
    const [facets] = await events
      .aggregate<PeriodFacets>(attackPipeline(from, to), QUERY_OPTIONS)
      .toArray();
    // A burst row stands for the bans the collector did not write one by one.
    const [bans] = await events
      .aggregate<{ addresses: { n: number }[]; bursts: { n: number }[] }>(
        [
          {
            $match: {
              ...range,
              'rawEvidence.kind': { $in: ['fail2ban-ban', 'fail2ban-ban-burst'] },
            },
          },
          {
            $facet: {
              addresses: [
                { $match: { 'rawEvidence.kind': 'fail2ban-ban' } },
                { $group: { _id: { $ifNull: ['$rawEvidence.ip', '$source'] } } },
                { $count: 'n' },
              ],
              bursts: [
                { $match: { 'rawEvidence.kind': 'fail2ban-ban-burst' } },
                { $group: { _id: null, n: { $sum: '$rawEvidence.count' } } },
              ],
            },
          },
        ],
        QUERY_OPTIONS,
      )
      .toArray();
    const gaps = { ...range, 'rawEvidence.kind': { $in: [...WATCHDOG_MONITORING_GAP_KINDS] } };
    const latestGaps = await events
      .find(gaps, { maxTimeMS: QUERY_OPTIONS.maxTimeMS })
      .sort({ detectedAt: -1 })
      .limit(LISTED_ROWS)
      .toArray();
    return {
      ...toOutcomeTotals(facets?.outcomes ?? []),
      addresses: facets?.addresses[0]?.n ?? 0,
      banned: (bans?.addresses[0]?.n ?? 0) + (bans?.bursts[0]?.n ?? 0),
      topFamilies: (facets?.families ?? []).map((row) => ({
        name: String(row._id ?? 'unknown'),
        count: row.n,
      })),
      servedRequests: (facets?.served ?? []).map((row) => ({
        source: String(row.source ?? ''),
        summary: String(row.summary ?? ''),
        at: String(row.detectedAt ?? ''),
      })),
      monitoringGaps: await events.countDocuments(gaps, { maxTimeMS: QUERY_OPTIONS.maxTimeMS }),
      gapSummaries: [...new Set(latestGaps.map((row) => String(row['summary'] ?? '')))],
    };
  }

  async readOpenAlertCounts(): Promise<OpenAlertCounts> {
    const alerts = await alertsCollection();
    return {
      open: await alerts.countDocuments({ acknowledged: false }),
      openHigh: await alerts.countDocuments({ acknowledged: false, severity: 'high' }),
    };
  }

  async getLastSent(key: NotifyClockKey): Promise<Date | null> {
    const row = await (await clockCollection()).findOne({ _id: key });
    return row?.at ?? null;
  }

  async setLastSent(key: NotifyClockKey, at: Date): Promise<void> {
    await (await clockCollection()).updateOne({ _id: key }, { $set: { at } }, { upsert: true });
  }

  async hasPendingServedAlert(): Promise<boolean> {
    const found = await (
      await alertsCollection()
    ).findOne(
      {
        status: WATCHDOG_ALERT_STATUS_PENDING,
        severity: 'low',
        $or: [{ outcome: 'served' }, { 'outcomeCounts.served': { $gt: 0 } }],
      },
      { projection: { _id: 1 } },
    );
    return found !== null;
  }

  async claimReminders(
    now: Date,
    notBefore: Date,
    notAfter: Date,
    limit: number,
  ): Promise<WatchdogAlertRecordDocument[]> {
    const triage = (await getDatabase()).collection<{ _id: string }>(TRIAGE_COLLECTION);
    const quieted = await triage
      .find(
        { $or: [{ 'snooze.until': { $gt: now } }, { resolution: { $exists: true } }] },
        { projection: { _id: 1 } },
      )
      .sort({ 'snooze.until': -1 })
      .limit(MAX_QUIETED_ALERTS)
      .toArray();
    const filter = reminderFilter(
      notBefore,
      notAfter,
      quieted.map((row) => row._id),
    );
    const alerts = await alertsCollection();
    const claimed: WatchdogAlertRecordDocument[] = [];
    while (claimed.length < limit) {
      // Marked before sending: a failed reminder is not tried again.
      const next = await alerts.findOneAndUpdate(
        filter,
        { $set: { renotifiedAt: now } },
        { returnDocument: 'after' },
      );
      if (next === null) break;
      claimed.push(next);
    }
    return claimed;
  }
}
