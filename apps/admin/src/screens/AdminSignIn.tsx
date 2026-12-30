import { useState } from 'react';
import { beginStaffSignIn, verifyStaffTotp, type TotpChallenge } from '../auth/client';
import { ThemeToggle } from '../ui/ThemeToggle';

export function AdminSignIn({
  onAuthenticated,
  initialStep = 'password',
}: {
  onAuthenticated?: (email?: string) => void;
  initialStep?: 'password' | 'totp-enrollment';
} = {}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<TotpChallenge | null>(null);
  const [enrollmentRequired, setEnrollmentRequired] = useState(initialStep === 'totp-enrollment');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  const submitPassword = async () => {
    setSaving(true);
    setError(null);
    setEnrollmentRequired(false);
    try {
      const nextChallenge = await beginStaffSignIn(email, password);
      if (nextChallenge) {
        setChallenge(nextChallenge);
      } else {
        setAuthenticated(true);
        onAuthenticated?.(email.trim().toLowerCase() || undefined);
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Unable to sign in.';
      if (message.includes('TOTP_ENROLLMENT_REQUIRED')) {
        setEnrollmentRequired(true);
        setError('TOTP enrolment (aal2) is required before accessing the staff dashboard.');
      } else {
        setError(message);
      }
    } finally {
      setSaving(false);
    }
  };

  const submitTotp = async () => {
    if (!challenge) return;
    setSaving(true);
    setError(null);
    try {
      await verifyStaffTotp(challenge, code);
      setAuthenticated(true);
      onAuthenticated?.(email.trim().toLowerCase() || undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to verify TOTP.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="auth-shell" data-testid="screen-admin-sign-in">
      <div className="auth-card stack">
        <div className="auth-header">
          <div>
            <h1>Staff sign in</h1>
            <p className="muted">No public sign-up. Staff must use an invited account and TOTP (aal2).</p>
          </div>
          <ThemeToggle />
        </div>

        {error && (
          <div className="banner banner-danger" data-testid="state-error" role="alert">
            <p>{error}</p>
          </div>
        )}

        {enrollmentRequired && (
          <aside className="banner banner-warn" data-testid="totp-enrollment-notice" role="status">
            <strong>TOTP enrolment required</strong>
            <p>
              Your staff account has no verified authenticator factor yet. Enrol TOTP via your staff onboarding flow or ask a second admin for authenticator recovery before signing in.
            </p>
          </aside>
        )}

        {!challenge && !authenticated && (
          <form
            className="auth-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submitPassword();
            }}
          >
            <label className="field">
              Email
              <input
                data-testid="staff-email"
                type="email"
                aria-label="Staff email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="username"
                required
              />
            </label>
            <label className="field">
              Password
              <input
                data-testid="staff-password"
                type="password"
                aria-label="Password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <button className="btn-primary" data-testid="staff-submit" type="submit" disabled={saving}>
              {saving ? 'Checking credentials…' : 'Continue to TOTP'}
            </button>
          </form>
        )}

        {challenge && !authenticated && (
          <form
            className="auth-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submitTotp();
            }}
          >
            <p className="muted">Enter the 6-digit code from your authenticator app to upgrade this session to aal2.</p>
            <label className="field">
              Authenticator code
              <input
                data-testid="staff-totp"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
              />
            </label>
            <div className="row-wrap">
              <button className="btn-primary" data-testid="staff-totp-submit" type="submit" disabled={saving}>
                {saving ? 'Verifying…' : 'Verify TOTP'}
              </button>
              <button type="button" onClick={() => { setChallenge(null); setCode(''); setError(null); }}>
                Back
              </button>
            </div>
          </form>
        )}

        {authenticated && (
          <div className="banner banner-ok" data-testid="staff-authenticated" role="status">
            <p>Authenticated at aal2; loading the dashboard.</p>
          </div>
        )}
      </div>
    </main>
  );
}
