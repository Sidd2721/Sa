import { firstGate, isEmbeddedBrowser } from '@sadhana/shared';
import { Capacitor } from '@capacitor/core';
import './styles/tokens.css';
import './styles/mobile.css';
import { useSession } from './data/hooks';
import { CalendarScreen } from './screens/CalendarScreen';
import { CenterScoresScreen } from './screens/CenterScoresScreen';
import {
  AnnouncementScreen,
  DeleteAccountScreen,
  EmbeddedBrowserScreen,
  GateScreen,
  PrivacyPage,
  SettingsScreen,
  TodayScreen,
} from './screens/GateScreens';
import { HomeScreen } from './screens/HomeScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { SignInScreen } from './screens/SignInScreen';
import { SyllabusScreen } from './screens/SyllabusScreen';
import { AppShell } from './ui/AppShell';
import { StatePanel } from './ui/StatePanel';
import { useLocationPath } from './ui/navigation';
import { useTheme } from './ui/theme';

export function App() {
  useTheme();
  const session = useSession();
  const { pathname, search, navigate } = useLocationPath();

  // Public routes accessible regardless of authentication state
  if (pathname === '/privacy') return <PrivacyPage />;
  if (pathname === '/terms') return <PrivacyPage terms />;
  if (pathname === '/announcements') {
    return <AnnouncementScreen postId={new URLSearchParams(search).get('postId')} />;
  }
  if (pathname === '/syllabus') return <SyllabusScreen />;
  if (pathname === '/delete-account' || pathname === '/settings/delete-account') {
    return <DeleteAccountScreen />;
  }
  if (pathname === '/settings/history') return <SettingsScreen subRoute="history" />;
  if (pathname === '/settings/permissions') return <SettingsScreen subRoute="permissions" />;
  if (pathname === '/settings' || pathname.startsWith('/settings/')) return <SettingsScreen />;

  if (!Capacitor.isNativePlatform() && isEmbeddedBrowser(navigator.userAgent)) {
    return <EmbeddedBrowserScreen />;
  }

  if (session.status === 'loading') {
    return (
      <AppShell title="Sadhana" singleColumn mainTestId="state-loading">
        <StatePanel
          kind="loading"
          title="Loading Sadhana…"
          message="Checking your session and account status."
        />
      </AppShell>
    );
  }

  if (session.status === 'error') {
    return (
      <AppShell title="Sadhana" singleColumn mainTestId="state-error">
        <StatePanel
          kind="error"
          title="Unable to start session"
          message={session.error ?? 'Something went wrong while loading your account.'}
          onRetry={session.retry}
        />
        <div className="row-wrap">
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/privacy')}>
            Privacy Policy
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/terms')}>
            Terms of Use
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/settings')}>
            Settings
          </button>
        </div>
      </AppShell>
    );
  }

  if (session.status === 'offline') {
    if (session.data?.sessionWasPreviouslyEstablished) {
      if (pathname === '/card') return <TodayScreen />;
      if (pathname === '/progress') return <ProgressScreen />;
      if (pathname === '/calendar') return <CalendarScreen />;
      if (pathname === '/center-scores') return <CenterScoresScreen />;
      return (
        <>
          <div className="banner banner--offline" data-testid="state-offline" role="status" style={{ margin: '8px auto 0', maxWidth: '34rem' }}>
            <strong>Offline</strong>
            <p>Your existing session remains available on this phone.</p>
          </div>
          <HomeScreen />
        </>
      );
    }
    return (
      <AppShell title="Sadhana" isOffline singleColumn mainTestId="state-offline">
        <StatePanel
          kind="offline"
          title="Offline"
          message="Offline. Your existing session remains available."
          onRetry={session.retry}
        />
      </AppShell>
    );
  }

  // Exact consumer gate order preserved:
  // Sign in -> Consent -> Profile -> Guardian -> Pending/Blocked -> Reminder explanation -> Today
  const gate = firstGate(session.data!);
  if (gate === 'sign-in') return <SignInScreen />;
  if (gate !== 'today') return <GateScreen gate={gate} />;

  if (pathname === '/card') return <TodayScreen />;
  if (pathname === '/progress') return <ProgressScreen />;
  if (pathname === '/calendar') return <CalendarScreen />;
  if (pathname === '/center-scores') return <CenterScoresScreen />;
  return <HomeScreen />;
}
