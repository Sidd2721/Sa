import {
  describeBatchScoringRules,
  formatSupportCode,
  validatePassword,
} from '@sadhana/shared';
import {
  Award,
  Bell,
  Copy,
  Eye,
  EyeOff,
  FileText,
  History,
  KeyRound,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { configuredAuthClient } from '../auth/client';
import { APP_VERSION } from '../config';
import {
  useCompletePasswordChange,
  useDeleteAccount,
  useHomeSnapshot,
  useLoginHistory,
  useQueuedCards,
  useSaveNotificationPrefs,
  useSession,
  useToday,
} from '../data/hooks';
import { refreshLocalReminders } from '../notifications/localReminders';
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
  subRoute?: 'history' | 'permissions' | 'password' | 'delete';
  maintenanceMessage?: string | null;
}) {
  const session = useSession();
  const todayHook = useToday();
  const homeSnapshot = useHomeSnapshot();
  const queuedCards = useQueuedCards();
  const loginHistory = useLoginHistory();
  const saveNotificationPrefs = useSaveNotificationPrefs();
  const completePasswordChange = useCompletePasswordChange();
  const theme = useTheme();
  const authClient = useMemo(() => configuredAuthClient(), []);

  const [confirmAllSignOut, setConfirmAllSignOut] = useState(false);
  const [signOutState, setSignOutState] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const embeddedCommit = (import.meta.env as Record<string, string | undefined>).VITE_GIT_COMMIT?.trim() || '—';
  const [buildCommit, setBuildCommit] = useState<string>(embeddedCommit);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordFormError, setPasswordFormError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/version.json', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { commit?: string } | null) => {
        if (!active) return;
        const sha = typeof payload?.commit === 'string' && payload.commit.trim() ? payload.commit.trim() : '';
        if (sha) setBuildCommit(sha);
      })
      .catch(() => {
        // Keep embedded compile-time commit when offline or on native APK.
      });
    return () => {
      active = false;
    };
  }, []);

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
          <StatePanel kind="offline" title="Offline" message="Connect to load sign-in history." />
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
                    <span className="caption tabular-nums">{formatIstDateTime(entry.createdAt)}</span>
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
        void refreshLocalReminders(result.remindersEnabled, Boolean(todayHook.data?.isComplete)).catch(() => undefined);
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
              <span className="muted">7:00 PM, 9:00 PM, and 10:30 PM on days your card is not yet complete.</span>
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
            Unsent offline cards are stored locally on this phone keyed by your user ID until synced and confirmed. Queued items currently on this phone: <strong className="tabular-nums">{queuedCount}</strong>.
          </p>
        </section>
      </AppShell>
    );
  }

  if (subRoute === 'password') {
    const submitPasswordChange = async (event: React.FormEvent) => {
      event.preventDefault();
      setPasswordFormError(null);
      setPasswordSaved(false);
      const issues = validatePassword(newPassword);
      if (issues.length > 0) {
        setPasswordFormError(issues[0]!.message);
        return;
      }
      if (newPassword !== confirmPassword) {
        setPasswordFormError('New password and confirmation do not match.');
        return;
      }
      const ok = await completePasswordChange.run({ newPassword });
      if (ok) {
        setNewPassword('');
        setConfirmPassword('');
        setPasswordSaved(true);
      }
    };

    return (
      <AppShell
        title="Change password"
        subtitle="Update your sign-in password"
        showBack
        backTo="/settings"
        singleColumn
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-settings-password"
      >
        {isOffline && (
          <StatePanel kind="offline" title="Offline" message="Connect to the internet to change your password." />
        )}
        {passwordSaved && (
          <StatePanel
            kind="saved"
            title="Password updated"
            message="Your new password is active."
            testId="settings-password-saved"
          />
        )}
        {(passwordFormError || completePasswordChange.error) && (
          <StatePanel
            kind="error"
            title="Could not change password"
            message={passwordFormError ?? completePasswordChange.error ?? 'Please try again.'}
          />
        )}
        <section className="card">
          <div className="row-wrap">
            <KeyRound size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
            <h1>Change password</h1>
          </div>
          <form className="stack-md" onSubmit={(event) => { void submitPasswordChange(event); }} noValidate>
            <label className="field">
              <span className="field__label">New password</span>
              <div className="password-row">
                <input
                  data-testid="settings-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  disabled={isOffline || completePasswordChange.state === 'saving'}
                  onChange={(event) => setNewPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn btn--secondary password-toggle"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showNewPassword}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                >
                  {showNewPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  <span>{showNewPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
            </label>
            <label className="field">
              <span className="field__label">Confirm new password</span>
              <div className="password-row">
                <input
                  data-testid="settings-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  disabled={isOffline || completePasswordChange.state === 'saving'}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="btn btn--secondary password-toggle"
                  aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'}
                  aria-pressed={showConfirmPassword}
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                >
                  {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  <span>{showConfirmPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
            </label>
            <button
              type="submit"
              className="btn btn--primary btn--full"
              data-testid="settings-password-submit"
              disabled={isOffline || completePasswordChange.state === 'saving'}
            >
              {completePasswordChange.state === 'saving' ? 'Saving…' : 'Save new password'}
            </button>
          </form>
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
      title="Settings"
      subtitle="Install, account & preferences"
      showBack
      backTo="/"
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

      <section className="card" aria-labelledby="how-marks-work-heading" data-testid="settings-how-marks-work">
        <div className="row-between">
          <div className="row-wrap">
            <Award size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--gold-text)' }} />
            <h2 id="how-marks-work-heading">How marks work</h2>
          </div>
          {homeSnapshot.data?.profile.batchName && (
            <span className="badge badge--gold">{homeSnapshot.data.profile.batchName}</span>
          )}
        </div>
        {homeSnapshot.data?.batchSpec ? (
          <div className="stack-md">
            {describeBatchScoringRules(homeSnapshot.data.batchSpec).map((section) => (
              <div key={section.title} className="stack-sm">
                <strong className="field__label">{section.title}</strong>
                <ul className="stack-sm" style={{ margin: 0, paddingLeft: '1.15rem' }}>
                  {section.items.map((item) => (
                    <li key={item} className="caption">{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">
            {homeSnapshot.status === 'loading'
              ? 'Loading your batch scoring rules…'
              : 'Your batch rules appear here once your profile is assigned to a batch.'}
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="account-links-heading">
        <h2 id="account-links-heading">Account &amp; legal</h2>
        <div className="stack-sm">
          <a
            className="btn btn--secondary"
            data-testid="settings-change-password"
            href="/settings/password"
            onClick={(event) => {
              event.preventDefault();
              navigateTo('/settings/password');
            }}
          >
            <KeyRound size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Change password</span>
          </a>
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
          <span className="muted">Build commit</span>
          <strong className="tabular-nums" data-testid="settings-app-commit">{buildCommit}</strong>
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
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [confirmPhrase, setConfirmPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isOffline = session.status === 'offline' || !navigator.onLine;
  const canSubmit = confirmChecked && confirmPhrase.trim() === 'DELETE' && password.length >= 8 && !isOffline;

  const submitDeletion = async () => {
    setValidationError(null);
    if (!canSubmit) {
      setValidationError('Complete all confirmation steps and enter your password.');
      return;
    }
    setConfirmOpen(false);
    const result = await deleteAccount.run({
      provider: 'email',
      password,
      confirm: true,
    });
    if (result?.deleted) {
      setPassword('');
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

        <form
          className="stack-md"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) {
              setValidationError('Complete all confirmation steps and enter your password.');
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
