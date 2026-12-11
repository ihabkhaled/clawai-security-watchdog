import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setToken } from '../api/session';
import { App } from '../app';

const HOSTILE = '<img src=x onerror="window.pwned=1">';
const WHEN = '2026-01-02T03:04:05.000Z';

let posts: { url: string; body: unknown }[] = [];

function mockApi(answers: Record<string, unknown>): void {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const path = url.replace('/api/admin/watchdog', '').split('?')[0] ?? '';
    if (init.method === 'POST') {
      posts.push({ url: path, body: JSON.parse(String(init.body)) });
      return new Response('{}');
    }
    const answer = answers[path];
    return new Response(JSON.stringify(answer ?? {}), { status: answer === undefined ? 404 : 200 });
  });
}

function open(path: string): void {
  window.history.replaceState(null, '', path);
  setToken('x'.repeat(40));
  render(<App />);
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  posts = [];
  window.sessionStorage.clear();
  window.scrollTo = () => undefined;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const overview = {
  enabled: false,
  activeCount: 1,
  blockedLastHour: 0,
  limits: { blockHours: 24, maxActive: 100, maxPerHour: 20, adminProtectionDays: 30 },
  blocker: { state: 'missing', checkedAt: null },
  adminAddressesKnown: true,
  listWriteFailing: false,
};

const block = {
  id: 'b-1',
  address: '192.0.2.10',
  status: 'active',
  kind: 'attack-served',
  reason: HOSTILE,
  requests: 3,
  createdAt: WHEN,
  expiresAt: WHEN,
  endedAt: null,
  endedByUserId: null,
  skipReason: null,
  enforcement: 'waiting',
};

describe('blocks', () => {
  it('says it is off, turns it on, and unblocks only after a confirmation', async () => {
    mockApi({ '/response': overview, '/response/blocks': { active: [block], history: [] } });
    open('/blocks');
    await screen.findByText('Automatic blocking is off');
    await screen.findByText(HOSTILE);
    expect(screen.getByText(/nothing is really blocked/).textContent).toContain('not installed');
    click('Turn on');
    await waitFor(() =>
      expect(posts).toContainEqual({ url: '/response/settings', body: { enabled: true } }),
    );
    click('Unblock');
    expect(posts).toHaveLength(1);
    click('Confirm unblock');
    await waitFor(() => expect(posts[1]?.url).toBe('/response/blocks/b-1/unblock'));
  });

  it('shows an error, not an empty list, for a thin answer', async () => {
    mockApi({ '/response': {}, '/response/blocks': {} });
    open('/blocks');
    expect(await screen.findByText('The blocks could not be loaded.')).toBeTruthy();
    expect(screen.queryByText('No address is blocked.')).toBeNull();
  });
});

describe('watcher status', () => {
  it('shows the sensitive-name flagging switch and turns it on', async () => {
    mockApi({
      '/heartbeats': [],
      '/row-flagging': { enabled: false, updatedAt: null, updatedByUserId: null },
    });
    open('/heartbeats');
    await screen.findByText('Flagging of sensitive database names is off');
    click('Turn on');
    await waitFor(() =>
      expect(posts).toContainEqual({ url: '/row-flagging/settings', body: { enabled: true } }),
    );
  });
});

describe('AI analysis', () => {
  it('saves the settings', async () => {
    mockApi({
      '/ai': {
        settings: {
          enabled: false,
          provider: 'GEMINI',
          model: 'a-model',
          dailyCapUsd: 0.5,
          inputUsdPerMillion: 1,
          outputUsdPerMillion: 5,
        },
        providers: ['GEMINI', 'OPENAI'],
        today: { spentUsd: 0, calls: 0, maxCalls: 200 },
        analyses: [],
      },
    });
    open('/ai');
    fireEvent.click(await screen.findByLabelText('Analyse alerts with AI'));
    click('Save');
    await waitFor(() =>
      expect(posts[0]).toMatchObject({
        url: '/ai/settings',
        body: { enabled: true, provider: 'GEMINI', model: 'a-model', dailyCapUsd: 0.5 },
      }),
    );
  });
});

describe('signals', () => {
  it('prints log text as text and says the sign-in watch is off', async () => {
    mockApi({
      '/signals': {
        decoys: [
          { at: WHEN, address: '192.0.2.10', method: 'GET', path: '/x', userAgent: HOSTILE },
        ],
        sessions: [],
        accounts: [],
        signInFeed: { configured: false, lastSuccessAt: null, error: null },
        secrets: [],
        responseScan: null,
        rateLimits: { budgets: [], addresses: [] },
        bots: { classes: [], names: [], addresses: [] },
        outbound: [],
      },
    });
    open('/signals');
    await screen.findByText(HOSTILE);
    expect(screen.getByText(/no sign-in feed is set up/)).toBeTruthy();
    expect(document.querySelector('img')).toBeNull();
  });
});

describe('on call', () => {
  it('names a silent watcher and acknowledges an urgent alert', async () => {
    mockApi({
      '/on-call': {
        watchers: {
          allReporting: false,
          total: 2,
          reporting: 1,
          problems: [{ name: 'network', state: 'silenced', message: 'Stopped.' }],
        },
        alerts: [
          { id: 'a-1', severity: 'high', explanation: 'Something got through', createdAt: WHEN },
        ],
        total: 1,
        lastDeployment: null,
      },
    });
    open('/on-call');
    await screen.findByText('Only 1 of 2 watchers are reporting.');
    click('Acknowledge');
    await waitFor(() => expect(posts[0]?.url).toBe('/alerts/a-1/ack'));
  });
});

describe('posture', () => {
  it('explains the score and says which checks are off', async () => {
    mockApi({
      '/posture': {
        month: '2026-01',
        isCurrent: true,
        record: {
          score: 95,
          deductions: [{ rule: 'exposure-not-checked', points: 5, count: 1, examples: [] }],
        },
        history: [],
      },
      '/ops-status': {
        exposure: { hostname: null, report: null },
        exploitWatch: null,
        deployments: [],
      },
    });
    open('/posture');
    await screen.findByText('95 out of 100');
    await screen.findByText(/this check is off/);
    expect(screen.getByText('The exploit watch has not run yet.')).toBeTruthy();
  });
});
