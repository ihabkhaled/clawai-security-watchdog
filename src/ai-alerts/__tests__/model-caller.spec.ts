import { afterEach, describe, expect, it, vi } from 'vitest';

import { getProviderAccess, type ProviderAccess } from '../ai-alerts.config';
import { chatBaseUrl, createModelCaller } from '../model-caller';

const ACCESS: ProviderAccess = { apiKey: 'provider-key', baseUrl: '' };
const CALL = {
  provider: 'GEMINI' as const,
  model: 'gemini-3.1-flash-lite',
  system: 'system',
  user: 'user',
  maxTokens: 100,
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status });

function fakeFetch(
  replies: Response[],
  seen: { url: string; init: RequestInit }[] = [],
): typeof fetch {
  return (async (url: URL, init: RequestInit) => {
    seen.push({ url: String(url), init });
    const reply = replies.shift();
    if (reply === undefined) throw new Error('network down');
    return reply;
  }) as unknown as typeof fetch;
}

describe('createModelCaller', () => {
  it("calls the provider with the operator's key", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const call = createModelCaller(
      () => ACCESS,
      fakeFetch(
        [
          json({
            choices: [{ message: { content: 'hello' } }],
            usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 40 },
          }),
        ],
        seen,
      ),
    );
    // Thinking tokens (total minus prompt) are billed, so they are counted.
    expect(await call(CALL)).toEqual({ content: 'hello', inputTokens: 10, outputTokens: 30 });
    expect(seen[0]?.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    );
    expect(seen[0]?.init.headers).toMatchObject({ authorization: 'Bearer provider-key' });
    expect(seen[0]?.init.redirect).toBe('error');
  });

  it('calls nobody without a key', async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    await expect(createModelCaller(() => null, fakeFetch([], seen))(CALL)).rejects.toMatchObject({
      code: 'not-configured',
    });
    expect(seen).toEqual([]);
  });

  it.each([
    ['the provider is unreachable', [], 'model-unreachable'],
    ['the provider refuses', [json({}, 429)], 'model-refused'],
  ])('fails with a code when %s', async (_name, replies, code) => {
    await expect(createModelCaller(() => ACCESS, fakeFetch(replies))(CALL)).rejects.toMatchObject({
      code,
      message: code,
    });
  });

  it('adds the Gemini compatibility path and leaves OpenAI alone', () => {
    expect(chatBaseUrl('GEMINI', 'https://example.test/v1beta/')).toBe(
      'https://example.test/v1beta/openai',
    );
    expect(chatBaseUrl('OPENAI', '')).toBe('https://api.openai.com/v1');
  });
});

describe('getProviderAccess', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is null until a key is set for that provider', () => {
    vi.stubEnv('WATCHDOG_AI_GEMINI_API_KEY', '');
    vi.stubEnv('WATCHDOG_AI_OPENAI_API_KEY', 'a-key');
    vi.stubEnv('WATCHDOG_AI_OPENAI_BASE_URL', 'https://gateway.example.com/v1');
    expect(getProviderAccess('GEMINI')).toBeNull();
    expect(getProviderAccess('OPENAI')).toEqual({
      apiKey: 'a-key',
      baseUrl: 'https://gateway.example.com/v1',
    });
  });
});
