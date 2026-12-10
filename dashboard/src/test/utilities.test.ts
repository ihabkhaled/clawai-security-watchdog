import { describe, expect, it } from 'vitest';
import { outcomeTiles, selfTestStatus, toNewSuppression, watcherRows } from '../lib/domain';
import { bareAddress, banCheckCommand, exportFilename, logSearchCommand } from '../lib/format';
import { buildQueryString } from '../lib/query-string';
import {
  parseTableState,
  sourceEventsLink,
  toApiQuery,
  toExportQuery,
  writeTableState,
} from '../lib/table-state';

describe('table state', () => {
  it('falls back to defaults on junk', () => {
    const state = parseTableState(
      new URLSearchParams('page=-3&size=7&sort=evil&order=up&from=yesterday&ack=maybe'),
      'alerts',
    );
    expect(state).toMatchObject({
      page: 1,
      pageSize: 25,
      sort: 'createdAt',
      order: 'desc',
      from: '',
      acknowledged: 'false',
    });
  });

  it('caps the page and keeps one value where the service takes one', () => {
    const state = parseTableState(new URLSearchParams('page=999999&source=a,b'), 'events');
    expect(state.page).toBe(10_000);
    expect(state.filters.source).toEqual(['a']);
  });

  it('round-trips through the URL and leaves defaults out', () => {
    const params = new URLSearchParams('severity=high,low&ack=all&page=2&from=2026-01-02');
    const state = parseTableState(params, 'alerts');
    const written = new URLSearchParams();
    writeTableState(written, 'alerts', state);
    expect(parseTableState(written, 'alerts')).toEqual(state);
    expect(written.has('sort')).toBe(false);
  });

  it('builds the API query, and drops paging for an export', () => {
    const state = parseTableState(new URLSearchParams('from=2026-01-02&to=2026-01-03'), 'actions');
    const query = toApiQuery('actions', state);
    expect(query).toMatchObject({
      from: '2026-01-02T00:00:00.000Z',
      to: '2026-01-03T23:59:59.999Z',
    });
    expect(query).not.toHaveProperty('sort');
    expect(toExportQuery(query)).not.toHaveProperty('page');
    expect(buildQueryString({ a: ['x', 'y'], b: '', c: undefined })).toBe('a=x%2Cy');
  });

  it('searches for a source the filter cannot carry', () => {
    expect(sourceEventsLink('192.0.2.1')).toBe('/events?source=192.0.2.1');
    expect(sourceEventsLink('::1')).toContain('q=source');
  });
});

describe('domain rules', () => {
  it('never adds refused and served together', () => {
    const tiles = outcomeTiles([
      { value: 'refused', count: 3 },
      { value: 'not-found', count: 2 },
      { value: 'served', count: 1 },
    ]);
    expect(tiles.map((tile) => [tile.key, tile.count])).toEqual([
      ['refused', 5],
      ['served', 1],
    ]);
  });

  it('shows a silent watcher as unknown', () => {
    expect(watcherRows([]).every((row) => row.state === 'unknown')).toBe(true);
  });

  it('keeps a self-test failure until a later pass', () => {
    const at = { logToAlertSeconds: null };
    expect(selfTestStatus({ ...at, lastOkAt: null, lastFailedAt: null })).toBe('never');
    expect(selfTestStatus({ ...at, lastOkAt: '2026-01-01', lastFailedAt: '2026-01-02' })).toBe(
      'failed',
    );
    expect(selfTestStatus({ ...at, lastOkAt: '2026-01-03', lastFailedAt: '2026-01-02' })).toBe(
      'passed',
    );
  });

  it('builds a rule only from a complete draft', () => {
    const draft = { kind: 'probe', reason: 'ours', days: '30', source: ' ', pathPrefix: '' };
    expect(toNewSuppression(draft)).toEqual({ kind: 'probe', reason: 'ours', days: 30 });
    expect(toNewSuppression({ ...draft, days: '91' })).toBeNull();
    expect(toNewSuppression({ ...draft, reason: '  ' })).toBeNull();
  });
});

describe('untrusted text', () => {
  it('never uses a server file name as a path', () => {
    expect(exportFilename('attachment; filename="events.csv"', 'events', 'csv')).toBe('events.csv');
    expect(exportFilename('attachment; filename="../../x"', 'events', 'csv')).toBe(
      'watchdog-events.csv',
    );
  });

  it('puts only an address into a shell command', () => {
    const hostile = "x'; rm -rf / #";
    expect(banCheckCommand(hostile)).toBe('sudo fail2ban-client status');
    expect(logSearchCommand(hostile)).toBeNull();
    expect(logSearchCommand('192.0.2.7')).toContain("'192.0.2.7'");
  });
});

describe('a prefixed source', () => {
  it('is read as the address after ip:', () => {
    expect(bareAddress('ip:192.0.2.77')).toBe('192.0.2.77');
    expect(banCheckCommand('ip:192.0.2.77')).toBe("sudo fail2ban-client banned '192.0.2.77'");
    expect(logSearchCommand('ip:2001:db8::7')).toContain("'2001:db8::7'");
  });

  it('never lets other text into a command', () => {
    expect(banCheckCommand("ip:1.2.3.4'; rm -rf /")).toBe('sudo fail2ban-client status');
    expect(logSearchCommand('ip:web')).toBeNull();
  });
});
