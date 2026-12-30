import './styles/tokens.css';
import './styles/admin.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { indiaDate } from '@sadhana/shared';
import { canUseDashboard, STAFF_IDLE_MS, staffSessionExpired } from './auth/idleGuard';
import { dashboardAccess, type DashboardSession } from './auth/roleGuard';
import { AdminSignIn } from './screens/AdminSignIn';
import { DashboardScreen } from './screens/DashboardScreen';
import { ThemeToggle } from './ui/ThemeToggle';
import { isTestOnlyPreviewAllowed } from './ui/adminData';
import {
  completeStaffOAuthCallback,
  getCurrentStaffContext,
  getSupabaseClient,
  isStaffOAuthCallbackUrl,
  restoreStaffSession,
  signOutStaff,
  type RestoredStaffSession,
} from './auth/client';

type AuthState = {
  checking: boolean;
  signedIn: boolean;
  aal: 'aal1' | 'aal2';
  role: 'devotee' | 'in_charge' | 'admin';
  centerId: string | null;
  active: boolean;
  accessUntil: string | null;
  forbiddenReason: string | null;
};

export function App() {
  const previewAllowed = useMemo(() => isTestOnlyPreviewAllowed(), []);
  const [auth, setAuth] = useState<AuthState>(() => ({
    checking: !previewAllowed,
    signedIn: previewAllowed,
    aal: previewAllowed ? 'aal2' : 'aal1',
    role: previewAllowed ? 'admin' : 'devotee',
    centerId: null,
    active: true,
    accessUntil: null,
    forbiddenReason: null,
  }));
  const [staffEmail, setStaffEmail] = useState<string | null>(() => (previewAllowed ? 'Staff preview' : null));
  const [callbackError, setCallbackError] = useState<string | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const [now, setNow] = useState(() => Date.now());

  const applyRestoredSession = useCallback((restored: RestoredStaffSession) => {
    if (restored.kind === 'signed_out') {
      setStaffEmail(null);
      setAuth({
        checking: false,
        signedIn: false,
        aal: 'aal1',
        role: 'devotee',
        centerId: null,
        active: true,
        accessUntil: null,
        forbiddenReason: null,
      });
    } else if (restored.kind === 'totp_required') {
      setStaffEmail(restored.email);
      setAuth({
        checking: false,
        signedIn: true,
        aal: 'aal1',
        role: 'in_charge',
        centerId: null,
        active: true,
        accessUntil: null,
        forbiddenReason: null,
      });
    } else if (restored.kind === 'forbidden') {
      setStaffEmail(restored.email);
      setAuth({
        checking: false,
        signedIn: true,
        aal: 'aal2',
        role: 'devotee',
        centerId: null,
        active: false,
        accessUntil: null,
        forbiddenReason: restored.reason,
      });
    } else {
      lastActivityRef.current = Date.now();
      setStaffEmail(restored.email);
      setAuth({
        checking: false,
        signedIn: true,
        aal: 'aal2',
        role: restored.context.role,
        centerId: restored.context.center_id,
        active: true,
        accessUntil: null,
        forbiddenReason: null,
      });
    }
  }, []);

  useEffect(() => {
    if (previewAllowed) return undefined;
    let mounted = true;
    const isCallback = typeof window !== 'undefined'
      && isStaffOAuthCallbackUrl(window.location.pathname, window.location.search, window.location.hash);

    const bootstrap = async () => {
      if (isCallback) {
        const result = await completeStaffOAuthCallback(window.location.search, window.location.hash);
        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', '/');
        }
        if (!mounted) return;
        if (result.status === 'error') {
          setCallbackError(result.message);
          applyRestoredSession({ kind: 'signed_out' });
          return;
        }
        setCallbackError(null);
        applyRestoredSession(result.session);
        return;
      }

      const restored = await restoreStaffSession();
      if (!mounted) return;
      applyRestoredSession(restored);
    };

    void bootstrap();

    const client = getSupabaseClient();
    const { data: listener } = client
      ? client.auth.onAuthStateChange((event) => {
          if (!mounted) return;
          if (event === 'SIGNED_OUT') {
            applyRestoredSession({ kind: 'signed_out' });
            return;
          }
          if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'MFA_CHALLENGE_VERIFIED') {
            void restoreStaffSession().then((restored) => {
              if (mounted) applyRestoredSession(restored);
            });
          }
        })
      : { data: { subscription: { unsubscribe: () => undefined } } };

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [previewAllowed, applyRestoredSession]);

  useEffect(() => {
    if (!auth.signedIn) return undefined;
    const touch = () => {
      lastActivityRef.current = Date.now();
    };
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    window.addEventListener('pointerdown', touch);
    window.addEventListener('keydown', touch);
    window.addEventListener('focus', touch);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', touch);
      window.removeEventListener('focus', touch);
    };
  }, [auth.signedIn]);

  if (auth.checking) {
    return (
      <main className="auth-shell" data-testid="screen-auth-loading">
        <div className="auth-card stack">
          <h1>Sadhana Staff Dashboard</h1>
          <p className="muted">Checking your staff session…</p>
        </div>
      </main>
    );
  }

  const idleMinutes = auth.signedIn ? Math.floor((now - lastActivityRef.current) / 60_000) : 0;
  const session: DashboardSession = {
    signedIn: auth.signedIn,
    aal: auth.aal,
    role: auth.role,
    idleMinutes: staffSessionExpired(lastActivityRef.current, now) ? Math.ceil(STAFF_IDLE_MS / 60_000) : idleMinutes,
  };

  let gate = dashboardAccess(session);
  if (gate === 'dashboard') {
    const today = indiaDate(new Date(now));
    const allowed = canUseDashboard({
      role: auth.role === 'devotee' ? null : auth.role,
      aal: auth.aal,
      active: auth.active,
      accessUntil: auth.accessUntil,
      today,
    });
    if (!allowed) gate = 'forbidden';
  }

  const signOut = () => {
    lastActivityRef.current = Date.now();
    setCallbackError(null);
    void signOutStaff();
    setStaffEmail(null);
    setAuth({
      checking: false,
      signedIn: false,
      aal: 'aal1',
      role: 'devotee',
      centerId: null,
      active: true,
      accessUntil: null,
      forbiddenReason: null,
    });
  };

  const completeStaffSignIn = (email?: string) => {
    lastActivityRef.current = Date.now();
    setCallbackError(null);
    if (email) setStaffEmail(email);
    void getCurrentStaffContext().then((context) => {
      setAuth({
        checking: false,
        signedIn: true,
        aal: 'aal2',
        role: context.role,
        centerId: context.center_id,
        active: true,
        accessUntil: null,
        forbiddenReason: null,
      });
    }).catch((cause) => {
      setAuth({
        checking: false,
        signedIn: true,
        aal: 'aal2',
        role: 'devotee',
        centerId: null,
        active: false,
        accessUntil: null,
        forbiddenReason: cause instanceof Error ? cause.message : 'Staff role is required.',
      });
    });
  };

  return (
    <div data-testid="dashboard-state">
      {gate === 'sign-in' && (
        <AdminSignIn
          initialError={callbackError}
          onClearError={() => setCallbackError(null)}
          onAuthenticated={completeStaffSignIn}
        />
      )}

      {gate === 'totp' && (
        <AdminSignIn
          initialStep="totp-enrollment"
          initialEmail={staffEmail ?? ''}
          initialError={callbackError}
          onClearError={() => setCallbackError(null)}
          onAuthenticated={completeStaffSignIn}
        />
      )}

      {gate === 'idle-timeout' && (
        <main className="auth-shell" data-testid="screen-idle-timeout">
          <div className="auth-card stack">
            <div className="auth-header">
              <h1>Session timed out</h1>
              <ThemeToggle />
            </div>
            <p>For staff security, dashboard sessions expire after 30 minutes of inactivity. Please sign in again with your authenticator code.</p>
            <button type="button" className="btn-primary" data-testid="idle-sign-in-again" onClick={signOut}>
              Sign in again
            </button>
          </div>
        </main>
      )}

      {gate === 'forbidden' && (
        <main className="auth-shell" data-testid="screen-forbidden">
          <div className="auth-card stack">
            <div className="auth-header">
              <h1>Access unavailable</h1>
              <ThemeToggle />
            </div>
            <p>
              Staff dashboard access requires an active admin or center in-charge account within your allowed access dates and verified two-factor authentication.
            </p>
            {staffEmail && (
              <p className="muted" data-testid="forbidden-account-email">
                Signed in as: <span className="mono">{staffEmail}</span>
              </p>
            )}
            {auth.forbiddenReason && <p className="muted" data-testid="forbidden-reason">{auth.forbiddenReason}</p>}
            <button type="button" className="btn-primary" data-testid="forbidden-sign-out" onClick={signOut}>
              Sign out &amp; switch Google account
            </button>
          </div>
        </main>
      )}

      {gate === 'dashboard' && (
        <DashboardScreen
          staffRole={auth.role === 'in_charge' ? 'in_charge' : 'admin'}
          staffCenterId={auth.centerId}
          staffEmail={staffEmail}
          onSignOut={signOut}
        />
      )}
    </div>
  );
}
