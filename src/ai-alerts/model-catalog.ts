import { assertSafeRequestUrl, declaredHost } from '../shared/vendor/url-guard/index';

import type { ProviderAccess } from './ai-alerts.config';
import { AI_CATALOG_TIMEOUT_MS, type AiProvider } from './ai-alerts.constants';
import type { IsModelOffered } from './ai-alerts.types';
import { bareModelId } from './ai-input';
import { chatBaseUrl, isSafeToSendKeyTo } from './model-caller';

function listedIds(body: unknown): string[] | null {
  const data = typeof body === 'object' && body !== null && 'data' in body ? body.data : null;
  if (!Array.isArray(data)) return null;
  return data.flatMap((entry: unknown) =>
    typeof entry === 'object' && entry !== null && 'id' in entry && typeof entry.id === 'string'
      ? [entry.id]
      : [],
  );
}

/**
 * Asks the provider (`GET /models`, with the operator's key) whether it offers this model now, so a
 * mistyped or made-up name is never saved.
 */
export function createModelCatalogCheck(
  accessFor: (provider: AiProvider) => ProviderAccess | null,
  fetcher: typeof fetch = fetch,
): IsModelOffered {
  return async ({ provider, model }) => {
    const access = accessFor(provider);
    if (access === null) return null;
    const baseUrl = chatBaseUrl(provider, access.baseUrl);
    if (!isSafeToSendKeyTo(baseUrl)) return null;
    try {
      const url = `${baseUrl}/models`;
      const response = await fetcher(assertSafeRequestUrl(url, declaredHost(baseUrl)), {
        method: 'GET',
        redirect: 'error',
        headers: { authorization: `Bearer ${access.apiKey}` },
        signal: AbortSignal.timeout(AI_CATALOG_TIMEOUT_MS),
      });
      const ids = listedIds(response.ok ? await response.json() : null);
      if (ids === null) return null;
      return ids.some((id) => bareModelId(id) === bareModelId(model));
    } catch {
      return null;
    }
  };
}
