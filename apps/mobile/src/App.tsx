import { Capacitor } from '@capacitor/core';
import {
  firstGate,
  isEmbeddedBrowser,
  isPublicMobileRoute,
  isSignedInEscapeRoute,
} from '@sadhana/shared';
import { Suspense, lazy, useEffect } from 'react';
import './styles/tokens.css';
import './styles/mobile.css';
import { useAppRuntimeConfig, useSession } from './data/hooks';
import { consumePendingPushRoute, pushOpenedEventName } from './notifications/pushRegistration';
import { AppShell } from './ui/AppShell';
import { StatePanel } from './ui/StatePanel';
import { useLocationPath } from './ui/navigation';
import { useTheme } from './ui/theme';

const SignInScreen = lazy(() => import('./screens/SignInScreen').then((m) => ({ default: m.SignInScreen })));
const HomeScreen = lazy(() => import('./screens/HomeScreen').then((m) => ({ default: m.HomeScreen })));
const TodayScreen = lazy(() => import('./screens/TodayScreen').then((m) => ({ default: m.TodayScreen })));
const ProgressScreen = lazy(() => import('./screens/ProgressScreen').then((m) => ({ default: m.ProgressScreen })));
const CalendarScreen = lazy(() => import('./screens/CalendarScreen').then((m) => ({ default: m.CalendarScreen })));
const CenterScoresScreen = lazy(() => import('./screens/CenterScoresScreen').then((m) => ({ default: m.CenterScoresScreen })));
const SettingsScreen = lazy(() => import('./screens/SettingsAndDeletionScreens').then((m) => ({ default: m.SettingsScreen })));
const DeleteAccountScreen = lazy(() => import('./screens/SettingsAndDeletionScreens').then((m) => ({ default: m.DeleteAccountScreen })));
const PublicDeleteInfoScreen = lazy(() => import('./screens/PublicDeleteInfoScreen').then((m) => ({ default: m.PublicDeleteInfoScreen })));
const GateScreen = lazy(() => import('./screens/GateScreens').then((m) => ({ default: m.GateScreen })));
const AnnouncementScreen = lazy(() => import('./screens/GateScreens').then((m) => ({ default: m.AnnouncementScreen })));
const PrivacyPage = lazy(() => import('./screens/GateScreens').then((m) => ({ default: m.PrivacyPage })));
const EmbeddedBrowserScreen = lazy(() => import('./screens/GateScreens').then((m) => ({ default: m.EmbeddedBrowserScreen })));
const AuthCallbackScreen = lazy(() => import('./screens/AuthTokenScreens').then((m) => ({ default: m.AuthCallbackScreen })));
const AuthConfirmScreen = lazy(() => import('./screens/AuthTokenScreens').then((m) => ({ default: m.AuthConfirmScreen })));
const ResetPasswordScreen = lazy(() => import('./screens/AuthTokenScreens').then((m) => ({ default: m.ResetPasswordScreen })));
const MinVersionScreen = lazy(() => import('./screens/AuthTokenScreens').then((m) => ({ default: m.MinVersionScreen })));

function LoadingFallback({ maintenanceMessage }: { maintenanceMessage: string | null }) {
  return (
    <AppShell title="Sadhana" singleColumn maintenanceMessage={maintenanceMessage} mainTestId="state-loading">
      <StatePanel
        kind="loading"
        title="Loading Sadhana…"
        message="Preparing screen…"
      />
    </AppShell>
  );
}

function extractPostId(pathname: string, search: string): string | null {
  const fromQuery = new URLSearchParams(search).get('postId');
  if (fromQuery) return fromQuery;
  if (pathname.startsWith('/announcements/')) {
    const tail = pathname.slice('/announcements/'.length).split('/')[0]?.trim();
    return tail || null;
  }
  return null;
}

export function App() {
  useTheme();
  const session = useSession();
  const runtimeConfig = useAppRuntimeConfig();
  const { pathname, search, navigate } = useLocationPath();

  const maintenanceMessage = runtimeConfig.data?.maintenanceMessage || null;
  const pauseSignup = runtimeConfig.data?.pauseSignup ?? false;
  const pauseAnnouncements = runtimeConfig.data?.pauseAnnouncements ?? false;

  useEffect(() => {
    try {
      const code = session.data?.supportCode;
      if (code) {
        sessionStorage.setItem('sadhana.support-code', code);
      } else {
        sessionStorage.removeItem('sadhana.support-code');
      }
    } catch {
      // Ignore storage access failures cleanly.
    }
  }, [session.data?.supportCode]);

  useEffect(() => {
    const pending = consumePendingPushRoute();
    if (pending) {
      navigate(pending);
    }
    const onPushOpened = (event: Event) => {
      const detail = (event as CustomEvent<{ route?: string }>).detail;
      if (detail?.route) navigate(detail.route);
    };
    window.addEventListener(pushOpenedEventName, onPushOpened);
    return () => window.removeEventListener(pushOpenedEventName, onPushOpened);
  }, [navigate]);

  // Minimum Android version gate (F-h2 / TOP-UP G) — legal pages remain accessible.
  if (
    runtimeConfig.data?.updateRequired &&
    pathname !== '/privacy' &&
    pathname !== '/terms' &&
    pathname !== '/delete-account-request'
  ) {
    return (
      <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
        <MinVersionScreen
          minAndroidVersion={runtimeConfig.data.minAndroidVersion}
          apkDownloadUrl={runtimeConfig.data.apkDownloadUrl}
          maintenanceMessage={maintenanceMessage}
        />
      </Suspense>
    );
  }

  // Strict F-07 + TOP-UP D public routes ONLY bypass session auth.
  if (isPublicMobileRoute(pathname)) {
    return (
      <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
        {pathname === '/privacy' ? (
          <PrivacyPage maintenanceMessage={maintenanceMessage} />
        ) : pathname === '/terms' ? (
          <PrivacyPage terms maintenanceMessage={maintenanceMessage} />
        ) : pathname === '/delete-account-request' ? (
          <PublicDeleteInfoScreen maintenanceMessage={maintenanceMessage} />
        ) : pathname === '/auth/callback' ? (
          <AuthCallbackScreen maintenanceMessage={maintenanceMessage} />
        ) : pathname === '/auth/confirm' ? (
          <AuthConfirmScreen maintenanceMessage={maintenanceMessage} />
        ) : pathname === '/reset-password' ? (
          <ResetPasswordScreen maintenanceMessage={maintenanceMessage} />
        ) : pathname === '/forgot-password' ? (
          <SignInScreen initialMode="reset" pauseSignup={pauseSignup} maintenanceMessage={maintenanceMessage} />
        ) : pathname === '/sign-up' ? (
          <SignInScreen initialMode="invited" pauseSignup={pauseSignup} maintenanceMessage={maintenanceMessage} />
        ) : (
          <SignInScreen pauseSignup={pauseSignup} maintenanceMessage={maintenanceMessage} />
        )}
      </Suspense>
    );
  }

  if (!Capacitor.isNativePlatform() && isEmbeddedBrowser(navigator.userAgent)) {
    return (
      <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
        <EmbeddedBrowserScreen />
      </Suspense>
    );
  }

  if (session.status === 'loading') {
    return (
      <AppShell title="Sadhana" singleColumn maintenanceMessage={maintenanceMessage} mainTestId="state-loading">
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
      <AppShell title="Sadhana" singleColumn maintenanceMessage={maintenanceMessage} mainTestId="state-error">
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
          <button type="button" className="btn btn--secondary" onClick={() => navigate('/delete-account-request')}>
            Account deletion
          </button>
        </div>
      </AppShell>
    );
  }

  if (session.status === 'offline') {
    if (session.data?.sessionWasPreviouslyEstablished) {
      if (isSignedInEscapeRoute(pathname)) {
        return (
          <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
            {pathname === '/delete-account' || pathname === '/settings/delete-account' ? (
              <DeleteAccountScreen maintenanceMessage={maintenanceMessage} />
            ) : (
              <SettingsScreen maintenanceMessage={maintenanceMessage} />
            )}
          </Suspense>
        );
      }
      const offlineGate = firstGate(session.data);
      if (offlineGate !== 'today' && offlineGate !== 'sign-in') {
        return (
          <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
            <GateScreen gate={offlineGate} maintenanceMessage={maintenanceMessage} />
          </Suspense>
        );
      }
      return (
        <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
          {pathname === '/card' ? (
            <TodayScreen maintenanceMessage={maintenanceMessage} />
          ) : pathname === '/progress' ? (
            <ProgressScreen maintenanceMessage={maintenanceMessage} />
          ) : pathname === '/calendar' ? (
            <CalendarScreen maintenanceMessage={maintenanceMessage} />
          ) : pathname === '/center-scores' ? (
            <CenterScoresScreen maintenanceMessage={maintenanceMessage} />
          ) : pathname === '/announcements' || pathname.startsWith('/announcements/') ? (
            <AnnouncementScreen
              postId={extractPostId(pathname, search)}
              pauseAnnouncements={pauseAnnouncements}
              maintenanceMessage={maintenanceMessage}
            />
          ) : pathname === '/settings/history' ? (
            <SettingsScreen subRoute="history" maintenanceMessage={maintenanceMessage} />
          ) : pathname === '/settings/permissions' ? (
            <SettingsScreen subRoute="permissions" maintenanceMessage={maintenanceMessage} />
          ) : pathname === '/settings' || pathname.startsWith('/settings/') ? (
            <SettingsScreen maintenanceMessage={maintenanceMessage} />
          ) : (
            <HomeScreen maintenanceMessage={maintenanceMessage} />
          )}
        </Suspense>
      );
    }
    return (
      <AppShell title="Sadhana" isOffline singleColumn maintenanceMessage={maintenanceMessage} mainTestId="state-offline">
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
  // Sign in -> Consent -> Profile -> Guardian -> Pending/Blocked -> Reminders -> Today
  const gate = firstGate(session.data!);
  if (gate === 'sign-in') {
    return (
      <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
        <SignInScreen pauseSignup={pauseSignup} maintenanceMessage={maintenanceMessage} />
      </Suspense>
    );
  }

  // Any signed-in user (even pending/suspended/blocked) can access Account Deletion & Sign Out.
  if (isSignedInEscapeRoute(pathname)) {
    return (
      <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
        {pathname === '/delete-account' || pathname === '/settings/delete-account' ? (
          <DeleteAccountScreen maintenanceMessage={maintenanceMessage} />
        ) : (
          <SettingsScreen maintenanceMessage={maintenanceMessage} />
        )}
      </Suspense>
    );
  }

  if (gate !== 'today') {
    return (
      <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
        <GateScreen gate={gate} maintenanceMessage={maintenanceMessage} />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<LoadingFallback maintenanceMessage={maintenanceMessage} />}>
      {pathname === '/card' ? (
        <TodayScreen maintenanceMessage={maintenanceMessage} />
      ) : pathname === '/progress' ? (
        <ProgressScreen maintenanceMessage={maintenanceMessage} />
      ) : pathname === '/calendar' ? (
        <CalendarScreen maintenanceMessage={maintenanceMessage} />
      ) : pathname === '/center-scores' ? (
        <CenterScoresScreen maintenanceMessage={maintenanceMessage} />
      ) : pathname === '/announcements' || pathname.startsWith('/announcements/') ? (
        <AnnouncementScreen
          postId={extractPostId(pathname, search)}
          pauseAnnouncements={pauseAnnouncements}
          maintenanceMessage={maintenanceMessage}
        />
      ) : pathname === '/settings/history' ? (
        <SettingsScreen subRoute="history" maintenanceMessage={maintenanceMessage} />
      ) : pathname === '/settings/permissions' ? (
        <SettingsScreen subRoute="permissions" maintenanceMessage={maintenanceMessage} />
      ) : pathname === '/settings' || pathname.startsWith('/settings/') ? (
        <SettingsScreen maintenanceMessage={maintenanceMessage} />
      ) : (
        <HomeScreen maintenanceMessage={maintenanceMessage} />
      )}
    </Suspense>
  );
}
