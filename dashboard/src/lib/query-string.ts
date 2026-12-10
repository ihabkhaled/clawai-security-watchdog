export type QueryValue = string | number | readonly string[] | undefined;

/** Empty strings, empty lists and undefined are dropped; lists are comma-joined. */
export function buildQueryString(values: Readonly<Record<string, QueryValue>>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue;
    const text = typeof value === 'object' ? value.join(',') : String(value);
    if (text !== '') params.set(key, text);
  }
  return params.toString();
}
