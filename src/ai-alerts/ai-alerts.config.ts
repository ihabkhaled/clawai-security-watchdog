import type { AiProvider } from './ai-alerts.constants';

export interface ProviderAccess {
  apiKey: string;
  /** An OpenAI-compatible base URL that replaces the provider's own; '' for the provider's. */
  baseUrl: string;
}

const ENV_NAMES: Readonly<Record<AiProvider, { key: string; url: string }>> = {
  GEMINI: { key: 'WATCHDOG_AI_GEMINI_API_KEY', url: 'WATCHDOG_AI_GEMINI_BASE_URL' },
  OPENAI: { key: 'WATCHDOG_AI_OPENAI_API_KEY', url: 'WATCHDOG_AI_OPENAI_BASE_URL' },
};

function read(name: string): string {
  // `name` is always one of the four literals above.
  // eslint-disable-next-line security/detect-object-injection
  return process.env[name]?.trim() ?? '';
}

/** The operator's own key for a provider. Null when there is none: that provider is not usable. */
export function getProviderAccess(provider: AiProvider): ProviderAccess | null {
  // eslint-disable-next-line security/detect-object-injection -- `provider` is from a closed list.
  const names = ENV_NAMES[provider];
  const apiKey = read(names.key);
  return apiKey === '' ? null : { apiKey, baseUrl: read(names.url) };
}
