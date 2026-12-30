import { Capacitor } from '@capacitor/core';
import type { EmailOtpType } from '@supabase/supabase-js';
import { Download, Eye, EyeOff, KeyRound, LogIn, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  completeWebOAuthCallback,
  configuredAuthClient,
  googleIntent,
  mapAuthError,
  updatePasswordWithSession,
  verifyTokenHash,
} from '../auth/client';
import { APP_VERSION } from '../config';
import { useSession } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { StatePanel } from '../ui/StatePanel';
import { navigateTo } from '../ui/navigation';
import { isSafeHttpsUrl } from '../ui/safeLinks';
import { validatePassword } from '@sadhana/shared';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>(['signup', 'invite', 'magiclink', 'recovery', 'email_change', 'email']);

function parseOtpType(raw: string | null, fallback: EmailOtpType): EmailOtpType {
  if (raw && ALLOWED_OTP_TYPES.has(raw as EmailOtpType)) {
    return raw as EmailOtpType;
  }
  return fallback;
}

export function AuthCallbackScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const authClient = useMemo(() => configuredAuthClient(), []);
  const android = Capacitor.getPlatform() === 'android';
  const [callbackState, setCallbackState] = useState<'pending' | 'ok' | 'error'>('pending');
  const [callbackError, setCallbackError] = useState<string | null>(null);
  const [retryingGoogle, setRetryingGoogle] = useState(false);
  const retrySessionRef = useRef(session.retry);
  retrySessionRef.current = session.retry;

  useEffect(() => {
    let active = true;
    void completeWebOAuthCallback(window.location.search, window.location.hash).then((result) => {
      if (!active) return;
      if (result.status === 'ok') {
        setCallbackState('ok');
        retrySessionRef.current();
        navigateTo('/', true);
      } else if (result.status === 'error') {
        setCallbackState('error');
        setCallbackError(result.message ?? 'Google sign-in could not be completed.');
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (callbackState === 'pending' && session.data?.userId) {
      setCallbackState('ok');
      navigateTo('/', true);
    }
  }, [callbackState, session.data?.userId]);

  const tryGoogleAgain = async () => {
    setCallbackError(null);
    setRetryingGoogle(true);
    try {
      await authClient.signInWithGoogle(googleIntent(android));
    } catch (cause) {
      setCallbackState('error');
      setCallbackError(mapAuthError(cause));
      setRetryingGoogle(false);
    }
  };

  return (
    <AppShell
      title="Completing sign-in"
      subtitle="Sadhana account"
      singleColumn
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-auth-callback"
    >
      {callbackState === 'error' ? (
        <section className="card stack-md">
          <StatePanel
            kind="error"
            title="Sign-in could not be completed"
            message={callbackError ?? 'Google sign-in was cancelled or could not be verified.'}
            testId="auth-callback-error"
          />
          <button
            type="button"
            className="btn btn--gold btn--full"
            data-testid="auth-callback-retry-google"
            disabled={retryingGoogle}
            onClick={() => { void tryGoogleAgain(); }}
          >
            <LogIn size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{retryingGoogle ? 'Opening Google…' : 'Try Google again'}</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary btn--full"
            data-testid="auth-callback-back"
            onClick={() => navigateTo('/sign-in', true)}
          >
            Back to sign in
          </button>
        </section>
      ) : (
        <section className="card stack-md">
          <StatePanel
            kind="loading"
            title="Signing you in…"
            message="Verifying your account session. This takes only a moment."
            testId="auth-callback-loading"
          />
          <button
            type="button"
            className="btn btn--secondary btn--full"
            onClick={() => session.retry()}
          >
            <RefreshCw size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>Check session</span>
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            data-testid="auth-callback-back"
            onClick={() => navigateTo('/sign-in', true)}
          >
            Back to sign in
          </button>
        </section>
      )}
    </AppShell>
  );
}

export function AuthConfirmScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const tokenHash = params.get('token_hash') ?? '';
  const otpType = parseOtpType(params.get('type'), 'signup');

  const [state, setState] = useState<'idle' | 'verifying' | 'verified' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const handleVerify = async () => {
    setError(null);
    if (!tokenHash.trim()) {
      setState('error');
      setError('This verification link is missing its security token. Please request a new link.');
      return;
    }
    setState('verifying');
    try {
      await verifyTokenHash(tokenHash, otpType);
      setState('verified');
      session.retry();
    } catch (cause) {
      setState('error');
      setError(mapAuthError(cause));
    }
  };

  return (
    <AppShell
      title="Confirm email"
      subtitle="Account verification"
      singleColumn
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-auth-confirm"
    >
      <section className="card stack-md">
        <div className="row-wrap">
          <MailCheck size={22} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
          <h1>Confirm your email</h1>
        </div>
        <p className="muted">
          Tap the button below to verify your email address. Requiring a button tap protects your link from automated email scanners.
        </p>

        {state === 'error' && error && (
          <StatePanel kind="error" title="Verification failed" message={error} testId="auth-confirm-error" />
        )}

        {state === 'verified' ? (
          <div className="stack-md">
            <StatePanel
              kind="saved"
              title="Email verified"
              message="Your email has been confirmed. Continue to open Sadhana."
              testId="auth-confirm-success"
            />
            <button
              type="button"
              className="btn btn--gold btn--full"
              data-testid="auth-confirm-continue"
              onClick={() => navigateTo(otpType === 'recovery' ? '/reset-password' : '/', true)}
            >
              Continue
            </button>
          </div>
        ) : (
          <div className="stack-sm">
            <button
              type="button"
              className="btn btn--gold btn--full"
              data-testid="verify-email-button"
              disabled={state === 'verifying' || !tokenHash.trim()}
              onClick={() => { void handleVerify(); }}
            >
              <MailCheck size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>{state === 'verifying' ? 'Verifying…' : 'Verify email'}</span>
            </button>
            {!tokenHash.trim() && (
              <StatePanel
                kind="warning"
                title="Missing verification token"
                message="Open the confirmation link directly from your email, or return to sign in to request a new link."
              />
            )}
          </div>
        )}

        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => navigateTo('/sign-in', true)}
        >
          Back to sign in
        </button>
      </section>
    </AppShell>
  );
}

export function ResetPasswordScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const tokenHash = params.get('token_hash') ?? '';
  const otpType = parseOtpType(params.get('type'), 'recovery');

  const [tokenVerified, setTokenVerified] = useState(!tokenHash.trim());
  const [verifyState, setVerifyState] = useState<'idle' | 'verifying' | 'error'>('idle');
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleConfirmToken = async () => {
    setVerifyError(null);
    setVerifyState('verifying');
    try {
      await verifyTokenHash(tokenHash, otpType);
      setTokenVerified(true);
      setVerifyState('idle');
      session.retry();
    } catch (cause) {
      setVerifyState('error');
      setVerifyError(mapAuthError(cause));
    }
  };

  const handlePasswordUpdate = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaveError(null);
    const issues = validatePassword(password, confirmation);
    if (issues.length > 0) {
      setSaveState('error');
      setSaveError(issues[0]!.message);
      return;
    }
    setSaveState('saving');
    try {
      await updatePasswordWithSession(password);
      setSaveState('saved');
      setPassword('');
      setConfirmation('');
      session.retry();
    } catch (cause) {
      setSaveState('error');
      setSaveError(mapAuthError(cause));
    }
  };

  const hasSession = Boolean(session.data?.userId);

  return (
    <AppShell
      title="Reset password"
      subtitle="Account recovery"
      singleColumn
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-reset-password"
    >
      <section className="card stack-md">
        <div className="row-wrap">
          <KeyRound size={22} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
          <h1>Reset password</h1>
        </div>

        {!tokenVerified ? (
          <div className="stack-md">
            <p className="muted">
              Tap below to confirm your password reset link, then choose a new password.
            </p>
            {verifyState === 'error' && verifyError && (
              <StatePanel kind="error" title="Reset link invalid" message={verifyError} testId="reset-verify-error" />
            )}
            <button
              type="button"
              className="btn btn--gold btn--full"
              data-testid="confirm-reset-button"
              disabled={verifyState === 'verifying'}
              onClick={() => { void handleConfirmToken(); }}
            >
              <KeyRound size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>{verifyState === 'verifying' ? 'Confirming…' : 'Confirm password reset'}</span>
            </button>
          </div>
        ) : saveState === 'saved' ? (
          <div className="stack-md">
            <StatePanel
              kind="saved"
              title="Password updated"
              message="Your new password has been saved. You can now continue into Sadhana."
              testId="reset-password-success"
            />
            <button
              type="button"
              className="btn btn--gold btn--full"
              data-testid="reset-continue-button"
              onClick={() => navigateTo('/', true)}
            >
              Continue to Sadhana
            </button>
          </div>
        ) : !hasSession && session.status !== 'loading' ? (
          <div className="stack-md">
            <StatePanel
              kind="warning"
              title="Reset link needed"
              message="Open the password reset link from your email, or request a new reset email."
            />
            <button
              type="button"
              className="btn btn--gold btn--full"
              onClick={() => navigateTo('/forgot-password', true)}
            >
              Request password reset
            </button>
          </div>
        ) : (
          <form className="stack-md" onSubmit={(event) => { void handlePasswordUpdate(event); }} noValidate>
            {saveState === 'error' && saveError && (
              <StatePanel kind="error" title="Could not update password" message={saveError} testId="reset-password-error" />
            )}
            <label className="field">
              <span className="field__label">New password</span>
              <div className="password-row">
                <input
                  type={showPassword ? 'text' : 'password'}
                  data-testid="reset-new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="btn btn--secondary password-toggle"
                  data-testid="toggle-reset-password-visibility"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
                  <span>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <span className="caption">At least 8 characters.</span>
            </label>
            <label className="field">
              <span className="field__label">Confirm new password</span>
              <div className="password-row">
                <input
                  type={showConfirmation ? 'text' : 'password'}
                  data-testid="reset-confirm-password"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="btn btn--secondary password-toggle"
                  data-testid="toggle-reset-confirm-visibility"
                  aria-label={showConfirmation ? 'Hide confirm password' : 'Show confirm password'}
                  aria-pressed={showConfirmation}
                  onClick={() => setShowConfirmation((prev) => !prev)}
                >
                  {showConfirmation ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
                  <span>{showConfirmation ? 'Hide' : 'Show'}</span>
                </button>
              </div>
            </label>
            <button
              type="submit"
              className="btn btn--gold btn--full"
              data-testid="reset-submit-button"
              disabled={saveState === 'saving'}
            >
              {saveState === 'saving' ? 'Saving…' : 'Update password'}
            </button>
          </form>
        )}

        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => navigateTo('/sign-in', true)}
        >
          Back to sign in
        </button>
      </section>
    </AppShell>
  );
}

export function MinVersionScreen({
  minAndroidVersion,
  apkDownloadUrl,
  maintenanceMessage = null,
}: {
  minAndroidVersion: string;
  apkDownloadUrl: string;
  maintenanceMessage?: string | null;
}) {
  const safeApkUrl = isSafeHttpsUrl(apkDownloadUrl);

  return (
    <AppShell
      title="Update required"
      subtitle="New version available"
      singleColumn
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-min-version"
    >
      <section className="card stack-md">
        <div className="row-wrap">
          <ShieldAlert size={24} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--kumkum)' }} />
          <h1>Please update Sadhana</h1>
        </div>
        <p className="muted">
          Your installed version (<strong>{APP_VERSION}</strong>) is older than the minimum required version (<strong>{minAndroidVersion}</strong>).
        </p>
        <p className="caption">
          Any unsent offline cards saved on your phone stay safely stored until you update.
        </p>

        {safeApkUrl ? (
          <a
            href={safeApkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--gold btn--full"
            data-testid="min-version-download"
          >
            <Download size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Download update ({minAndroidVersion})</span>
          </a>
        ) : (
          <StatePanel
            kind="warning"
            title="Ask your center for the latest app file"
            message="Contact your center in-charge or administrator to receive the updated Sadhana Android installer."
            testId="min-version-no-link"
          />
        )}
      </section>
    </AppShell>
  );
}
