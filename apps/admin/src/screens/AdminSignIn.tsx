import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Eye, EyeOff, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  beginStaffSignIn,
  beginStaffGoogleSignIn,
  completeStaffTotpEnrollment,
  signOutStaff,
  startStaffTotpEnrollment,
  verifyStaffTotp,
  type TotpChallenge,
  type TotpEnrollmentData,
} from '../auth/client';
import { ThemeToggle } from '../ui/ThemeToggle';

type SignInStep = 'password' | 'challenge' | 'enroll';

function friendlyAuthError(message: string): string {
  if (/invalid login credentials/i.test(message)) return 'Incorrect email or password.';
  if (/access_denied|cancelled|canceled/i.test(message)) return 'Google sign-in was cancelled. You can try again below.';
  if (/GOOGLE_WEB_CLIENT_ID_NOT_CONFIGURED/i.test(message)) return 'Google sign-in is not configured for this dashboard deployment.';
  if (/redirect_uri_mismatch/i.test(message)) return 'Google redirect is not configured for this dashboard URL.';
  if (/provider.*not enabled|unsupported provider/i.test(message)) return 'Google sign-in is not enabled in the authentication provider.';
  if (/staff_required/i.test(message)) return 'This account does not have active staff access.';
  if (/staff_aal2_required/i.test(message)) return 'Two-factor authenticator verification is required.';
  if (/invalid.*code|otp|totp/i.test(message)) return 'That 6-digit authenticator code was not accepted. Check your device clock and try again.';
  if (/AUTH_NOT_CONFIGURED/i.test(message)) return 'Dashboard connection settings are missing for this environment.';
  return message;
}

export function AdminSignIn({
  onAuthenticated,
  initialStep = 'password',
  initialEmail = '',
  initialError = null,
  onClearError,
}: {
  onAuthenticated?: (email?: string) => void;
  initialStep?: 'password' | 'totp-enrollment';
  initialEmail?: string;
  initialError?: string | null;
  onClearError?: () => void;
} = {}) {
  const [step, setStep] = useState<SignInStep>(initialStep === 'totp-enrollment' ? 'enroll' : 'password');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState<TotpChallenge | null>(null);
  const [enrollment, setEnrollment] = useState<TotpEnrollmentData | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [error, setError] = useState<string | null>(() => (initialError ? friendlyAuthError(initialError) : null));
  const [saving, setSaving] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const enrollmentStartedRef = useRef(false);
  const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
  const googleAuthEnabled =
    env?.VITE_GOOGLE_AUTH_ENABLED?.trim().toLowerCase() === 'true'
    || env?.VITE_ENABLE_GOOGLE_AUTH?.trim().toLowerCase() === 'true';

  useEffect(() => {
    if (initialError) {
      setError(friendlyAuthError(initialError));
    }
  }, [initialError]);

  const clearErrors = () => {
    setError(null);
    onClearError?.();
  };

  const beginEnrollmentFlow = useCallback(async (forceNew = false) => {
    enrollmentStartedRef.current = true;
    setSaving(true);
    setError(null);
    setCopiedSecret(false);
    setCode('');
    try {
      const started = await startStaffTotpEnrollment(forceNew ? { forceNew: true } : undefined);
      if (started.kind === 'challenge') {
        setEnrollment(null);
        setChallenge({ factorId: started.factorId, challengeId: started.challengeId });
        setStep('challenge');
      } else {
        setChallenge(null);
        setEnrollment(started);
        setStep('enroll');
      }
    } catch (cause) {
      setStep('enroll');
      setError(friendlyAuthError(cause instanceof Error ? cause.message : 'Unable to start authenticator setup.'));
    } finally {
      setSaving(false);
    }
  }, []);

  useEffect(() => {
    if (
      initialStep === 'totp-enrollment'
      && !enrollmentStartedRef.current
      && !enrollment
      && !challenge
    ) {
      void beginEnrollmentFlow(false);
    }
  }, [initialStep, enrollment, challenge, beginEnrollmentFlow]);

  const submitPassword = async () => {
    setSaving(true);
    clearErrors();
    setEnrollment(null);
    try {
      const nextChallenge = await beginStaffSignIn(email, password);
      if (nextChallenge) {
        setChallenge(nextChallenge);
        setStep('challenge');
      } else {
        setAuthenticated(true);
        onAuthenticated?.(email.trim().toLowerCase() || undefined);
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Unable to sign in.';
      if (message.includes('TOTP_ENROLLMENT_REQUIRED')) {
        await beginEnrollmentFlow();
      } else {
        setError(friendlyAuthError(message));
      }
    } finally {
      setSaving(false);
    }
  };

  const submitGoogle = async () => {
    setSaving(true);
    clearErrors();
    try {
      await beginStaffGoogleSignIn();
    } catch (cause) {
      setError(friendlyAuthError(cause instanceof Error ? cause.message : 'Unable to start Google sign-in.'));
      setSaving(false);
    }
  };

  const submitTotp = async () => {
    if (!challenge) return;
    setSaving(true);
    clearErrors();
    try {
      await verifyStaffTotp(challenge, code);
      setAuthenticated(true);
      onAuthenticated?.(email.trim().toLowerCase() || undefined);
    } catch (cause) {
      setError(friendlyAuthError(cause instanceof Error ? cause.message : 'Unable to verify authenticator code.'));
    } finally {
      setSaving(false);
    }
  };

  const submitEnrollmentCode = async () => {
    if (!enrollment) return;
    setSaving(true);
    clearErrors();
    try {
      await completeStaffTotpEnrollment(enrollment.factorId, code);
      setAuthenticated(true);
      onAuthenticated?.(email.trim().toLowerCase() || undefined);
    } catch (cause) {
      setError(friendlyAuthError(cause instanceof Error ? cause.message : 'Unable to activate authenticator.'));
    } finally {
      setSaving(false);
    }
  };

  const handleCopySecret = async () => {
    if (!enrollment?.secret || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setCopiedSecret(true);
    } catch {
      setCopiedSecret(false);
    }
  };

  const resetToPassword = () => {
    enrollmentStartedRef.current = false;
    void signOutStaff();
    setChallenge(null);
    setEnrollment(null);
    setCode('');
    setPassword('');
    clearErrors();
    setStep('password');
  };

  return (
    <main className="auth-shell" data-testid="screen-admin-sign-in">
      <div className="auth-card stack">
        <div className="auth-header">
          <div>
            <h1>Staff sign in</h1>
            <p className="muted">Invited staff accounts only. Two-factor authenticator verification is required.</p>
          </div>
          <ThemeToggle />
        </div>

        {error && (
          <div className="banner banner-danger" data-testid="state-error" role="alert">
            <p style={{ margin: 0 }}>{error}</p>
          </div>
        )}

        {step === 'password' && !authenticated && (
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
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (error) clearErrors();
                }}
                autoComplete="username"
                required
              />
            </label>
            <label className="field">
              Password
              <div className="password-input-wrap">
                <input
                  data-testid="staff-password"
                  type={showPassword ? 'text' : 'password'}
                  aria-label="Password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    if (error) clearErrors();
                  }}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="btn-ghost password-toggle-btn"
                  data-testid="staff-password-toggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((curr) => !curr)}
                >
                  {showPassword ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
                  <span>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
            </label>
            <button className="btn-primary" data-testid="staff-submit" type="submit" disabled={saving}>
              {saving ? 'Checking credentials…' : 'Continue to authenticator'}
            </button>
            {googleAuthEnabled && (
              <>
                <button
                  className="btn-secondary"
                  data-testid="staff-google-submit"
                  type="button"
                  disabled={saving}
                  onClick={() => { void submitGoogle(); }}
                >
                  {saving ? 'Opening Google…' : 'Continue with Google'}
                </button>
                <p className="muted" data-testid="staff-google-totp-notice">
                  Google sign-in still requires an active staff role and two-factor authenticator verification.
                </p>
              </>
            )}
          </form>
        )}

        {step === 'challenge' && challenge && !authenticated && (
          <form
            className="auth-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submitTotp();
            }}
          >
            <p className="muted">
              {email ? `Signing in as ${email}. ` : ''}
              Enter the 6-digit code from your authenticator app to unlock the staff dashboard.
            </p>
            <label className="field">
              Authenticator code
              <input
                data-testid="staff-totp"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                placeholder="6-digit code"
                required
              />
            </label>
            <div className="row-wrap">
              <button className="btn-primary" data-testid="staff-totp-submit" type="submit" disabled={saving || code.length < 6}>
                <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
                {saving ? 'Verifying…' : 'Verify code'}
              </button>
              <button type="button" data-testid="staff-totp-back" onClick={resetToPassword}>
                Sign out &amp; switch account
              </button>
            </div>
          </form>
        )}

        {step === 'enroll' && !authenticated && (
          <div className="stack" data-testid="totp-enrollment-panel">
            <aside className="banner banner-neutral" data-testid="totp-enrollment-notice" role="status">
              <div className="row-wrap">
                <KeyRound size={18} strokeWidth={1.75} aria-hidden="true" />
                <strong>Set up your authenticator app</strong>
              </div>
              <p style={{ margin: 0 }}>
                Scan the QR code below in Google Authenticator, Authy, or 1Password, or enter the setup key manually, then enter the 6-digit code to finish signing in.
              </p>
            </aside>

            {!enrollment && saving && (
              <p className="muted" data-testid="totp-enroll-loading">Preparing authenticator QR code…</p>
            )}

            {enrollment && (
              <form
                className="auth-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submitEnrollmentCode();
                }}
              >
                <div className="qr-frame">
                  <img
                    src={enrollment.qrDataUrl}
                    alt="QR code for Sadhana Admin authenticator setup"
                    width={192}
                    height={192}
                    data-testid="totp-qr-image"
                  />
                </div>

                <div className="card-subtle stack">
                  <span className="muted">Manual setup key</span>
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <code className="mono" data-testid="totp-manual-secret" style={{ wordBreak: 'break-all' }}>
                      {enrollment.secret}
                    </code>
                    <button
                      type="button"
                      data-testid="totp-copy-secret"
                      onClick={() => void handleCopySecret()}
                    >
                      <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
                      {copiedSecret ? 'Copied' : 'Copy key'}
                    </button>
                  </div>
                </div>

                <label className="field">
                  Enter 6-digit verification code
                  <input
                    data-testid="totp-enroll-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                    placeholder="123456"
                    required
                  />
                </label>

                <div className="row-wrap">
                  <button
                    className="btn-primary"
                    data-testid="totp-enroll-submit"
                    type="submit"
                    disabled={saving || code.length < 6}
                  >
                    <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
                    {saving ? 'Activating…' : 'Verify and activate'}
                  </button>
                  <button
                    type="button"
                    data-testid="totp-enroll-refresh"
                    disabled={saving}
                    onClick={() => void beginEnrollmentFlow(true)}
                  >
                    <RefreshCw size={16} strokeWidth={1.75} aria-hidden="true" />
                    New QR
                  </button>
                  <button type="button" data-testid="totp-enroll-back" disabled={saving} onClick={resetToPassword}>
                    Sign out &amp; switch account
                  </button>
                </div>
              </form>
            )}

            {!enrollment && !saving && (
              <div className="row-wrap">
                <button type="button" className="btn-primary" data-testid="totp-enroll-retry" onClick={() => void beginEnrollmentFlow(true)}>
                  Try authenticator setup again
                </button>
                <button type="button" data-testid="totp-enroll-back" onClick={resetToPassword}>
                  Sign out &amp; switch account
                </button>
              </div>
            )}
          </div>
        )}

        {authenticated && (
          <div className="banner banner-ok" data-testid="staff-authenticated" role="status">
            <p style={{ margin: 0 }}>Two-factor verification complete; loading the dashboard.</p>
          </div>
        )}
      </div>
    </main>
  );
}
