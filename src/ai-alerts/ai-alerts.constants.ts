/** AI analysis of alerts. Off until an admin turns it on; it only ever writes text. */
export const AI_PROVIDERS = ['GEMINI', 'OPENAI'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_DEFAULT_PROVIDER: AiProvider = 'GEMINI';
export const AI_DEFAULT_MODEL = 'gemini-3.1-flash-lite';
/** Starts with a letter, digit or `@`; then also `/` and `:`, which gateways use. */
export const AI_MODEL_ID_PATTERN = /^[A-Za-z0-9@][A-Za-z0-9._:/@-]{0,127}$/u;

/**
 * The limit on model calls, which spend your provider key. Fixed in code on purpose: no API,
 * setting or environment variable raises it.
 */
export const AI_MAX_CALLS_PER_MINUTE = 3;
export const AI_MAX_CALLS_PER_HOUR = 30;

/** Includes the hidden thinking tokens some models bill as output. */
export const AI_MAX_OUTPUT_TOKENS = 4_096;
export const AI_AUTO_TICK_MS = 60_000;
export const AI_AUTO_PER_TICK = 3;
export const AI_CALL_TIMEOUT_MS = 45_000;
/** The longest saving a setting waits for the provider's model list. */
export const AI_CATALOG_TIMEOUT_MS = 5_000;
export const AI_MAX_REPLY_BYTES = 64 * 1024;
export const AI_RECENT_ANALYSES = 50;

/** The longest an immediate alert email waits for its explanation before it leaves without one. */
export const AI_EMAIL_WAIT_MS = 10_000;
/** After one wait ran out, later emails do not wait this long: a slow model must not queue alerts. */
export const AI_EMAIL_PAUSE_MS = 5 * 60_000;
/** The longest a message waits to read a stored explanation. */
export const AI_EMAIL_READ_TIMEOUT_MS = 2_000;

export const AI_FIELD_MAX = 300;
export const AI_EXPLANATION_MAX = 1_200;
export const AI_STEP_MAX = 300;
export const AI_MAX_STEPS = 5;

export const AI_SETTINGS_COLLECTION = 'watchdog_ai_settings';
export const AI_SETTINGS_ID = 'alert-analysis';
export const AI_USAGE_COLLECTION = 'watchdog_ai_usage';
/** The one document in the usage collection that holds the start times of the latest calls. */
export const AI_THROTTLE_ID = 'model-calls';
export const AI_ANALYSES_COLLECTION = 'watchdog_ai_analyses';

export const AI_DEFAULT_BASE_URLS: Record<AiProvider, string> = {
  GEMINI: 'https://generativelanguage.googleapis.com/v1beta/openai',
  OPENAI: 'https://api.openai.com/v1',
};
