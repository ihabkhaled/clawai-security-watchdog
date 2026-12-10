import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setToken } from '../api/session';
import { App } from '../app';

const TOKEN = 'x'.repeat(40);
const HOSTILE = '<img src=x onerror="window.pwned=1">';

interface Call {
  url: string;
  method: string;
  body: unknown;
  auth: string | null;
}

let calls: Call[] = [];

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

const page = (items: unknown[]) => ({
  items,
  total: items.length,
  page: 1,
  pageSize: 25,
  totalPages: 1,
  facets: { severity: [{ value: 'high', count: items.length }] },
});

const alert = {
  id: 'abc-1',
  domain: 'nginx',
  source: '192.0.2.10',
  severity: 'high',
  explanation: HOSTILE,
  status: 'stored',
  acknowledged: false,
  acknowledgedAt: null,
  createdAt: '2026-01-02T03:04:05.000Z',
};

function mockApi(handler: (call: Call) => Response): void {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const headers = (init.headers ?? {}) as Record<string, string>;
    const call = {
      url,
      method: init.method ?? 'GET',
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
      auth: headers['authorization'] ?? null,
    };
    calls.push(call);
    return handler(call);
  });
}

function open(path: string): void {
  window.history.replaceState(null, '', path);
  setToken(TOKEN);
  render(<App />);
}

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  calls = [];
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  window.scrollTo = () => undefined;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('sign in', () => {
  it('sends the token as a bearer header and keeps it in sessionStorage only', async () => {
    mockApi(({ url }) => (url.endsWith('/heartbeats') ? json([]) : json(page([]))));
    render(<App />);
    type('Admin token', TOKEN);
    click('Sign in');
    await screen.findByRole('button', { name: 'Sign out' });
    expect(calls[0]?.auth).toBe(`Bearer ${TOKEN}`);
    expect(calls.every((call) => !call.url.includes(TOKEN))).toBe(true);
    expect(window.sessionStorage.getItem('watchdog.adminToken')).toBe(TOKEN);
    expect(window.localStorage.length).toBe(0);
  });

  it('explains a 503 as a missing token on the service', async () => {
    mockApi(() => json({ message: 'no', errorCode: 'AUTH_UNAVAILABLE' }, 503));
    render(<App />);
    type('Admin token', TOKEN);
    click('Sign in');
    expect((await screen.findByRole('alert')).textContent).toContain('WATCHDOG_ADMIN_TOKEN');
  });

  it.each([401, 403])('returns to sign in on %i and forgets the token', async (status) => {
    mockApi(() => json({ message: 'no' }, status));
    open('/alerts');
    expect((await screen.findByRole('alert')).textContent).toContain('refused');
    expect(window.sessionStorage.getItem('watchdog.adminToken')).toBeNull();
  });
});

describe('alerts', () => {
  it('filters through the URL and bulk acknowledges what is on screen', async () => {
    mockApi(({ url }) =>
      url.includes('alerts-bulk-ack') ? json({ acknowledged: 1 }) : json(page([alert])),
    );
    open('/alerts?severity=high');
    await screen.findByText(HOSTILE);
    expect(calls[0]?.url).toContain('severity=high');
    expect(calls[0]?.url).toContain('acknowledged=false');
    fireEvent.click(screen.getByLabelText('Select all open alerts on this page'));
    click('Acknowledge selected');
    await screen.findByText('Alerts acknowledged: 1');
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({ ids: ['abc-1'] });
  });

  it('switches to the noise view', async () => {
    mockApi(() => json(page([])));
    open('/alerts');
    click('Refused at edge');
    await waitFor(() => expect(calls.at(-1)?.url).toContain('noise=only'));
    expect(window.location.search).toBe('?noise=only');
  });

  it('shows an error, not an empty list, when the answer is malformed', async () => {
    mockApi(() => json({}));
    open('/alerts');
    await screen.findByText('This list could not be loaded.');
  });
});

describe('alert rows', () => {
  const run = (family: string) => ({
    ...alert,
    kind: 'attack-signature',
    source: 'ip:192.0.2.77',
    campaign: {
      family,
      requests: 2,
      paths: ['/a'],
      sources: [],
      sourceCount: 1,
      startedAt: '2026-01-02T03:04:05.000Z',
      lastAt: '2026-01-02T03:04:35.000Z',
      noise: true,
    },
  });

  it('links a prefixed source to its address page', async () => {
    mockApi(() => json(page([run('vite-fs-read')])));
    open('/alerts');
    const link = await screen.findByRole('link', { name: '192.0.2.77' });
    expect(link.getAttribute('href')).toBe('/addresses/192.0.2.77');
    expect(screen.getByText('Probe family: vite-fs-read')).toBeTruthy();
  });

  it('does not call the alert kind a probe family', async () => {
    mockApi(() => json(page([run('attack-signature')])));
    open('/alerts');
    await screen.findByText('Requests: 2');
    expect(screen.queryByText(/Probe family/)).toBeNull();
  });
});

describe('alert detail', () => {
  it('renders attacker text as text and posts a note', async () => {
    mockApi(({ url, method }) => {
      if (url.endsWith('/triage')) return json({ notes: [], snoozedUntil: null, resolution: null });
      if (method === 'POST') return json({});
      return json({
        alert,
        evidence: { path: HOSTILE, userAgent: HOSTILE, line: HOSTILE, matches: [] },
        guidance: null,
        context: {
          windowHours: 24,
          relatedAlerts: 0,
          relatedEvents: 2,
          bans: [],
          signedInAt: null,
          adminAccessAt: null,
        },
      });
    });
    open('/alerts/abc-1');
    await screen.findByLabelText('Write a note');
    expect(screen.getAllByText(HOSTILE).length).toBeGreaterThan(2);
    expect(document.querySelector('img')).toBeNull();
    type('Write a note', 'checked');
    click('Add note');
    await screen.findByText('Note added.');
    const post = calls.find((call) => call.method === 'POST');
    expect(post?.url).toBe('/api/admin/watchdog/alerts/abc-1/notes');
    expect(post?.body).toEqual({ text: 'checked' });
  });
});

describe('events', () => {
  it('downloads an export with the filters and without paging', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    mockApi(({ url }) => (url.includes('/export') ? new Response('a,b') : json(page([]))));
    open('/events?severity=high&page=3');
    click('Export CSV');
    await waitFor(() => expect(clicked).toHaveBeenCalled());
    const url = calls.find((call) => call.url.includes('/export'))?.url ?? '';
    expect(url).toContain('dataset=events&format=csv');
    expect(url).toContain('severity=high');
    expect(url).not.toContain('page=');
  });
});

describe('suppressions', () => {
  it('creates a rule and revokes one after a confirmation', async () => {
    const rule = {
      id: 'r1',
      kind: 'probe',
      source: null,
      pathPrefix: null,
      reason: 'ours',
      authorId: 'admin',
      createdAt: '2026-01-01T00:00:00Z',
      expiresAt: '2999-01-01T00:00:00Z',
      revokedAt: null,
      hits: 4,
    };
    mockApi(({ url, method }) => {
      if (method === 'POST') return json({});
      return json({ items: url.endsWith('/suppressions') ? [rule] : [] });
    });
    open('/suppressions');
    const form = within(screen.getByRole('form', { name: 'New rule' }));
    fireEvent.change(form.getByLabelText('Alert kind'), { target: { value: 'scan' } });
    fireEvent.change(form.getByLabelText('Reason'), { target: { value: 'our scanner' } });
    click('Create rule');
    await screen.findByText('Rule created.');
    expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
      kind: 'scan',
      reason: 'our scanner',
      days: 30,
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke: probe' }));
    click('Yes, revoke');
    await screen.findByText('Rule revoked.');
    expect(calls.some((call) => call.url.endsWith('/suppressions/r1/revoke'))).toBe(true);
  });
});

describe('an event with no kind', () => {
  const event = {
    id: 'e1',
    detectedAt: '2026-01-02T03:04:05.000Z',
    severity: 'low',
    rawSeverity: 'info',
    verdict: 'noise',
    outcome: null,
    domain: 'log',
    source: '192.0.2.10',
    kind: null,
    summary: 'A line with no kind',
    evidence: {},
  };

  it('is listed, and the kind filter offers no blank choice', async () => {
    mockApi(() =>
      json({
        ...page([event]),
        facets: {
          kind: [
            { value: '', count: 3 },
            { value: 'path-sweep', count: 1 },
          ],
        },
      }),
    );
    open('/events');

    expect(await screen.findByText('A line with no kind')).toBeTruthy();
    const filter = screen.getByText('Kind', { selector: 'summary' }).closest('details') as HTMLElement;
    expect(within(filter).getAllByRole('checkbox')).toHaveLength(1);
    expect(within(filter).getByText('path-sweep')).toBeTruthy();
  });
});
