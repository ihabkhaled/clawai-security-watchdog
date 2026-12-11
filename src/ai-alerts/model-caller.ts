import { assertSafeRequestUrl, declaredHost } from '../shared/vendor/url-guard/index';

import type { ProviderAccess } from './ai-alerts.config';
import { AI_CALL_TIMEOUT_MS, AI_DEFAULT_BASE_URLS, type AiProvider } from './ai-alerts.constants';
import type { AiFailureCode, CallModel, ModelAnswer, ModelCall } from './ai-alerts.types';

export class ModelCallError extends Error {
  constructor(readonly code: AiFailureCode) {
    super(code);
    this.name = 'ModelCallError';
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function trimSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === '/') end -= 1;
  return url.slice(0, end);
}

/** Both providers are called on their OpenAI-compatible chat endpoint. */
export function chatBaseUrl(provider: AiProvider, configured: unknown): string {
  if (typeof configured !== 'string' || configured.trim() === '') {
    // eslint-disable-next-line security/detect-object-injection -- `provider` is from a closed list.
    return AI_DEFAULT_BASE_URLS[provider];
  }
  const base = trimSlashes(configured.trim());
  return provider === 'GEMINI' && !base.endsWith('/openai') ? `${base}/openai` : base;
}

/** The key travels only over https, to a whole URL that carries no credentials of its own. */
export function isSafeToSendKeyTo(base: string): boolean {
  if (!URL.canParse(base)) return false;
  const url = new URL(base);
  return url.protocol === 'https:' && url.username === '' && url.password === '';
}

function readAnswer(body: unknown): ModelAnswer {
  const choices = asRecord(body)['choices'];
  const first = asRecord(Array.isArray(choices) ? choices[0] : null);
  const content = asRecord(first['message'])['content'];
  return { content: typeof content === 'string' ? content : '' };
}

/** Gemini lists ids as `models/<name>`; its OpenAI surface takes the bare name. */
function providerModelId(call: ModelCall): string {
  return call.provider === 'GEMINI' ? call.model.replace(/^models\//u, '') : call.model;
}

/** One chat completion with the operator's own key. The key is never stored or logged. */
export function createModelCaller(
  accessFor: (provider: AiProvider) => ProviderAccess | null,
  fetcher: typeof fetch = fetch,
): CallModel {
  return async (call: ModelCall): Promise<ModelAnswer> => {
    const access = accessFor(call.provider);
    if (access === null) throw new ModelCallError('not-configured');
    const baseUrl = chatBaseUrl(call.provider, access.baseUrl);
    // Refused here, before anything is built that carries the key.
    if (!isSafeToSendKeyTo(baseUrl)) throw new ModelCallError('not-configured');
    let response: Response;
    try {
      const url = `${baseUrl}/chat/completions`;
      response = await fetcher(assertSafeRequestUrl(url, declaredHost(baseUrl)), {
        method: 'POST',
        redirect: 'error',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${access.apiKey}` },
        body: JSON.stringify({
          model: providerModelId(call),
          stream: false,
          ...(call.provider === 'OPENAI'
            ? { max_completion_tokens: call.maxTokens }
            : { max_tokens: call.maxTokens }),
          messages: [
            { role: 'system', content: call.system },
            { role: 'user', content: call.user },
          ],
        }),
        signal: AbortSignal.timeout(AI_CALL_TIMEOUT_MS),
      });
    } catch {
      throw new ModelCallError('model-unreachable');
    }
    if (!response.ok) throw new ModelCallError('model-refused');
    return readAnswer(await response.json().catch(() => null));
  };
}
