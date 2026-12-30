import { Capacitor } from '@capacitor/core';
import { validateEmail, validatePassword } from '@sadhana/shared';
import { KeyRound, LogIn, Mail, ShieldAlert, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { configuredAuthClient, googleIntent } from '../auth/client';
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

export function SignInScreen() {
  const session = useSession();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<'sign-in' | 'reset' | 'invited'>(() =>
    new URLSearchParams(window.location.search).has('invite') ? 'invited' : 'sign-in',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string>();
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
  const authClient = useMemo(() => configuredAuthClient(), []);
  const [saving, setSaving] = useState(false);

  const android = isAndroidDevice();
  const nativeGoogleConfigured = Boolean(clientConfig.googleWebClientId);
  const isOffline = session.status === 'offline' || (typeof navigator !== 'undefined' && !navigator.onLine);
  const hasInviteParam = new URLSearchParams(window.location.search).has('invite');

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

    if (mode !== 'reset') {
      const passwordIssues = validatePassword(password, mode === 'invited' ? confirmation : undefined);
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
      if (mode === 'reset') {
        await authClient.resetPassword(email.trim(), captchaToken);
        setNotice('If an invited account exists for this email, a password reset link has been sent.');
      } else if (mode === 'invited') {
        await authClient.signUp(email.trim(), password, captchaToken);
        setNotice('Check your email to verify your invited account before signing in.');
      } else {
        await authClient.signInWithPassword(email.trim(), password, captchaToken);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to complete sign-in.');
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to continue with Google.');
      setSaving(false);
    }
  };

  const modeTitle = mode === 'reset' ? 'Reset password' : mode === 'invited' ? 'Accept invitation' : 'Sign in';

  return (
    <AppShell
      title="Sadhana"
      subtitle="Daily practice, one step at a time"
      singleColumn
      isOffline={isOffline}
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
        <StatePanel kind="error" title="Configuration notice" message={session.error} onRetry={session.retry} />
      )}

      <section className="card card--hero" aria-labelledby="signin-heading">
        <div className="stack-sm">
          <h1 id="signin-heading">{modeTitle}</h1>
          <p className="muted">
            {mode === 'reset'
              ? 'Enter your invited email address to receive a password reset link.'
              : mode === 'invited'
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
            className="btn btn--secondary btn--full"
            onClick={() => { void continueWithGoogle(); }}
            disabled={saving || isOffline}
          >
            <LogIn size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Continue with Google</span>
          </button>

          {android && !nativeGoogleConfigured ? (
            <div className="banner banner--warning" data-testid="google-sign-in-blocked" role="status">
              <div className="row-wrap">
                <ShieldAlert size={18} strokeWidth={1.75} aria-hidden="true" />
                <span className="badge badge--blocked">BLOCKED on Android</span>
              </div>
              <p className="caption">
                Native Android Google sign-in needs the Test Web OAuth client ID and Android package/fingerprint registration. The native bridge is installed; if configuration is missing, retry after the owner adds it.
              </p>
            </div>
          ) : android ? (
            <p className="caption" data-testid="google-sign-in-native">Android will open the native Google account picker and exchange the ID token with Supabase using nonce verification.</p>
          ) : (
            <p className="caption">Web Google sign-in opens a verified redirect with a security nonce.</p>
          )}
        </div>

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

          {mode !== 'reset' && (
            <label className="field">
              <span className="field__label">Password</span>
              <input
                data-testid="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === 'invited' ? 'new-password' : 'current-password'}
                minLength={8}
                required
              />
              {mode === 'invited' && <span className="caption">At least 8 characters.</span>}
            </label>
          )}

          {mode === 'invited' && (
            <label className="field">
              <span className="field__label">Confirm password</span>
              <input
                data-testid="password-confirmation"
                type="password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
          )}

          {siteKey ? (
            <TurnstileWidget
              siteKey={siteKey}
              action={mode === 'reset' ? 'password-reset' : 'sign-in'}
              onToken={(token) => {
                setCaptchaToken(token);
                setError(null);
              }}
              onError={() => {
                setCaptchaToken(undefined);
                setError('Security check failed. Retry.');
              }}
            />
          ) : (
            <p className="caption" data-testid="turnstile-not-configured">
              Security check is configured by deployment.
            </p>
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
                : mode === 'reset'
                  ? 'Send reset email'
                  : mode === 'invited'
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
              setMode(mode === 'reset' ? 'sign-in' : 'reset');
            }}
          >
            <KeyRound size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>{mode === 'reset' ? 'Back to sign in' : 'Forgot password?'}</span>
          </button>

          {hasInviteParam ? (
            <button
              data-testid="invited-account"
              type="button"
              className="btn btn--ghost"
              onClick={() => {
                setError(null);
                setNotice(null);
                setMode(mode === 'invited' ? 'sign-in' : 'invited');
              }}
            >
              <UserPlus size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>{mode === 'invited' ? 'Back to sign in' : 'Accept invitation'}</span>
            </button>
          ) : (
            mode !== 'invited' && (
              <button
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
          )}
        </div>
      </section>

      <section className="card card--compact card--subtle">
        <p data-testid="no-public-signup" className="muted">
          New accounts are created through an invitation from your center in-charge or admin.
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
        </div>
      </section>
    </AppShell>
  );
}
