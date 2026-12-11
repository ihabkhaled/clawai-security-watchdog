import { useEffect, useState } from 'react';
import { endSession, getToken, onSessionEnd, type SignOutReason } from './api/session';
import { ToastHost } from './components/toast';
import { Link, useLocation } from './lib/router';
import { Actions } from './pages/actions';
import { Address } from './pages/address';
import { Ai } from './pages/ai';
import { AlertDetailPage } from './pages/alert-detail';
import { Alerts } from './pages/alerts';
import { Blocks } from './pages/blocks';
import { AttackDashboard } from './pages/dashboard';
import { Events } from './pages/events';
import { Heartbeats } from './pages/heartbeats';
import { Insights } from './pages/insights';
import { OnCallPage } from './pages/on-call';
import { Overview } from './pages/overview';
import { PosturePage } from './pages/posture';
import { SignalsPage } from './pages/signals';
import { SignIn } from './pages/sign-in';
import { Suppressions } from './pages/suppressions';

const NAV = [
  ['/', 'Overview'],
  ['/on-call', 'On call'],
  ['/dashboard', 'Attack dashboard'],
  ['/alerts', 'Alerts'],
  ['/events', 'Events'],
  ['/heartbeats', 'Heartbeats'],
  ['/insights', 'Insights'],
  ['/signals', 'Signals'],
  ['/blocks', 'Blocks'],
  ['/posture', 'Posture'],
  ['/ai', 'AI analysis'],
  ['/actions', 'Actions'],
  ['/suppressions', 'Suppressions'],
] as const;

function decode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function Page({ path }: { path: string }) {
  const alert = /^\/alerts\/([^/]+)$/.exec(path)?.[1];
  if (alert !== undefined) return <AlertDetailPage key={alert} id={decode(alert)} />;
  const address = /^\/addresses\/([^/]+)$/.exec(path)?.[1];
  if (address !== undefined) return <Address key={address} address={decode(address)} />;
  switch (path) {
    case '/':
      return <Overview />;
    case '/dashboard':
      return <AttackDashboard />;
    case '/alerts':
      return <Alerts />;
    case '/events':
      return <Events />;
    case '/heartbeats':
      return <Heartbeats />;
    case '/insights':
      return <Insights />;
    case '/actions':
      return <Actions />;
    case '/suppressions':
      return <Suppressions />;
    case '/on-call':
      return <OnCallPage />;
    case '/signals':
      return <SignalsPage />;
    case '/blocks':
      return <Blocks />;
    case '/posture':
      return <PosturePage />;
    case '/ai':
      return <Ai />;
    default:
      return (
        <p>
          There is no page here. <Link to="/">Go to the overview</Link>
        </p>
      );
  }
}

export function App() {
  const { path } = useLocation();
  const [signedIn, setSignedIn] = useState(() => getToken() !== null);
  const [reason, setReason] = useState<SignOutReason | null>(null);

  useEffect(
    () =>
      onSessionEnd((why) => {
        setReason(why);
        setSignedIn(false);
      }),
    [],
  );

  if (!signedIn) {
    return (
      <SignIn
        reason={reason}
        onSignedIn={() => {
          setReason(null);
          setSignedIn(true);
        }}
      />
    );
  }
  return (
    <>
      <header className="header">
        <div className="header-top">
          <h1>Security Watchdog</h1>
          <button type="button" onClick={() => endSession('signed-out')}>
            Sign out
          </button>
        </div>
        <nav aria-label="Sections" className="nav">
          {NAV.map(([to, label]) => {
            const active = to === '/' ? path === '/' : path.startsWith(to);
            return (
              <Link key={to} to={to} aria-current={active ? 'page' : undefined}>
                {label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="main">
        <Page path={path} />
      </main>
      <ToastHost />
    </>
  );
}
