/**
 * The admin token. It lives in sessionStorage only (gone when the tab closes), is never put in a
 * URL and never logged.
 */
const KEY = 'watchdog.adminToken';

export type SignOutReason = 'signed-out' | 'refused' | 'not-configured';

type Listener = (reason: SignOutReason) => void;

const listeners = new Set<Listener>();

export function getToken(): string | null {
  return window.sessionStorage.getItem(KEY);
}

export function setToken(token: string): void {
  window.sessionStorage.setItem(KEY, token);
}

export function endSession(reason: SignOutReason): void {
  window.sessionStorage.removeItem(KEY);
  for (const listener of listeners) listener(reason);
}

export function onSessionEnd(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
