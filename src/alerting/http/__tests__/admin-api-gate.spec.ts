import type { IncomingMessage } from 'node:http';
import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';

import { loadSelfProtectionConfig } from '../../../self-protection/config';
import {
  createAdminApiGate,
  FORGED_TOKEN_EVENT_KIND,
  SIGNED_IN_BUDGET_MULTIPLIER,
  type AdminApiGate,
} from '../admin-api-gate';
import type { AdminAuthConfig } from '../auth-config';

const SECRET = 'gate-test-secret'.padEnd(32, '-');
const ADMIN_TOKEN = 'gate-test-admin-token'.padEnd(32, '-');
const NGINX_PEER = '172.18.0.5';
const ATTACKER = '11.22.33.44';
const OTHER = '11.22.33.55';

const config = {
  ...loadSelfProtectionConfig(),
  adminApiThrottleMaxRequests: 20,
  selfFailureThreshold: 3,
};

const jwtAuth: AdminAuthConfig = {
  mode: 'jwt',
  secret: SECRET,
  roleClaim: 'role',
  adminRole: 'ADMIN',
  issuer: null,
  audience: null,
};
const tokenAuth: AdminAuthConfig = { mode: 'token', token: ADMIN_TOKEN };

function setup(auth: AdminAuthConfig = jwtAuth): {
  gate: AdminApiGate;
  emit: ReturnType<typeof vi.fn>;
} {
  const emit = vi.fn();
  return { gate: createAdminApiGate({ config, auth: () => auth, emit }), emit };
}

function request(
  token: string | null,
  address = ATTACKER,
  peer = NGINX_PEER,
  extra: Record<string, string> = {},
): IncomingMessage {
  return {
    headers: {
      'x-real-ip': address,
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
      ...extra,
    },
    socket: { remoteAddress: peer },
  } as unknown as IncomingMessage;
}

const forged = jwt.sign({ sub: 'admin-1' }, 'guessed-secret');
const valid = jwt.sign({ sub: 'admin-1' }, SECRET, { expiresIn: '1h' });
const expired = jwt.sign({ sub: 'admin-1', exp: 1_000 }, SECRET);
const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(
  '{"sub":"admin-1"}',
).toString('base64url')}.`;

async function attack(gate: AdminApiGate, token: string, times: number, address = ATTACKER) {
  for (let index = 0; index < times; index += 1) {
    await gate(request(token, address));
  }
}

describe('admin API gate: forged tokens', () => {
  it('bans an address after the threshold and raises exactly one event', async () => {
    const { gate, emit } = setup();

    await attack(gate, forged, 10);

    expect(await gate(request(forged))).toMatchObject({
      statusCode: 429,
      errorCode: 'TEMPORARILY_BANNED',
    });
    expect(await gate(request(null))).toMatchObject({ errorCode: 'TEMPORARILY_BANNED' });
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit.mock.calls[0]?.[0]).toMatchObject({
      source: ATTACKER,
      severity: 'suspicious',
      rawEvidence: { kind: FORGED_TOKEN_EVENT_KIND, ip: ATTACKER },
    });
    expect(JSON.stringify(emit.mock.calls[0]?.[0])).not.toContain(forged);
  });

  it('counts an unsigned (alg none) token as forged', async () => {
    const { gate, emit } = setup();

    await attack(gate, unsigned, 3);

    expect(emit).toHaveBeenCalledTimes(1);
  });

  it('never refuses the signed-in admin, even from a banned address', async () => {
    const { gate } = setup();
    await attack(gate, forged, 5);

    expect(await gate(request(valid))).toBeNull();
    expect(await gate(request(expired))).toBeNull();
  });

  it('never counts an expired token: a dashboard polling past expiry is not an attack', async () => {
    const { gate, emit } = setup();

    await attack(gate, expired, 50);

    expect(emit).not.toHaveBeenCalled();
    expect(await gate(request(null))).toBeNull();
  });

  it('never counts a request with no token', async () => {
    const { gate, emit } = setup();

    for (let index = 0; index < 10; index += 1) {
      expect(await gate(request(null))).toBeNull();
    }
    expect(emit).not.toHaveBeenCalled();
  });

  it('bans by the real address, not by nginx, so others are unaffected', async () => {
    const { gate } = setup();
    await attack(gate, forged, 5);

    expect(await gate(request(null, OTHER))).toBeNull();
  });

  it('is not escaped by a new X-Forwarded-For', async () => {
    const { gate } = setup();
    await attack(gate, forged, 5);

    expect(
      await gate(request(forged, ATTACKER, NGINX_PEER, { 'x-forwarded-for': '192.0.2.4' })),
    ).toMatchObject({ errorCode: 'TEMPORARILY_BANNED' });
  });

  it('ignores X-Real-IP from a public peer, so a direct caller cannot ban someone else', async () => {
    const { gate, emit } = setup();
    for (let index = 0; index < 4; index += 1) {
      await gate(request(forged, OTHER, ATTACKER));
    }

    expect(emit.mock.calls[0]?.[0]).toMatchObject({ source: ATTACKER });
    expect(await gate(request(null, OTHER))).toBeNull();
  });

  it('bans nobody when authentication is not configured', async () => {
    const { gate, emit } = setup({ mode: 'unavailable', reason: 'not set' });

    await attack(gate, forged, 10);

    expect(emit).not.toHaveBeenCalled();
  });
});

describe('admin API gate: token mode', () => {
  it('bans an address that keeps guessing, and never the holder of the right token', async () => {
    const { gate, emit } = setup(tokenAuth);

    await attack(gate, 'a-wrong-guess', 5);

    expect(await gate(request(null))).toMatchObject({ errorCode: 'TEMPORARILY_BANNED' });
    expect(await gate(request(ADMIN_TOKEN))).toBeNull();
    expect(emit).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(emit.mock.calls[0]?.[0])).not.toContain('a-wrong-guess');
  });

  it('never counts the right token', async () => {
    const { gate, emit } = setup(tokenAuth);

    await attack(gate, ADMIN_TOKEN, 50);

    expect(emit).not.toHaveBeenCalled();
    expect(await gate(request(null))).toBeNull();
  });
});

describe('admin API gate: request limit', () => {
  it('limits anonymous requests per address', async () => {
    const { gate } = setup();
    for (let index = 0; index < 20; index += 1) {
      expect(await gate(request(null))).toBeNull();
    }

    expect(await gate(request(null))).toMatchObject({ statusCode: 429, errorCode: 'RATE_LIMITED' });
    expect(await gate(request(null, OTHER))).toBeNull();
    // The admin shares the address and is on a budget of their own.
    expect(await gate(request(valid))).toBeNull();
  });

  it('gives a signed-in user a far larger budget, which is still a limit', async () => {
    const { gate } = setup();
    const budget = 20 * SIGNED_IN_BUDGET_MULTIPLIER;
    for (let index = 0; index < budget; index += 1) {
      expect(await gate(request(valid, `11.22.34.${index % 200}`))).toBeNull();
    }

    expect(await gate(request(valid))).toMatchObject({ errorCode: 'RATE_LIMITED' });
  });
});
