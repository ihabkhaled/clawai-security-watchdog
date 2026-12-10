import type { WatchdogAlertRecordDocument } from '../alerting/types/alerting.types';

export interface FamilyCount {
  name: string;
  count: number;
}

export interface ServedRequest {
  source: string;
  summary: string;
  at: string;
}

/** What happened between two moments, counted from the stored events. */
export interface PeriodStats {
  attackRequests: number;
  addresses: number;
  served: number;
  /** Server error, unknown or any outcome that is not a known "got nothing back". */
  needsReview: number;
  banned: number;
  topFamilies: FamilyCount[];
  servedRequests: ServedRequest[];
  monitoringGaps: number;
  gapSummaries: string[];
}

export interface OpenAlertCounts {
  open: number;
  openHigh: number;
}

/** A plain-text report: one subject and its lines. */
export interface NotifyReport {
  subject: string;
  lines: string[];
}

export type NotifyClockKey = 'digest' | 'weekly';

export interface NotifyStorePort {
  readPeriodStats(from: Date, to: Date): Promise<PeriodStats>;
  readOpenAlertCounts(): Promise<OpenAlertCounts>;
  getLastSent(key: NotifyClockKey): Promise<Date | null>;
  setLastSent(key: NotifyClockKey, at: Date): Promise<void>;
  /** A low alert with a served request is waiting for the digest. */
  hasPendingServedAlert(): Promise<boolean>;
  /**
   * Marks and returns high alerts notified between `notBefore` and `notAfter` and still not
   * acknowledged, snoozed or resolved. An alert is returned once per notification.
   */
  claimReminders(
    now: Date,
    notBefore: Date,
    notAfter: Date,
    limit: number,
  ): Promise<WatchdogAlertRecordDocument[]>;
}
