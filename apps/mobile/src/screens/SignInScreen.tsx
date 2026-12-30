import { Capacitor } from '@capacitor/core';
import { validateEmail, validatePassword } from '@sadhana/shared';
import { Eye, EyeOff, KeyRound, LogIn, Mail, ShieldAlert, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { configuredAuthClient, googleIntent, mapAuthError } from '../auth/client';
import { resolveSignInScreenState, type SignInMode } from '../auth/signInMode';
import { clientConfig } from '../config';
import { StateMessage } from '../components/StateMessage';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { useSession } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { StatePanel } from '../ui/StatePanel';
import { navigateTo } from '../ui/navigation';

function isAndroidDevice(): boolean {
  if (Capacitor.getPlatform() === 'android') return true;
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
}

export type { SignInMode };

export function SignInScreen({
  initialMode,
  pauseSignup = false,
  maintenanceMessage = null,
}: {
  initialMode?: SignInMode;
  pauseSignup?: boolean;
  maintenanceMessage?: string | null;
} = {}) {
  const session = useSession();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const hasInviteParam = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('invite');
  const [mode, setMode] = useState<SignInMode>(() => {
    if (initialMode) return initialMode;
    return hasInviteParam ? 'invited' : 'sign-in';
  });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string>();
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
  const authClient = useMemo(() => configuredAuthClient(), []);
  const [saving, setSaving] = useState(false);

  const { emailAuthEnabled, signupDisabled, effectiveMode } = resolveSignInScreenState({
    emailAuthFlag: import.meta.env.VITE_EMAIL_AUTH_ENABLED as string | undefined,
    signupEnabledFlag: import.meta.env.VITE_SIGNUP_ENABLED as string | undefined,
    pauseSignup,
    requestedMode: mode,
  });

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);

  const android = isAndroidDevice();
  const nativeGoogleConfigured = Boolean(clientConfig.googleWebClientId);
  const isOffline = session.status === 'offline' || (typeof navigator !== 'undefined' && !navigator.onLine);

  const signIn = async () => {
    setError(null);
    setNotice(null);

    if (isOffline) {
      setError('You appear to be offline. Connect to the internet to sign in or reset your password.');
      return;
    }

    const emailIssues = validateEmail(email);
    if (emailIssues.length > 0) {
      setError(emailIssues[0]!.message);
      return;
    }

    if (effectiveMode !== 'reset') {
      const passwordIssues = validatePassword(password, effectiveMode === 'invited' ? confirmation : undefined);
      if (passwordIssues.length > 0) {
        setError(passwordIssues[0]!.message);
        return;
      }
    }

    if (siteKey && !captchaToken) {
      setError('Complete the security check and try again.');
      return;
    }

    setSaving(true);
    try {
      if (effectiveMode === 'reset') {
        await authClient.resetPassword(email.trim(), captchaToken);
        setNotice('If an invited account exists for this email, a password reset link has been sent.');
      } else if (effectiveMode === 'invited') {
        await authClient.signUp(email.trim(), password, captchaToken);
        setNotice('Check your email to verify your invited account before signing in.');
      } else {
        await authClient.signInWithPassword(email.trim(), password, captchaToken);
      }
    } catch (cause) {
      setError(mapAuthError(cause));
    } finally {
      setSaving(false);
    }
  };

  const continueWithGoogle = async () => {
    setError(null);
    setNotice(null);
    if (isOffline) {
      setError('You appear to be offline. Connect to the internet to continue with Google.');
      return;
    }
    setSaving(true);
    try {
      await authClient.signInWithGoogle(googleIntent(android));
      if (android) setSaving(false);
    } catch (cause) {
      setError(mapAuthError(cause));
      setSaving(false);
    }
  };

  const modeTitle =
    effectiveMode === 'reset'
      ? 'Reset password'
      : effectiveMode === 'invited'
        ? 'Accept invitation'
        : 'Sign in';

  return (
    <AppShell
      title="Sadhana"
      subtitle="Daily practice, one step at a time"
      singleColumn
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-sign-in"
    >
      {isOffline && (
        <StatePanel
          kind="offline"
          title="You are offline"
          message="Sign-in, invited account setup, and password reset require an internet connection."
        />
      )}

      {session.status === 'error' && session.error && (
        <StatePanel kind="error" title="Session notice" message={mapAuthError(session.error)} onRetry={session.retry} />
      )}

      {emailAuthEnabled && signupDisabled && (mode === 'invited' || initialMode === 'invited') && (
        <StatePanel
          kind="warning"
          title="New sign-ups paused"
          message="New account sign-ups are currently paused by your administrator. Existing users can still sign in below."
          testId="signup-paused-banner"
        />
      )}

      <section className="card card--hero" aria-labelledby="signin-heading">
        <div className="stack-sm">
          <h1 id="signin-heading">{modeTitle}</h1>
          <p className="muted">
            {effectiveMode === 'reset'
              ? 'Enter your invited email address to receive a password reset link.'
              : effectiveMode === 'invited'
                ? 'Set a password for the email address invited by your center.'
                : 'Daily practice, one step at a time.'}
          </p>
        </div>
      </section>

      <section className="card" aria-label="Sign in methods">
        {error && <StateMessage state="error" message={error} />}
        {notice && (
          <div className="banner banner--saved" role="status" data-testid="sign-in-notice">
            <p>{notice}</p>
          </div>
        )}

        <div className="stack-sm">
          <button
            data-testid="google-sign-in"
            type="button"
            className="btn btn--gold btn--full"
            onClick={() => { void continueWithGoogle(); }}
            disabled={saving || isOffline || (android && !nativeGoogleConfigured)}
          >
            <LogIn size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Continue with Google</span>
          </button>

          {android && !nativeGoogleConfigured ? (
            <div className="banner banner--warning" data-testid="google-sign-in-blocked" role="status">
              <div className="row-wrap">
                <ShieldAlert size={18} strokeWidth={1.75} aria-hidden="true" />
                <span className="badge badge--warning">Unavailable</span>
              </div>
              <p className="caption">
                {emailAuthEnabled
                  ? 'Google sign-in is not yet available in this Android build. Please sign in with your email and password below.'
                  : 'Google sign-in is not yet configured in this Android build. Please ask your center administrator for an updated build.'}
              </p>
            </div>
          ) : android ? (
            <p className="caption" data-testid="google-sign-in-native">
              Choose the Google account invited by your center.
            </p>
          ) : (
            <p className="caption">Continue with the Google account invited by your center.</p>
          )}
        </div>

        {/* DEFERRED TO PRODUCTION: Email/password sign-in, sign-up, and reset remain hidden in UAT until verified SMTP domain is supplied. */}
        {emailAuthEnabled && (
          <>
            <hr className="divider" />

            <form
              className="stack-md"
              onSubmit={(event) => {
                event.preventDefault();
                void signIn();
              }}
              noValidate
            >
              <label className="field">
                <span className="field__label">Email</span>
                <input
                  data-testid="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="name@example.com"
                  required
                />
              </label>

              {effectiveMode !== 'reset' && (
                <label className="field">
                  <span className="field__label">Password</span>
                  <div className="password-row">
                    <input
                      data-testid="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      autoComplete={effectiveMode === 'invited' ? 'new-password' : 'current-password'}
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      className="btn btn--secondary password-toggle"
                      data-testid="toggle-password-visibility"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((prev) => !prev)}
                    >
                      {showPassword ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
                      <span>{showPassword ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                  {effectiveMode === 'invited' && <span className="caption">At least 8 characters.</span>}
                </label>
              )}

              {effectiveMode === 'invited' && (
                <label className="field">
                  <span className="field__label">Confirm password</span>
                  <div className="password-row">
                    <input
                      data-testid="password-confirmation"
                      type={showConfirmation ? 'text' : 'password'}
                      value={confirmation}
                      onChange={(event) => setConfirmation(event.target.value)}
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                    <button
                      type="button"
                      className="btn btn--secondary password-toggle"
                      data-testid="toggle-confirm-password-visibility"
                      aria-label={showConfirmation ? 'Hide confirm password' : 'Show confirm password'}
                      aria-pressed={showConfirmation}
                      onClick={() => setShowConfirmation((prev) => !prev)}
                    >
                      {showConfirmation ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
                      <span>{showConfirmation ? 'Hide' : 'Show'}</span>
                    </button>
                  </div>
                </label>
              )}

              {siteKey && (
                <TurnstileWidget
                  siteKey={siteKey}
                  action={effectiveMode === 'reset' ? 'password-reset' : 'sign-in'}
                  onToken={(token) => {
                    setCaptchaToken(token);
                    setError(null);
                  }}
                  onError={() => {
                    setCaptchaToken(undefined);
                    setError('Security check failed. Retry.');
                  }}
                />
              )}

              <button
                data-testid="email-submit"
                type="submit"
                className="btn btn--gold btn--full"
                disabled={saving || isOffline}
              >
                <Mail size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {saving
                    ? 'Please wait…'
                    : effectiveMode === 'reset'
                      ? 'Send reset email'
                      : effectiveMode === 'invited'
                        ? 'Create invited account'
                        : 'Sign in with email'}
                </span>
              </button>
            </form>

            <div className="row-wrap">
              <button
                data-testid="reset-password"
                type="button"
                className="btn btn--ghost"
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  setMode(effectiveMode === 'reset' ? 'sign-in' : 'reset');
                }}
              >
                <KeyRound size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>{effectiveMode === 'reset' ? 'Back to sign in' : 'Forgot password?'}</span>
              </button>

              {!signupDisabled && (
                hasInviteParam ? (
                  <button
                    data-testid="invited-account"
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => {
                      setError(null);
                      setNotice(null);
                      setMode(effectiveMode === 'invited' ? 'sign-in' : 'invited');
                    }}
                  >
                    <UserPlus size={18} strokeWidth={1.75} aria-hidden="true" />
                    <span>{effectiveMode === 'invited' ? 'Back to sign in' : 'Accept invitation'}</span>
                  </button>
                ) : (
                  effectiveMode !== 'invited' && (
                    <button
                      data-testid="invited-account"
                      type="button"
                      className="btn btn--ghost"
                      onClick={() => {
                        setError(null);
                        setNotice(null);
                        setMode('invited');
                      }}
                    >
                      <UserPlus size={18} strokeWidth={1.75} aria-hidden="true" />
                      <span>Have an invite?</span>
                    </button>
                  )
                )
              )}
            </div>
          </>
        )}
      </section>

      <section className="card card--compact card--subtle">
        <p data-testid="no-public-signup" className="muted">
          {signupDisabled
            ? 'New account sign-ups are currently paused. Please contact your center in-charge.'
            : 'New accounts are created through an invitation from your center in-charge or admin.'}
        </p>
        <div className="row-wrap">
          <a
            href="/privacy"
            className="link-inline"
            onClick={(event) => {
              event.preventDefault();
              navigateTo('/privacy');
            }}
          >
            Privacy Policy
          </a>
          <a
            href="/terms"
            className="link-inline"
            onClick={(event) => {
              event.preventDefault();
              navigateTo('/terms');
            }}
          >
            Terms of Use
          </a>
          <a
            href="/delete-account-request"
            className="link-inline"
            onClick={(event) => {
              event.preventDefault();
              navigateTo('/delete-account-request');
            }}
          >
            Account deletion
          </a>
        </div>
      </section>
    </AppShell>
  );
}
