export type Tone = 'danger' | 'warn' | 'info' | 'ok' | 'muted';

type Words = Readonly<Record<string, string>>;
type Tones = Readonly<Record<string, Tone>>;

export const DOMAIN_LABELS: Words = {
  log: 'Log',
  network: 'Network',
  nginx: 'Nginx',
  container: 'Containers',
  mcp: 'MCP',
  fail2ban: 'fail2ban bans',
  host: 'Host health',
  'db-postgres': 'Postgres',
  'db-redis': 'Redis',
  'db-mongo': 'Mongo',
  cert: 'Certificates',
  vuln: 'Vulnerabilities',
};

export const STATE_LABELS: Words = {
  active: 'Active',
  idle: 'Not receiving input',
  silenced: 'Silenced',
  unknown: 'Unknown',
};

export const STATE_TONES: Tones = { active: 'ok', idle: 'warn', silenced: 'danger' };

export const SEVERITY_LABELS: Words = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const SEVERITY_TONES: Tones = {
  low: 'info',
  medium: 'warn',
  high: 'warn',
  critical: 'danger',
};

export const VERDICT_LABELS: Words = {
  incident: 'Incident',
  attack: 'Attack',
  posture: 'Weak posture',
  operational: 'Operational',
  activity: 'Activity',
};

export const VERDICT_TONES: Tones = {
  incident: 'danger',
  attack: 'warn',
  posture: 'info',
  operational: 'muted',
  activity: 'muted',
};

export const OUTCOME_LABELS: Words = {
  'refused-at-edge': 'Refused at the edge',
  'rate-limited': 'Rate-limited',
  refused: 'Refused',
  'not-found': 'Not found',
  redirected: 'Redirected',
  served: 'Served',
  'server-error': 'Server error',
  unknown: 'Unknown outcome',
};

export const OUTCOME_MEANINGS: Words = {
  'refused-at-edge':
    'nginx refused it by policy. No service saw the request and nothing was returned.',
  'rate-limited': 'The request limit refused it. Nothing was returned.',
  refused: 'nginx or the application said no. Nothing was returned.',
  'not-found': 'It reached routing and there was nothing there.',
  redirected: 'It was sent somewhere else. A follow-up request, if any, is logged on its own line.',
  served: 'Content was returned. Check what it was.',
  'server-error': 'The request made something fail. A person should look at it.',
  unknown: 'The status could not be read. Treat it as needing review, not as safe.',
};

/** No-content outcomes are muted, never green: a refused request is not proof of safety. */
export function outcomeTone(outcome: string): Tone {
  if (outcome === 'served') return 'danger';
  if (outcome === 'server-error' || outcome === 'unknown') return 'warn';
  return Object.hasOwn(OUTCOME_LABELS, outcome) ? 'muted' : 'warn';
}

export const DELIVERY_LABELS: Words = {
  pending: 'Pending',
  emailed: 'Emailed',
  digesting: 'Waiting for digest',
  digested: 'Sent in digest',
  stored: 'Kept here, email is off',
  'email-failed': 'Email failed',
};

export const ACTION_OUTCOME_LABELS: Words = {
  SIMULATED: 'Simulated',
  SUCCEEDED: 'Succeeded',
  FAILED: 'Failed',
};

export const ACTION_SOURCE_LABELS: Words = {
  'auto-action': 'Automatic action',
  fail2ban: 'fail2ban',
  host: 'Host',
};

export const MATCH_PART_LABELS: Words = {
  path: 'in the path',
  query: 'in the query string',
  referer: 'in the referring page',
  userAgent: 'in the user agent',
};

export const ADDRESS_TAG_LABELS: Words = {
  'cloud-provider': 'Cloud provider',
  'known-scanner': 'Known scanner',
  'tor-exit': 'Tor exit node',
  'previously-banned': 'Banned before',
};
