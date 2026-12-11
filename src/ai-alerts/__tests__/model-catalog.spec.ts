import { describe, expect, it } from 'vitest';

import { createModelCatalogCheck } from '../model-catalog';

// Built at run time so no secret-shaped literal is committed.
const KEY = ['provider', 'key', 'value'].join('-');
const ACCESS = { apiKey: KEY, baseUrl: '' };
const CHOICE = { provider: 'GEMINI' as const, model: 'gemini-3.1-flash-lite' };
const LISTED = { data: [{ id: 'models/gemini-3.1-flash-lite' }, { id: 'models/other' }] };

interface Seen {
  url: string;
  init: RequestInit;
}

function fakeFetch(reply: Response | null, seen: Seen[] = []): typeof fetch {
  return (async (url: URL, init: RequestInit) => {
    seen.push({ url: String(url), init });
    if (reply === null) throw new Error('network down');
    return reply;
  }) as unknown as typeof fetch;
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

describe('createModelCatalogCheck', () => {
  it("asks the provider for its models with the operator's key", async () => {
    const seen: Seen[] = [];
    const check = createModelCatalogCheck(() => ACCESS, fakeFetch(json(LISTED), seen));
    expect(await check(CHOICE)).toBe(true);
    expect(seen[0]?.url).toBe('https://generativelanguage.googleapis.com/v1beta/openai/models');
    expect(seen[0]?.init).toMatchObject({
      method: 'GET',
      redirect: 'error',
      headers: { authorization: `Bearer ${KEY}` },
    });
  });

  it.each([[[]], [[{ id: 'gemini-3.1-flash' }]], [[{ name: 'gemini-3.1-flash-lite' }]]])(
    'says no when the model is not listed %#',
    async (data) => {
      const check = createModelCatalogCheck(() => ACCESS, fakeFetch(json({ data })));
      expect(await check(CHOICE)).toBe(false);
    },
  );

  it.each([
    ['the call fails', ACCESS, null],
    ['it answers an error', ACCESS, json({}, 500)],
    ['the reply has no list', ACCESS, json({ ok: true })],
    ['the reply is not JSON', ACCESS, new Response('<html>', { status: 200 })],
    ['there is no key', null, json(LISTED)],
  ])('cannot say when %s', async (_name, access, reply) => {
    expect(await createModelCatalogCheck(() => access, fakeFetch(reply))(CHOICE)).toBeNull();
  });

  it('never sends the key over plain http', async () => {
    const seen: Seen[] = [];
    const access = { apiKey: KEY, baseUrl: 'http://gateway.example.com/v1' };
    const check = createModelCatalogCheck(() => access, fakeFetch(json(LISTED), seen));
    expect(await check(CHOICE)).toBeNull();
    expect(seen).toEqual([]);
  });
});
