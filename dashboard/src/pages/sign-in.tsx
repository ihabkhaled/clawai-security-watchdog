import { useState, type FormEvent } from 'react';
import { ApiError, isNotConfigured, send } from '../api/client';
import { setToken, type SignOutReason } from '../api/session';

const NOT_CONFIGURED =
  'The admin API is not switched on. Set WATCHDOG_ADMIN_TOKEN (at least 32 characters) on the watchdog service, restart it, then try again. The service log says why it refused.';
const REFUSED = 'The token was refused. Check it and paste it again.';

function explain(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Sign in failed.';
  if (error.status === 401 || error.status === 403) return REFUSED;
  if (isNotConfigured(error)) return NOT_CONFIGURED;
  if (error.status === 503) return 'The session check is unavailable. Try again in a moment.';
  if (error.status === 0 || error.status === 502 || error.status === 504) {
    return 'The watchdog service could not be reached.';
  }
  return `Sign in failed (${error.status}).`;
}

function initialMessage(reason: SignOutReason | null): string {
  if (reason === 'refused') return REFUSED;
  return reason === 'not-configured' ? NOT_CONFIGURED : '';
}

export function SignIn({
  reason,
  onSignedIn,
}: {
  reason: SignOutReason | null;
  onSignedIn: () => void;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(initialMessage(reason));
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const token = value.trim();
    // A header can only carry printable ASCII.
    if (!/^[\x21-\x7e]+$/.test(token)) {
      setMessage('A token has no spaces or special characters.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await send('/heartbeats', token);
      setToken(token);
      onSignedIn();
    } catch (error) {
      setMessage(explain(error));
      setBusy(false);
    }
  };
  return (
    <main className="sign-in">
      <form className="card" onSubmit={(event) => void submit(event)}>
        <h1>Security Watchdog</h1>
        <p className="muted">
          Paste the admin token. It is kept in this tab only and forgotten when you close it.
        </p>
        <label className="stack">
          Admin token
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            required
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        </label>
        {message === '' ? null : (
          <p role="alert" className="notice notice-danger">
            {message}
          </p>
        )}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
