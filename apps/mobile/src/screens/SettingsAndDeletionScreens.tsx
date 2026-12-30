import { Capacitor } from '@capacitor/core';
import { formatSupportCode } from '@sadhana/shared';
import {
  Bell,
  Copy,
  FileText,
  History,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { completeWebOAuthCallback, configuredAuthClient, getSupabaseClient, googleIntent } from '../auth/client';
import { APP_VERSION } from '../config';
import {
  useDeleteAccount,
  useLoginHistory,
  useQueuedCards,
  useSaveNotificationPrefs,
  useSession,
} from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { InstallGuideCard } from '../ui/InstallGuideCard';
import { StatePanel } from '../ui/StatePanel';
import { navigateTo } from '../ui/navigation';
import { useTheme, type ThemePreference } from '../ui/theme';

function formatIstDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function SettingsScreen({
  subRoute,
  maintenanceMessage = null,
}: {
  subRoute?: 'history' | 'permissions' | 'delete';
  maintenanceMessage?: string | null;
}) {
  const session = useSession();
  const queuedCards = useQueuedCards();
  const loginHistory = useLoginHistory();
  const saveNotificationPrefs = useSaveNotificationPrefs();
  const theme = useTheme();
  const authClient = useMemo(() => configuredAuthClient(), []);

  const [confirmAllSignOut, setConfirmAllSignOut] = useState(false);
  const [signOutState, setSignOutState] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [remindersPref, setRemindersPref] = useState(() => Boolean(session.data?.remindersEnabled));
  const [announcementsPref, setAnnouncementsPref] = useState(() => Boolean(session.data?.announcementsEnabled));

  useEffect(() => {
    setRemindersPref(Boolean(session.data?.remindersEnabled));
    setAnnouncementsPref(Boolean(session.data?.announcementsEnabled));
  }, [session.data?.remindersEnabled, session.data?.announcementsEnabled]);

  const isOffline = session.status === 'offline' || !navigator.onLine;
  const userId = session.data?.userId ?? null;
  const queuedCount = queuedCards.data?.length ?? 0;
  const supportCode = session.data?.supportCode ?? formatSupportCode(userId);

  if (subRoute === 'history') {
    const events = loginHistory.data ?? [];
    return (
      <AppShell
        title="Sign-in history"
        subtitle="12-month retention"
        showBack
        backTo="/settings"
        singleColumn
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-settings-history"
      >
        {(session.status === 'loading' || loginHistory.status === 'loading') && (
          <StatePanel kind="loading" title="Loading sign-in history" message="Checking recent sign-ins…" />
        )}
        {isOffline && (
          <StatePanel kind="offline" title="Offline" message="Connect to load sign-in history from the server." />
        )}
        {loginHistory.status === 'error' && loginHistory.error && (
          <StatePanel
            kind="error"
            title="Could not load sign-in history"
            message={loginHistory.error}
            onRetry={loginHistory.retry}
          />
        )}
        <section className="card">
          <h1>Sign-in history</h1>
          <p className="muted">Sadhana retains your sign-in history for 12 months for account security.</p>

          {loginHistory.status === 'ready' && events.length > 0 ? (
            <ul className="stack-sm" style={{ listStyle: 'none', margin: 0, padding: 0 }} data-testid="login-history-list">
              {events.map((entry) => (
                <li
                  key={entry.id}
                  className="card card--compact card--subtle"
                  data-testid={`login-event-${entry.id}`}
                >
                  <div className="row-between">
                    <strong>{entry.provider ? entry.provider.toUpperCase() : 'Sign-in'}</strong>
                    <span className="caption tabular-nums">{formatIstDateTime(entry.createdAt)} IST</span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            loginHistory.status !== 'loading' &&
            loginHistory.status !== 'error' &&
            !isOffline && (
              <StatePanel
                kind="empty"
                title="No sign-in history recorded yet"
                message="Recent sign-ins on this account will appear here."
                onRetry={loginHistory.retry}
              />
            )
          )}
        </section>
      </AppShell>
    );
  }

  if (subRoute === 'permissions') {
    const permissionState =
      typeof Notification !== 'undefined' ? Notification.permission : 'default';

    const updatePref = async (nextReminders: boolean, nextAnnouncements: boolean) => {
      setRemindersPref(nextReminders);
      setAnnouncementsPref(nextAnnouncements);
      const result = await saveNotificationPrefs.run({
        remindersEnabled: nextReminders,
        announcementsEnabled: nextAnnouncements,
      });
      if (result) {
        setRemindersPref(result.remindersEnabled);
        setAnnouncementsPref(result.announcementsEnabled);
        session.retry();
      }
    };

    return (
      <AppShell
        title="Notifications & storage"
        subtitle="Reminders, announcements & phone storage"
        showBack
        backTo="/settings"
        singleColumn
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-settings-permissions"
      >
        <section className="card">
          <div className="row-wrap">
            <Bell size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
            <h2>Notification preferences</h2>
          </div>
          <p className="caption">
            Reminders and announcements are controlled separately. Notifications never contain your name, batch, or score.
          </p>

          {saveNotificationPrefs.error && (
            <StatePanel kind="error" title="Could not update preferences" message={saveNotificationPrefs.error} />
          )}
          {saveNotificationPrefs.state === 'saved' && (
            <StatePanel kind="saved" title="Preferences saved" message="Your notification choices are updated." testId="prefs-saved" />
          )}

          <label className="check-row">
            <input
              type="checkbox"
              data-testid="settings-reminders-toggle"
              checked={remindersPref}
              disabled={isOffline || saveNotificationPrefs.state === 'saving'}
              onChange={(event) => { void updatePref(event.target.checked, announcementsPref); }}
            />
            <span className="check-row__text">
              <strong>Evening card reminders</strong>
              <span className="muted">7:00 PM, 9:00 PM, and 10:30 PM IST on days your card is not yet complete.</span>
            </span>
          </label>

          <label className="check-row">
            <input
              type="checkbox"
              data-testid="settings-announcements-toggle"
              checked={announcementsPref}
              disabled={isOffline || saveNotificationPrefs.state === 'saving'}
              onChange={(event) => { void updatePref(remindersPref, event.target.checked); }}
            />
            <span className="check-row__text">
              <strong>Center &amp; batch announcements</strong>
              <span className="muted">Alerts when your center in-charge or admin posts an update.</span>
            </span>
          </label>

          {permissionState === 'denied' && (
            <StatePanel
              kind="warning"
              title="Device notifications blocked"
              message="Allow notifications for Sadhana in your browser or Android app settings if you want push alerts."
            />
          )}
        </section>

        <section className="card">
          <h2>Phone storage</h2>
          <p className="muted">
            Unsent offline cards are stored locally on this phone keyed by your user ID until confirmed saved by the server. Queued items currently on this phone: <strong className="tabular-nums">{queuedCount}</strong>.
          </p>
        </section>
      </AppShell>
    );
  }

  if (subRoute === 'delete') {
    return <DeleteAccountScreen maintenanceMessage={maintenanceMessage} />;
  }

  const runSignOut = async (mode: 'local' | 'all-devices') => {
    setSignOutError(null);
    setSignOutState('working');
    try {
      await authClient.signOut(mode);
      localStorage.removeItem('sadhana.session-established');
      setSignOutState('done');
      navigateTo('/sign-in', true);
    } catch (cause) {
      setSignOutError(cause instanceof Error ? cause.message : 'Unable to sign out.');
      setSignOutState('error');
    }
  };

  const copySupportCode = async () => {
    if (!supportCode) return;
    try {
      await navigator.clipboard.writeText(supportCode);
      setCopiedCode(true);
    } catch {
      setCopiedCode(false);
    }
  };

  return (
    <AppShell
      title="You"
      subtitle="Install, account & preferences"
      showNav
      activeTab="settings"
      singleColumn
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-settings"
    >
      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline"
          message="Your existing session stays on this phone. Sign-out across all devices requires an internet connection."
        />
      )}

      {signOutState === 'error' && signOutError && (
        <StatePanel kind="error" title="Sign-out failed" message={signOutError} />
      )}

      {signOutState === 'done' && (
        <StatePanel kind="saved" title="Signed out" message="Your session on this device has been cleared." />
      )}

      <InstallGuideCard />

      <section className="card" aria-labelledby="appearance-heading">
        <div className="row-wrap">
          {theme.resolved === 'dark' ? (
            <Moon size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
          ) : (
            <Sun size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--gold-text)' }} />
          )}
          <h2 id="appearance-heading">Appearance</h2>
        </div>
        <div className="chip-group" role="group" aria-label="Theme preference">
          {(['system', 'light', 'dark'] as readonly ThemePreference[]).map((opt) => (
            <button
              key={opt}
              type="button"
              className="chip"
              data-testid={`theme-${opt}`}
              aria-pressed={theme.preference === opt}
              onClick={() => theme.setPreference(opt)}
            >
              {opt === 'system' ? 'System' : opt === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
      </section>

      <section className="card" aria-labelledby="account-links-heading">
        <h2 id="account-links-heading">Account &amp; legal</h2>
        <div className="stack-sm">
          <a
            className="btn btn--secondary"
            data-testid="settings-history"
            href="/settings/history"
            onClick={(event) => {
              event.preventDefault();
              navigateTo('/settings/history');
            }}
          >
            <History size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Login history</span>
          </a>
          <a
            className="btn btn--secondary"
            data-testid="settings-permissions"
            href="/settings/permissions"
            onClick={(event) => {
              event.preventDefault();
              navigateTo('/settings/permissions');
            }}
          >
            <ShieldCheck size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Notifications &amp; permissions</span>
          </a>
          <a
            className="btn btn--secondary"
            href="/announcements"
            onClick={(event) => {
              event.preventDefault();
              navigateTo('/announcements');
            }}
          >
            <Bell size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Updates &amp; announcements</span>
          </a>
          <div className="row-wrap">
            <a
              className="link-inline"
              href="/privacy"
              onClick={(event) => {
                event.preventDefault();
                navigateTo('/privacy');
              }}
            >
              <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Privacy Policy</span>
            </a>
            <a
              className="link-inline"
              href="/terms"
              onClick={(event) => {
                event.preventDefault();
                navigateTo('/terms');
              }}
            >
              <FileText size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Terms of Use</span>
            </a>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="support-heading">
        <h2 id="support-heading">App &amp; support</h2>
        <div className="row-between">
          <span className="muted">App version</span>
          <strong className="tabular-nums" data-testid="settings-app-version">{APP_VERSION}</strong>
        </div>
        <div className="row-between">
          <span className="muted">Support code</span>
          <div className="row-wrap">
            <strong className="tabular-nums" data-testid="settings-support-code">
              {supportCode ?? 'Unavailable'}
            </strong>
            {supportCode && (
              <button
                type="button"
                className="btn btn--ghost btn--icon"
                data-testid="copy-support-code"
                onClick={() => { void copySupportCode(); }}
              >
                <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{copiedCode ? 'Copied' : 'Copy'}</span>
              </button>
            )}
          </div>
        </div>
        <p className="caption">
          Share this support code with your center in-charge or administrator if you need help. It contains no personal name or email.
        </p>
      </section>

      <section className="card" aria-labelledby="signout-heading">
        <h2 id="signout-heading">Sign out</h2>
        {queuedCount > 0 && (
          <StatePanel
            kind="warning"
            title="Unsent offline cards on this phone"
            message={`You have ${queuedCount} unsent card(s) queued locally. Connect and sync before clearing all devices.`}
            testId="sign-out-queue-warning"
          />
        )}

        <button
          type="button"
          className="btn btn--secondary btn--full"
          data-testid="sign-out-local"
          disabled={signOutState === 'working'}
          onClick={() => { void runSignOut('local'); }}
        >
          <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>Sign out on this phone</span>
        </button>

        {!confirmAllSignOut ? (
          <button
            type="button"
            className="btn btn--secondary btn--full"
            data-testid="sign-out-all"
            disabled={signOutState === 'working' || isOffline}
            onClick={() => {
              if (queuedCount > 0) {
                setConfirmAllSignOut(true);
              } else {
                void runSignOut('all-devices');
              }
            }}
          >
            <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Sign out all devices</span>
          </button>
        ) : (
          <div className="banner banner--warning stack-sm" role="alert">
            <p>You have unsent offline cards. Are you sure you want to sign out on all devices?</p>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn--danger"
                data-testid="sign-out-all-confirm"
                onClick={() => { void runSignOut('all-devices'); }}
              >
                Confirm sign out all
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => setConfirmAllSignOut(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="delete-heading">
        <h2 id="delete-heading">Delete account</h2>
        <p className="muted">Permanently remove your Sadhana account and personal card history.</p>
        <button
          type="button"
          className="btn btn--danger btn--full"
          data-testid="settings-delete-account"
          onClick={() => navigateTo('/delete-account')}
        >
          <Trash2 size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>Delete my account</span>
        </button>
      </section>
    </AppShell>
  );
}

export function DeleteAccountScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const deleteAccount = useDeleteAccount();
  const authClient = useMemo(() => configuredAuthClient(), []);
  const emailAuthEnabled = import.meta.env.VITE_EMAIL_AUTH_ENABLED === 'true';
  const [provider, setProvider] = useState<'email' | 'google'>(() => (emailAuthEnabled ? 'email' : 'google'));
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [reauthToken, setReauthToken] = useState('');
  const [reauthStatus, setReauthStatus] = useState<'idle' | 'working' | 'ready'>('idle');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isOffline = session.status === 'offline' || !navigator.onLine;
  const android = Capacitor.getPlatform() === 'android';
  const hasReauth = provider === 'email' ? password.length >= 8 : reauthToken.length > 0;
  const canSubmit = confirmChecked && confirmPhrase.trim() === 'DELETE' && hasReauth && !isOffline;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('code') && !params.has('error') && !params.has('error_description')) return;
    let active = true;
    setProvider('google');
    setReauthStatus('working');
    void (async () => {
      const outcome = await completeWebOAuthCallback(window.location.search, window.location.hash);
      if (!active) return;
      if (outcome.status === 'error') {
        setReauthStatus('idle');
        setValidationError(outcome.message ?? 'Google verification failed.');
        return;
      }
      const client = getSupabaseClient();
      const refreshed = client ? await client.auth.getSession() : null;
      const freshToken = refreshed?.data.session?.access_token ?? '';
      if (freshToken) {
        setReauthToken(freshToken);
        setReauthStatus('ready');
      } else {
        setReauthStatus('idle');
      }
      window.history.replaceState(null, '', '/delete-account');
    })();
    return () => { active = false; };
  }, []);

  const handleGoogleReauth = async () => {
    setValidationError(null);
    if (isOffline) {
      setValidationError('Connect to the internet to verify your Google account.');
      return;
    }
    const client = getSupabaseClient();
    if (!client) {
      setValidationError('Account service is not configured.');
      return;
    }
    setReauthStatus('working');
    try {
      const prevSession = await client.auth.getSession();
      const prevToken = prevSession.data.session?.access_token ?? '';
      await authClient.signInWithGoogle(googleIntent(android, `${window.location.origin}/delete-account`));
      const nextSession = await client.auth.getSession();
      const nextToken = nextSession.data.session?.access_token ?? '';
      if (!nextToken || nextToken === prevToken) {
        setReauthStatus('idle');
        setValidationError('Google verification did not return a fresh session token. Try again.');
        return;
      }
      setReauthToken(nextToken);
      setReauthStatus('ready');
    } catch (cause) {
      setReauthStatus('idle');
      setValidationError(cause instanceof Error ? cause.message : 'Unable to verify Google account.');
    }
  };

  const submitDeletion = async () => {
    setValidationError(null);
    if (!canSubmit) {
      setValidationError('Complete all confirmation steps and verify your account first.');
      return;
    }
    setConfirmOpen(false);
    const result = await deleteAccount.run(
      provider === 'email'
        ? { provider: 'email', password, confirm: true }
        : { provider: 'google', reauthAccessToken: reauthToken, confirm: true },
    );
    if (result?.deleted) {
      setPassword('');
      setReauthToken('');
    }
  };

  const activeError = validationError ?? deleteAccount.error;

  return (
    <AppShell
      title="Delete account"
      subtitle="Permanent removal"
      showBack
      backTo="/settings"
      singleColumn
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-delete-account"
    >
      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline"
          message="Account deletion requires an active internet connection and fresh re-authentication."
        />
      )}

      {session.status === 'loading' && (
        <StatePanel kind="loading" title="Checking session" message="Verifying your signed-in account…" />
      )}

      <section className="card">
        <h1>Delete your Sadhana account</h1>
        <p className="muted">
          Deleting your account permanently removes your login, profile, daily sadhana cards, revisions, and consent records. An anonymous audit entry without your name or email is kept for compliance.
        </p>

        {deleteAccount.state === 'saved' && (
          <StatePanel
            kind="saved"
            title="Account deleted"
            message="Your account and personal data have been permanently deleted."
            testId="delete-account-saved"
          />
        )}

        {(deleteAccount.state === 'failed' || validationError) && activeError && (
          <StatePanel kind="error" title="Deletion failed" message={activeError} testId="delete-account-error" />
        )}

        <div className="chip-group" role="group" aria-label="Verification method">
          <button
            type="button"
            className="chip"
            aria-pressed={provider === 'email'}
            onClick={() => { setProvider('email'); setValidationError(null); }}
          >
            Verify with password
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={provider === 'google'}
            onClick={() => { setProvider('google'); setValidationError(null); }}
          >
            Verify with Google
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) {
              setValidationError('Complete all confirmation steps and verify your account.');
              return;
            }
            setValidationError(null);
            setConfirmOpen(true);
          }}
        >
          <label className="check-row">
            <input
              type="checkbox"
              data-testid="delete-confirm-checkbox"
              checked={confirmChecked}
              onChange={(event) => setConfirmChecked(event.target.checked)}
            />
            <span className="check-row__text">
              I understand this permanently deletes my account and all saved cards, and cannot be undone.
            </span>
          </label>

          <label className="field">
            <span className="field__label">Type DELETE to confirm</span>
            <input
              type="text"
              data-testid="delete-confirm-input"
              value={confirmPhrase}
              onChange={(event) => setConfirmPhrase(event.target.value)}
              placeholder="DELETE"
              autoComplete="off"
            />
          </label>

          {provider === 'email' ? (
            <label className="field">
              <span className="field__label">Confirm your password (re-authentication)</span>
              <input
                type="password"
                data-testid="delete-password-input"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                minLength={8}
              />
            </label>
          ) : (
            <div className="stack-sm">
              <button
                type="button"
                className="btn btn--secondary btn--full"
                data-testid="delete-google-reauth"
                disabled={reauthStatus === 'working' || isOffline}
                onClick={() => { void handleGoogleReauth(); }}
              >
                {reauthStatus === 'working'
                  ? 'Verifying Google account…'
                  : reauthStatus === 'ready'
                    ? 'Google account verified'
                    : 'Re-authenticate with Google'}
              </button>
            </div>
          )}

          <button
            type="submit"
            className="btn btn--danger btn--full"
            data-testid="delete-account-submit"
            disabled={!canSubmit || deleteAccount.state === 'saving'}
          >
            <Trash2 size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{deleteAccount.state === 'saving' ? 'Deleting…' : 'Permanently delete account'}</span>
          </button>
        </form>
      </section>

      <ConfirmDialog
        open={confirmOpen}
        title="Permanently delete account?"
        changes={[
          'Your authentication login and profile will be permanently deleted.',
          'All your daily sadhana cards, revisions, and consent records will be deleted.',
          'Only an anonymous audit log row without your name or email remains.',
        ]}
        confirmLabel="Yes, delete forever"
        confirmDisabled={deleteAccount.state === 'saving'}
        confirmTestId="delete-confirm-dialog-submit"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => { void submitDeletion(); }}
      />
    </AppShell>
  );
}
