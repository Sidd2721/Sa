import {
  Bell,
  BookOpenCheck,
  FileText,
  History,
  LogOut,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { configuredAuthClient } from '../auth/client';
import { useDeleteAccount, useSession } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { InstallGuideCard } from '../ui/InstallGuideCard';
import { StatePanel } from '../ui/StatePanel';
import { readQueuedCardsForUser } from '../ui/cardModel';
import { navigateTo } from '../ui/navigation';

export function SettingsScreen({ subRoute }: { subRoute?: 'history' | 'permissions' | 'delete' }) {
  const session = useSession();
  const authClient = useMemo(() => configuredAuthClient(), []);
  const [queuedCount, setQueuedCount] = useState(0);
  const [confirmAllSignOut, setConfirmAllSignOut] = useState(false);
  const [signOutState, setSignOutState] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const isOffline = session.status === 'offline' || !navigator.onLine;
  const userId = session.data?.userId ?? null;

  useEffect(() => {
    let active = true;
    void (async () => {
      const items = await readQueuedCardsForUser(userId);
      if (active) setQueuedCount(items.length);
    })();
    return () => { active = false; };
  }, [userId]);

  if (subRoute === 'history') {
    return (
      <AppShell
        title="Sign-in history"
        subtitle="12-month retention"
        showBack
        backTo="/settings"
        singleColumn
        isOffline={isOffline}
        mainTestId="screen-settings-history"
      >
        {session.status === 'loading' && (
          <StatePanel kind="loading" title="Loading sign-in history" message="Checking recent sign-ins…" />
        )}
        {isOffline && (
          <StatePanel kind="offline" title="Offline" message="Connect to load sign-in history from the server." />
        )}
        <section className="card">
          <h1>Sign-in history</h1>
          <p className="muted">Sadhana retains your sign-in history for 12 months for account security.</p>
          <StatePanel
            kind="empty"
            title="Login history hook pending"
            message="The login_events data hook (useLoginHistory) is pending in apps/mobile/src/data/hooks.ts."
          />
        </section>
      </AppShell>
    );
  }

  if (subRoute === 'permissions') {
    return (
      <AppShell
        title="Permissions"
        subtitle="Notifications and device storage"
        showBack
        backTo="/settings"
        singleColumn
        isOffline={isOffline}
        mainTestId="screen-settings-permissions"
      >
        <section className="card">
          <div className="row-wrap">
            <Bell size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
            <h2>Notifications &amp; reminders</h2>
          </div>
          <p className="muted">
            When enabled, reminder notifications are sent at 7:00 PM, 9:00 PM, and 10:30 PM IST on days your card is not yet marked complete. Push messages contain no personal names or scores.
          </p>
          <p className="caption">
            Current reminder consent on session: <strong>{session.data?.remindersExplained ? 'Configured' : 'Not yet set'}</strong>.
          </p>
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
    return <DeleteAccountScreen />;
  }

  const runSignOut = async (mode: 'local' | 'all-devices') => {
    setSignOutError(null);
    setSignOutState('working');
    try {
      await authClient.signOut(mode);
      localStorage.removeItem('sadhana.session-established');
      setSignOutState('done');
      navigateTo('/');
    } catch (cause) {
      setSignOutError(cause instanceof Error ? cause.message : 'Unable to sign out.');
      setSignOutState('error');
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
            <span>Permissions</span>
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
            <span>Announcements</span>
          </a>
          <a
            className="btn btn--secondary"
            href="/syllabus"
            onClick={(event) => {
              event.preventDefault();
              navigateTo('/syllabus');
            }}
          >
            <BookOpenCheck size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Syllabus (Camp &amp; Vani)</span>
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

export function DeleteAccountScreen() {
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
