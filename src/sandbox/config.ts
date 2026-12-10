/** `WATCHDOG_PRODUCTION_HOST_FRAGMENTS`: comma-separated names that mean "this is real production". */
export function loadExtraProductionHostFragments(
  env: Record<string, string | undefined> = process.env,
): string[] {
  return (env['WATCHDOG_PRODUCTION_HOST_FRAGMENTS'] ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}
