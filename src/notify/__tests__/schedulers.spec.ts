import { afterEach, describe, expect, it, vi } from 'vitest';

import { getQuietHours, getRenotifyAfterMinutes } from '../../alerting/config';
import { DigestScheduler } from '../../alerting/digest-scheduler';
import { FakeAlertStore } from '../../alerting/__tests__/support/fake-alert-store';
import { reminderFilter, toOutcomeTotals } from '../mongo-notify-store';
import { NotifyScheduler, REMINDERS_PER_TICK } from '../notify-scheduler';
import { isQuietAt } from '../quiet-hours';
import { FakeNotifyStore } from './support/fake-notify-store';
import type { WatchdogAlertRecordDocument } from '../../alerting/types/alerting.types';

const at = (iso: string): Date => new Date(iso);
const NOON = at('2026-12-10T12:00:00Z');
const NIGHT = at('2026-12-10T23:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

afterEach(() => {
  delete process.env['WATCHDOG_QUIET_HOURS_UTC'];
  delete process.env['WATCHDOG_RENOTIFY_AFTER_MINUTES'];
});

describe('quiet hours', () => {
  it('wraps midnight, includes the start and excludes the end', () => {
    process.env['WATCHDOG_QUIET_HOURS_UTC'] = '22-07';
    const quiet = getQuietHours();
    expect(isQuietAt(at('2026-12-10T22:00:00Z'), quiet)).toBe(true);
    expect(isQuietAt(at('2026-12-10T03:00:00Z'), quiet)).toBe(true);
    expect(isQuietAt(at('2026-12-10T07:00:00Z'), quiet)).toBe(false);
    expect(isQuietAt(NOON, quiet)).toBe(false);
  });

  it.each(['', 'night', '22', '25-07', '07-07'])('is off for "%s"', (value) => {
    process.env['WATCHDOG_QUIET_HOURS_UTC'] = value;
    expect(getQuietHours()).toBeNull();
  });
});

describe('getRenotifyAfterMinutes', () => {
  it('defaults to 60, accepts 0 and ignores nonsense', () => {
    expect(getRenotifyAfterMinutes()).toBe(60);
    process.env['WATCHDOG_RENOTIFY_AFTER_MINUTES'] = '0';
    expect(getRenotifyAfterMinutes()).toBe(0);
    process.env['WATCHDOG_RENOTIFY_AFTER_MINUTES'] = '-3';
    expect(getRenotifyAfterMinutes()).toBe(60);
  });
});

async function digestSetup(): Promise<{
  scheduler: DigestScheduler;
  notify: FakeNotifyStore;
  sendDigest: ReturnType<typeof vi.fn>;
  store: FakeAlertStore;
}> {
  const store = new FakeAlertStore();
  await store.createIfNew({
    findingId: 'f1',
    recommendedAction: 'alert',
    severity: 'low',
    explanation: 'x',
    confidence: 0.5,
    isLikelyRealThreat: null,
    domain: 'log',
    source: '192.0.2.1',
    detectedAt: NOON,
  });
  const notify = new FakeNotifyStore();
  const sendDigest = vi.fn().mockResolvedValue(true);
  return {
    scheduler: new DigestScheduler(store, { sendDigest }, notify),
    notify,
    sendDigest,
    store,
  };
}

describe('digest timing', () => {
  it('starts its clock on first sight, then sends once a day with the lead sentence', async () => {
    const { scheduler, notify, sendDigest } = await digestSetup();
    expect(await scheduler.tick(NOON)).toBe(0);
    expect(await scheduler.tick(at('2026-12-10T20:00:00Z'))).toBe(0);
    expect(await scheduler.tick(new Date(NOON.getTime() + DAY_MS))).toBe(1);
    expect(sendDigest.mock.calls[0]?.[1]).toContain('212 attack requests from 19 addresses');
    expect(notify.clocks.get('digest')).toEqual(new Date(NOON.getTime() + DAY_MS));
  });

  it('waits out quiet hours', async () => {
    process.env['WATCHDOG_QUIET_HOURS_UTC'] = '22-07';
    const { scheduler, notify, sendDigest } = await digestSetup();
    notify.clocks.set('digest', new Date(NIGHT.getTime() - DAY_MS));
    expect(await scheduler.tick(NIGHT)).toBe(0);
    expect(sendDigest).not.toHaveBeenCalled();
    expect(await scheduler.tick(at('2026-12-11T07:00:00Z'))).toBe(1);
  });

  it('sends a waiting served request at once, quiet hours or not', async () => {
    process.env['WATCHDOG_QUIET_HOURS_UTC'] = '22-07';
    const { scheduler, notify } = await digestSetup();
    notify.clocks.set('digest', NIGHT);
    notify.pendingServed = true;
    expect(await scheduler.tick(NIGHT)).toBe(1);
  });

  it('never calls the day quiet when the totals cannot be read', async () => {
    const { scheduler, notify, sendDigest } = await digestSetup();
    notify.failStats = true;
    await scheduler.runOnce(NOON);
    expect(sendDigest.mock.calls[0]?.[1]).toContain('could not be read');
  });

  it('does not claim delivery when no channel sent it', async () => {
    const { scheduler, sendDigest, store } = await digestSetup();
    sendDigest.mockResolvedValue(false);
    await scheduler.runOnce(NOON);
    expect([...store.records.values()][0]?.status).toBe('stored');
  });
});

const highAlert = (id: string): WatchdogAlertRecordDocument =>
  ({ _id: id, severity: 'high', explanation: 'x', createdAt: NOON }) as WatchdogAlertRecordDocument;

describe('reminders', () => {
  it('reminds once per alert, a bounded number per tick, and never retries a failure', async () => {
    const store = new FakeNotifyStore();
    store.reminders = Array.from({ length: REMINDERS_PER_TICK + 2 }, (_, i) => highAlert(`a${i}`));
    const sendReminder = vi.fn().mockRejectedValue(new Error('down'));
    const scheduler = new NotifyScheduler(store, { sendReminder, sendReport: vi.fn() });
    expect(await scheduler.remind(NOON)).toBe(REMINDERS_PER_TICK);
    expect(await scheduler.remind(NOON)).toBe(2);
    expect(await scheduler.remind(NOON)).toBe(0);
    expect(sendReminder).toHaveBeenCalledTimes(REMINDERS_PER_TICK + 2);
    expect(store.claims[0]?.notAfter).toEqual(at('2026-12-10T11:00:00Z'));
    expect(store.claims[0]?.notBefore).toEqual(at('2026-12-09T11:00:00Z'));
  });

  it('is off when set to 0', async () => {
    process.env['WATCHDOG_RENOTIFY_AFTER_MINUTES'] = '0';
    const store = new FakeNotifyStore();
    store.reminders = [highAlert('a')];
    const sendReminder = vi.fn();
    await new NotifyScheduler(store, { sendReminder, sendReport: vi.fn() }).remind(NOON);
    expect(store.claims).toHaveLength(0);
    expect(sendReminder).not.toHaveBeenCalled();
  });

  it('only matches unacknowledged high alerts that were notified, outside quieted ids', () => {
    expect(reminderFilter(NOON, NOON, ['snoozed'])).toMatchObject({
      _id: { $nin: ['snoozed'] },
      severity: 'high',
      acknowledged: false,
      status: { $in: ['emailed', 'email-failed'] },
    });
  });
});

describe('weekly report timing', () => {
  it('sends seven days after the clock starts, then not again', async () => {
    const store = new FakeNotifyStore();
    const sendReport = vi.fn().mockResolvedValue(true);
    const scheduler = new NotifyScheduler(store, { sendReminder: vi.fn(), sendReport });
    expect(await scheduler.weekly(NOON)).toBe(false);
    expect(await scheduler.weekly(new Date(NOON.getTime() + 6 * DAY_MS))).toBe(false);
    expect(await scheduler.weekly(new Date(NOON.getTime() + 7 * DAY_MS))).toBe(true);
    expect(await scheduler.weekly(new Date(NOON.getTime() + 8 * DAY_MS))).toBe(false);
    expect(sendReport).toHaveBeenCalledTimes(1);
  });
});

describe('toOutcomeTotals', () => {
  it('counts an unrecognised outcome as needing review', () => {
    expect(
      toOutcomeTotals([
        { _id: 'refused', n: 5 },
        { _id: 'served', n: 1 },
        { _id: 'unknown', n: 2 },
        { _id: 'something-new', n: 1 },
      ]),
    ).toEqual({ attackRequests: 9, served: 1, needsReview: 3 });
  });
});
