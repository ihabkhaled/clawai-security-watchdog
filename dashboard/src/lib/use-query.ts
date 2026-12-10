import { useCallback, useEffect, useRef, useState } from 'react';

export interface QueryState<T> {
  data: T | null;
  error: Error | null;
  reload: () => void;
}

interface Result<T> {
  key: string;
  data: T | null;
  error: Error | null;
}

/**
 * Loads `fetcher` whenever `key` changes and, with `pollMs`, again on a timer while the tab is
 * visible. A failed refresh shows the error, never old numbers. With `keepPrevious` the last rows
 * stay on screen while the next page or filter loads.
 */
export function useQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: { pollMs?: number; keepPrevious?: boolean } = {},
): QueryState<T> {
  const { pollMs, keepPrevious = false } = options;
  const [result, setResult] = useState<Result<T> | null>(null);
  const [round, setRound] = useState(0);
  const latest = useRef(fetcher);
  latest.current = fetcher;

  useEffect(() => {
    let alive = true;
    let running = false;
    const load = async (): Promise<void> => {
      if (running) return;
      running = true;
      try {
        const data = await latest.current();
        if (alive) setResult({ key, data, error: null });
      } catch (error) {
        const failure = error instanceof Error ? error : new Error(String(error));
        if (alive) setResult({ key, data: null, error: failure });
      } finally {
        running = false;
      }
    };
    void load();
    const timer =
      pollMs === undefined
        ? null
        : window.setInterval(() => {
            if (!document.hidden) void load();
          }, pollMs);
    return () => {
      alive = false;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [key, round, pollMs]);

  const reload = useCallback(() => setRound((value) => value + 1), []);
  const current = result !== null && (result.key === key || keepPrevious) ? result : null;
  return { data: current?.data ?? null, error: current?.error ?? null, reload };
}
