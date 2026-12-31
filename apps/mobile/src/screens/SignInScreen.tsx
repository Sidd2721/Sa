import { validateEmail, validatePassword } from '@sadhana/shared';
import { Capacitor } from '@capacitor/core';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useMemo, useState } from 'react';
import { configuredAuthClient, googleIntent, mapAuthError } from '../auth/client';
import { resolveSignInScreenState, type SignInMode } from '../auth/signInMode';
import { StateMessage } from '../components/StateMessage';
import { useSession } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { StatePanel } from '../ui/StatePanel';
import { navigateTo } from '../ui/navigation';

export type { SignInMode };

export function SignInScreen({
  initialMode = 'sign-in',
  pauseSignup = false,
  maintenanceMessage = null,
}: {
  initialMode?: SignInMode;
  pauseSignup?: boolean;
  maintenanceMessage?: string | null;
} = {}) {
  const session = useSession();
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const authClient = useMemo(() => configuredAuthClient(), []);
  const [saving, setSaving] = useState(false);

  const signInState = resolveSignInScreenState({
    emailAuthFlag: import.meta.env.VITE_EMAIL_AUTH_ENABLED as string | undefined,
    signupEnabledFlag: import.meta.env.VITE_SIGNUP_ENABLED as string | undefined,
    googleAuthFlag: import.meta.env.VITE_GOOGLE_AUTH_ENABLED as string | undefined,
    pauseSignup,
    requestedMode: initialMode,
  });

  const isOffline = session.status === 'offline' || (typeof navigator !== 'undefined' && !navigator.onLine);

  const signIn = async () => {
    setError(null);

    if (isOffline) {
      setError('You appear to be offline. Connect to the internet to sign in.');
      return;
    }

    const emailIssues = validateEmail(email);
    if (emailIssues.length > 0) {
      setError(emailIssues[0]!.message);
      return;
    }

    const passwordIssues = validatePassword(password);
    if (passwordIssues.length > 0) {
      setError(passwordIssues[0]!.message);
      return;
    }

    setSaving(true);
    try {
      await authClient.signInWithPassword(email.trim(), password);
      if (typeof window !== 'undefined' && window.location.pathname === '/sign-in') {
        navigateTo('/', true);
      }
    } catch (cause) {
      setError(mapAuthError(cause));
    } finally {
      setSaving(false);
    }
  };

  const signInWithGoogle = async () => {
    setError(null);
    if (isOffline) {
      setError('You appear to be offline. Connect to the internet to sign in.');
      return;
    }
    setSaving(true);
    try {
      await authClient.signInWithGoogle(googleIntent(Capacitor.getPlatform() === 'android'));
      if (typeof window !== 'undefined' && window.location.pathname === '/sign-in') {
        navigateTo('/', true);
      }
    } catch (cause) {
      setError(mapAuthError(cause));
      setSaving(false);
    }
  };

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
          message="Sign-in requires an internet connection."
        />
      )}

      {session.status === 'error' && session.error && (
        <StatePanel kind="error" title="Session notice" message={mapAuthError(session.error)} onRetry={session.retry} />
      )}

      <section className="card card--hero" aria-labelledby="signin-heading">
        <div className="stack-sm">
          <h1 id="signin-heading">Sign in</h1>
          <p className="muted">
            Use the account your center gave you.
          </p>
        </div>
      </section>

      {signInState.googleAuthEnabled && (
        <section className="card" aria-label="Sign in with Google">
          <button
            type="button"
            className="btn btn--secondary btn--full"
            data-testid="google-sign-in"
            disabled={saving || isOffline}
            onClick={() => { void signInWithGoogle(); }}
          >
            <span>{saving ? 'Opening Google…' : 'Continue with Google'}</span>
          </button>
          <p className="muted" data-testid="google-sign-in-help">
            Android opens the native Google picker. Web sign-in opens Google in a secure browser redirect.
          </p>
        </section>
      )}

      <section className="card" aria-label="Sign in with email and password">
        {error && <StateMessage state="error" message={error} />}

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

          <label className="field">
            <span className="field__label">Password</span>
            <div className="password-row">
              <input
                data-testid="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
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
          </label>

          <button
            data-testid="email-submit"
            type="submit"
            className="btn btn--gold btn--full"
            disabled={saving || isOffline}
          >
            <LogIn size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{saving ? 'Signing in…' : 'Sign in'}</span>
          </button>
        </form>
      </section>

      <section className="card card--compact card--subtle">
        <p data-testid="no-public-signup" className="muted">
          Forgot password? Ask your in-charge.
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
