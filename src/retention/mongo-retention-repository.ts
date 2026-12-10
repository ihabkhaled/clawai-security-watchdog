/**
 * Real Mongo-backed `RetentionRepository` implementations, one per
 * collection this service owns (`shared/mongo-client.ts`).
 *
 * The three collections do not share a timestamp field name —
 * `watchdog_events` / `watchdog_findings` use `detectedAt`
 * (`WatchdogEventRecord`, `WatchdogFindingDocument` in `auto-action/types.ts`),
 * `watchdog_actions` uses `decidedAt` (`AutoActionAuditRecord` in
 * `auto-action/watchdog-actions-repository.ts`). Each adapter below maps its
 * collection's real timestamp field to the generic `occurredAt` the
 * retention job works with, so `retention-job.ts` never needs to know this
 * detail. Documents are matched and deleted by their application-assigned
 * `id` field (every record in this service carries one), never by Mongo's
 * own `_id`, so this stays correct however the writer chose to set `_id`.
 */
import type { Collection, Document, Filter } from 'mongodb';

import {
  getWatchdogActionsCollection,
  getWatchdogEventsCollection,
  getWatchdogFindingsCollection,
} from '../shared/mongo-client';
import type { RetainedRecord, RetentionRepository, WatchdogCollection } from './types';

interface TimestampedDocument extends Document {
  id: string;
}

/**
 * Matches rows whose timestamp is before `cutoff`, whether it was stored as a
 * BSON Date (findings, actions) or as an ISO string (events). Mongo's `$lt`
 * never matches across types, so each type needs its own branch (these use the
 * index). `$expr` then compares the real instant, so a string with a UTC offset
 * is never expired early. A value that cannot be read as a date is kept.
 */
export function buildExpiredFilter(field: string, cutoff: Date): Document {
  const asDate = { $convert: { input: `$${field}`, to: 'date', onError: cutoff, onNull: cutoff } };
  return {
    $or: [{ [field]: { $lt: cutoff } }, { [field]: { $lt: cutoff.toISOString() } }],
    $expr: { $lt: [asDate, cutoff] },
  };
}

/**
 * Generic adapter: given a getter for the real collection and the name of
 * its timestamp field, satisfies `RetentionRepository` without duplicating
 * the find/delete logic three times.
 */
class CollectionRetentionRepository implements RetentionRepository {
  constructor(
    public readonly collection: WatchdogCollection,
    private readonly getCollection: () => Promise<Collection<TimestampedDocument>>,
    private readonly timestampField: string,
  ) {}

  async findOlderThan(cutoff: Date, limit: number): Promise<RetainedRecord[]> {
    const collection = await this.getCollection();
    const filter = buildExpiredFilter(this.timestampField, cutoff) as Filter<TimestampedDocument>;
    const documents = await collection
      .find(filter)
      .sort({ [this.timestampField]: 1 })
      .limit(limit)
      .toArray();

    return documents.map((document) => this.toRetainedRecord(document));
  }

  async deleteByIds(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const collection = await this.getCollection();
    await collection.deleteMany({ id: { $in: ids } } as Filter<TimestampedDocument>);
  }

  private toRetainedRecord(document: TimestampedDocument): RetainedRecord {
    const occurredAtRaw = document[this.timestampField];
    const occurredAt =
      occurredAtRaw instanceof Date ? occurredAtRaw : new Date(String(occurredAtRaw));
    // Drop Mongo's own `_id` (an ObjectId doesn't serialize usefully into the
    // archived JSONL) and keep every application field, including the
    // original timestamp under its real name, plus the generic `occurredAt`
    // the retention job itself reads.
    const { _id, ...rest } = document as TimestampedDocument & { _id?: unknown };
    return { ...rest, occurredAt };
  }
}

export function createWatchdogEventsRetentionRepository(): RetentionRepository {
  return new CollectionRetentionRepository(
    'watchdog_events',
    getWatchdogEventsCollection,
    'detectedAt',
  );
}

export function createWatchdogFindingsRetentionRepository(): RetentionRepository {
  return new CollectionRetentionRepository(
    'watchdog_findings',
    getWatchdogFindingsCollection,
    'detectedAt',
  );
}

export function createWatchdogActionsRetentionRepository(): RetentionRepository {
  return new CollectionRetentionRepository(
    'watchdog_actions',
    getWatchdogActionsCollection,
    'decidedAt',
  );
}

/** All three repositories, in the order the retention job processes them. */
export function createDefaultRetentionRepositories(): RetentionRepository[] {
  return [
    createWatchdogEventsRetentionRepository(),
    createWatchdogFindingsRetentionRepository(),
    createWatchdogActionsRetentionRepository(),
  ];
}
