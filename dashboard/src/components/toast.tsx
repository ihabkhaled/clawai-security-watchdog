import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

interface Toast {
  text: string;
  isError: boolean;
}

let current: Toast | null = null;
const listeners = new Set<() => void>();

function publish(toast: Toast | null): void {
  current = toast;
  for (const listener of listeners) listener();
}

export function showToast(text: string, isError = false): void {
  publish({ text, isError });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function ToastHost() {
  const toast = useSyncExternalStore(subscribe, () => current);
  useEffect(() => {
    if (toast === null) return undefined;
    const timer = window.setTimeout(() => publish(null), toast.isError ? 8000 : 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return (
    <div className="toast-host" aria-live="polite">
      {toast === null ? null : (
        <div className={toast.isError ? 'toast toast-error' : 'toast'}>{toast.text}</div>
      )}
    </div>
  );
}

/** Runs one change and says how it went. A number result is added to the success message. */
export function useAction(): {
  isPending: boolean;
  run: (change: () => Promise<unknown>, done: string, failed: string) => Promise<boolean>;
} {
  const [isPending, setPending] = useState(false);
  const run = useCallback(
    async (change: () => Promise<unknown>, done: string, failed: string): Promise<boolean> => {
      setPending(true);
      try {
        const result = await change();
        showToast(typeof result === 'number' ? `${done} ${result}` : done);
        return true;
      } catch (error) {
        const detail = error instanceof Error && error.message !== '' ? ` ${error.message}` : '';
        showToast(`${failed}${detail}`, true);
        return false;
      } finally {
        setPending(false);
      }
    },
    [],
  );
  return { isPending, run };
}
