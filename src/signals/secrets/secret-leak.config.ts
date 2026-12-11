import type { KnownSecrets } from './secret-shapes';

/** Shorter values are too likely to appear in ordinary text. */
const MIN_LITERAL_LENGTH = 16;

/** The secrets this service is started with. `WATCHDOG_JWT_SECRET` is the signing secret, set apart. */
const LITERAL_NAMES: readonly string[] = [
  'WATCHDOG_JWT_SECRET',
  'WATCHDOG_ADMIN_TOKEN',
  'WATCHDOG_SMTP_PASS',
  'WATCHDOG_MCP_FEED_TOKEN',
  'WATCHDOG_AUTH_ACTIVITY_TOKEN',
  'WATCHDOG_AI_GEMINI_API_KEY',
  'WATCHDOG_AI_OPENAI_API_KEY',
];

/** Read here, kept in memory, never written. */
export function loadKnownSecrets(env: NodeJS.ProcessEnv = process.env): KnownSecrets {
  const signing = env['WATCHDOG_JWT_SECRET']?.trim() ?? '';
  const literals = LITERAL_NAMES.map(
    // eslint-disable-next-line security/detect-object-injection -- the names are the list above.
    (name) => env[name]?.trim() ?? '',
  ).filter((value) => value.length >= MIN_LITERAL_LENGTH);
  return { signingSecret: signing === '' ? null : signing, literals };
}
