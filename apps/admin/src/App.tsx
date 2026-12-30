import './styles/tokens.css';
import './styles/admin.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { indiaDate } from '@sadhana/shared';
import { canUseDashboard, STAFF_IDLE_MS, staffSessionExpired } from './auth/idleGuard';
import { dashboardAccess, type DashboardSession } from './auth/roleGuard';
import { AdminSignIn } from './screens/AdminSignIn';
import { DashboardScreen } from './screens/DashboardScreen';
import { ThemeToggle } from './ui/ThemeToggle';
import { isTestOnlyPreviewAllowed } from './ui/adminData';
import { getCurrentStaffContext, signOutStaff } from './auth/client';

type AuthState = {
  signedIn: boolean;
  aal: 'aal1' | 'aal2';
  role: 'devotee' | 'in_charge' | 'admin';
  active: boolean;
  accessUntil: string | null;
};

export function App() {
  const previewAllowed = useMemo(() => isTestOnlyPreviewAllowed(), []);
  const [auth, setAuth] = useState<AuthState>(() => ({
    signedIn: previewAllowed,
    aal: previewAllowed ? 'aal2' : 'aal1',
    role: previewAllowed ? 'admin' : 'devotee',
    active: true,
    accessUntil: null,
  }));
  const [staffEmail, setStaffEmail] = useState<string | null>(() => (previewAllowed ? 'admin1@test.invalid' : null));
  const lastActivityRef = useRef<number>(Date.now());
  const [now, setNow] = useState(() => Date.now());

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
    void signOutStaff();
    setStaffEmail(null);
    setAuth({
      signedIn: false,
      aal: 'aal1',
      role: 'devotee',
      active: true,
      accessUntil: null,
    });
  };

  const completeStaffSignIn = (email?: string) => {
    lastActivityRef.current = Date.now();
    if (email) setStaffEmail(email);
    void getCurrentStaffContext().then((context) => {
      setAuth({
        signedIn: true,
        aal: 'aal2',
        role: context.role,
        active: true,
        accessUntil: null,
      });
    }).catch(() => {
      setAuth({ signedIn: false, aal: 'aal1', role: 'devotee', active: true, accessUntil: null });
    });
  };

  return (
    <div data-testid="dashboard-state">
      {gate === 'sign-in' && (
        <AdminSignIn
          onAuthenticated={completeStaffSignIn}
        />
      )}

      {gate === 'totp' && (
        <AdminSignIn
          initialStep="totp-enrollment"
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
            <p>For staff security, dashboard sessions expire after 30 minutes of inactivity. Sign in again with TOTP (aal2).</p>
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
            <p>Staff access requires an active admin or in-charge role within your access_until window and verified TOTP (aal2).</p>
            <button type="button" data-testid="forbidden-sign-out" onClick={signOut}>
              Return to sign in
            </button>
          </div>
        </main>
      )}

      {gate === 'dashboard' && (
        <DashboardScreen
          staffRole={auth.role === 'in_charge' ? 'in_charge' : 'admin'}
          staffEmail={staffEmail}
          onSignOut={signOut}
        />
      )}
    </div>
  );
}
