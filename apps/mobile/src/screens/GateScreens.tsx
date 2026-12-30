import {
  computedAge,
  validateBirthDate,
  validateFullName,
  validatePassword,
  type Gate,
} from '@sadhana/shared';
import { Bell, CheckCircle2, Clock, ExternalLink, Eye, EyeOff, FileText, KeyRound, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { configuredAuthClient } from '../auth/client';
import { StateMessage } from '../components/StateMessage';
import {
  useAcknowledgePost,
  useAnnouncement,
  useAnnouncements,
  useCompletePasswordChange,
  useSaveConsent,
  useSaveNotificationPrefs,
  useSaveProfile,
  useSession,
  useSubmitGuardian,
} from '../data/hooks';
import { refreshLocalReminders } from '../notifications/localReminders';
import { AppShell } from '../ui/AppShell';
import { StatePanel } from '../ui/StatePanel';
import { navigateTo } from '../ui/navigation';
import { isSafeHttpsUrl, SafeTextWithLinks } from '../ui/safeLinks';

export function GateScreen({
  gate,
  maintenanceMessage = null,
}: {
  gate: Exclude<Gate, 'sign-in' | 'today'>;
  maintenanceMessage?: string | null;
}) {
  const session = useSession();
  const saveProfile = useSaveProfile();
  const saveConsent = useSaveConsent();
  const saveNotificationPrefs = useSaveNotificationPrefs();
  const submitGuardian = useSubmitGuardian();
  const completePasswordChange = useCompletePasswordChange();
  const authClient = useMemo(() => configuredAuthClient(), []);

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmNewPassword, setShowConfirmNewPassword] = useState(false);
  const [passwordChangeError, setPasswordChangeError] = useState<string | null>(null);

  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [termsChecked, setTermsChecked] = useState(false);
  const [remindersChecked, setRemindersChecked] = useState(false);
  const [announcementsChecked, setAnnouncementsChecked] = useState(true);
  const [consentError, setConsentError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneSharingConsent, setPhoneSharingConsent] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [guardianName, setGuardianName] = useState('');
  const [guardianContact, setGuardianContact] = useState('');
  const [guardianError, setGuardianError] = useState<string | null>(null);

  const [gateRemindersPref, setGateRemindersPref] = useState(true);
  const [gateAnnouncementsPref, setGateAnnouncementsPref] = useState(true);
  const [remindersError, setRemindersError] = useState<string | null>(null);
  const [gateSubmitting, setGateSubmitting] = useState(false);

  const isOffline = session.status === 'offline' || !navigator.onLine;
  const reqVersion = session.data?.requiredLegalConsentVersion ?? 'v1';

  const copy: Record<typeof gate, [string, string]> = {
    'change-password': ['Set your password', 'Your account uses a temporary password. Choose a new password to continue.'],
    consent: ['Review terms', 'Please review the current Privacy Policy and Terms of Use before continuing.'],
    profile: ['Your profile', 'Add your full name and birth date.'],
    guardian: ['Guardian confirmation', 'An in-charge must confirm guardian consent before approval.'],
    pending: ['Waiting for approval', 'Your account is pending approval by your center.'],
    blocked: ['Account unavailable', 'This account is suspended, expired, or blocked. Contact your center.'],
    reminders: ['Notification choices', 'Choose whether Sadhana may send daily reminders and center announcements.'],
  };
  const [title, message] = copy[gate];

  const handleSignOutEscape = async () => {
    try {
      await authClient.signOut('local');
      localStorage.removeItem('sadhana.session-established');
      navigateTo('/sign-in', true);
    } catch {
      // Ignore sign-out errors on fallback escape button.
    }
  };

  if (gate === 'change-password') {
    const handlePasswordSubmit = async (event: React.FormEvent) => {
      event.preventDefault();
      setPasswordChangeError(null);
      if (isOffline) {
        setPasswordChangeError('Connect to the internet to update your password.');
        return;
      }
      const issues = validatePassword(newPassword, confirmNewPassword);
      if (issues.length > 0) {
        setPasswordChangeError(issues[0]!.message);
        return;
      }
      setGateSubmitting(true);
      try {
        const ok = await completePasswordChange.run({ newPassword });
        if (ok) {
          setNewPassword('');
          setConfirmNewPassword('');
          session.retry();
        }
      } finally {
        setGateSubmitting(false);
      }
    };

    const busy = gateSubmitting || completePasswordChange.state === 'saving';

    return (
      <AppShell
        title={title}
        subtitle="Account security"
        singleColumn
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-change-password"
      >
        {isOffline && (
          <StatePanel
            kind="offline"
            title="Offline"
            message="Connect to the internet to change your temporary password."
          />
        )}

        <section className="card">
          <div className="row-wrap">
            <KeyRound size={22} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
            <h1>{title}</h1>
          </div>
          <StateMessage state="ready" message={message} />

          {passwordChangeError && <StateMessage state="error" message={passwordChangeError} />}
          {completePasswordChange.error && <StateMessage state="error" message={completePasswordChange.error} />}
          {completePasswordChange.state === 'saved' && (
            <StatePanel kind="saved" title="Password updated" message="Continuing setup…" testId="change-password-saved" />
          )}

          <form className="stack-md" onSubmit={(event) => { void handlePasswordSubmit(event); }} noValidate>
            <label className="field">
              <span className="field__label">New password</span>
              <div className="password-row">
                <input
                  data-testid="change-password-input"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="btn btn--secondary password-toggle"
                  data-testid="change-password-toggle"
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showNewPassword}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                >
                  {showNewPassword ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
                  <span>{showNewPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
              <span className="caption">At least 8 characters.</span>
            </label>

            <label className="field">
              <span className="field__label">Confirm new password</span>
              <div className="password-row">
                <input
                  data-testid="change-confirm-input"
                  type={showConfirmNewPassword ? 'text' : 'password'}
                  value={confirmNewPassword}
                  onChange={(event) => setConfirmNewPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="btn btn--secondary password-toggle"
                  data-testid="change-confirm-toggle"
                  aria-label={showConfirmNewPassword ? 'Hide confirm password' : 'Show confirm password'}
                  aria-pressed={showConfirmNewPassword}
                  onClick={() => setShowConfirmNewPassword((prev) => !prev)}
                >
                  {showConfirmNewPassword ? <EyeOff size={18} strokeWidth={1.75} aria-hidden="true" /> : <Eye size={18} strokeWidth={1.75} aria-hidden="true" />}
                  <span>{showConfirmNewPassword ? 'Hide' : 'Show'}</span>
                </button>
              </div>
            </label>

            <button
              type="submit"
              className="btn btn--gold btn--full"
              data-testid="change-password-submit"
              disabled={busy || isOffline}
            >
              {busy ? 'Updating…' : 'Save new password'}
            </button>
          </form>

          <div className="row-wrap">
            <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
              Sign out
            </button>
            <button type="button" className="btn btn--ghost" data-testid="gate-delete-account" onClick={() => navigateTo('/delete-account')}>
              Delete account
            </button>
          </div>
        </section>
      </AppShell>
    );
  }

  if (gate === 'consent') {
    const prevVersion = session.data?.legalConsentVersion;
    const isReconsent = Boolean(prevVersion && prevVersion !== reqVersion);

    const submitConsent = async () => {
      setConsentError(null);
      if (!privacyChecked || !termsChecked) {
        setConsentError('Please agree to both the Privacy Policy and Terms of Use to continue.');
        return;
      }
      if (isOffline) {
        setConsentError('Connect to the internet to record your consent.');
        return;
      }
      setGateSubmitting(true);
      try {
        const okPrivacy = await saveConsent.run({ kind: 'privacy', version: reqVersion, granted: true });
        if (!okPrivacy) return;
        const okTerms = await saveConsent.run({ kind: 'terms', version: reqVersion, granted: true });
        if (!okTerms) return;
        const okReminders = await saveConsent.run({ kind: 'reminders', version: reqVersion, granted: remindersChecked });
        if (!okReminders) return;
        const okAnnouncements = await saveConsent.run({
          kind: 'announcements',
          version: reqVersion,
          granted: announcementsChecked,
        });
        if (okAnnouncements) session.retry();
      } finally {
        setGateSubmitting(false);
      }
    };

    return (
      <AppShell
        title={title}
        subtitle={`Version ${reqVersion}`}
        singleColumn
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-consent"
      >
        {isOffline && (
          <StatePanel kind="offline" title="Offline" message="Recording legal consent requires an internet connection." />
        )}

        {isReconsent && (
          <StatePanel
            kind="warning"
            title="Policy update requires new consent"
            message={`Our policies updated from ${prevVersion} to ${reqVersion}. Please review and confirm to continue.`}
            testId="reconsent-notice"
          />
        )}

        <section className="card">
          <h1>{title}</h1>
          <StateMessage state="ready" message={message} />

          <div className="row-wrap">
            <a
              href="/privacy"
              className="btn btn--secondary"
              onClick={(event) => {
                event.preventDefault();
                navigateTo('/privacy');
              }}
            >
              <FileText size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Read Privacy Policy</span>
            </a>
            <a
              href="/terms"
              className="btn btn--secondary"
              onClick={(event) => {
                event.preventDefault();
                navigateTo('/terms');
              }}
            >
              <FileText size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>Read Terms of Use</span>
            </a>
          </div>

          {consentError && <StateMessage state="error" message={consentError} />}
          {saveConsent.error && <StateMessage state="error" message={saveConsent.error} />}
          {saveConsent.state === 'saved' && (
            <StatePanel kind="saved" title="Consent saved" message="Continuing setup…" testId="consent-save-state" />
          )}

          <label className="check-row">
            <input
              data-testid="privacy-consent"
              type="checkbox"
              checked={privacyChecked}
              onChange={(event) => setPrivacyChecked(event.target.checked)}
              required
            />
            <span className="check-row__text">
              <strong>I agree to Privacy</strong>
              <span className="muted">Required to create and save your daily sadhana card.</span>
            </span>
          </label>

          <label className="check-row">
            <input
              data-testid="terms-consent"
              type="checkbox"
              checked={termsChecked}
              onChange={(event) => setTermsChecked(event.target.checked)}
              required
            />
            <span className="check-row__text">
              <strong>I agree to Terms</strong>
              <span className="muted">Required to participate in your center’s sadhana program.</span>
            </span>
          </label>

          <label className="check-row">
            <input
              data-testid="reminders-consent"
              type="checkbox"
              checked={remindersChecked}
              onChange={(event) => setRemindersChecked(event.target.checked)}
            />
            <span className="check-row__text">
              <strong>Allow evening reminders (optional)</strong>
              <span className="muted">Reminders at 7:00 PM, 9:00 PM, and 10:30 PM IST when today’s card is incomplete.</span>
            </span>
          </label>

          <label className="check-row">
            <input
              data-testid="announcements-consent"
              type="checkbox"
              checked={announcementsChecked}
              onChange={(event) => setAnnouncementsChecked(event.target.checked)}
            />
            <span className="check-row__text">
              <strong>Allow center announcements (optional)</strong>
              <span className="muted">Receive notifications when your center or batch posts updates.</span>
            </span>
          </label>

          <button
            data-testid="consent-continue"
            type="button"
            className="btn btn--gold btn--full"
            disabled={gateSubmitting || saveConsent.state === 'saving' || isOffline}
            onClick={() => { void submitConsent(); }}
          >
            {gateSubmitting || saveConsent.state === 'saving' ? 'Saving…' : 'Continue'}
          </button>

          <div className="row-wrap">
            <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
              Sign out
            </button>
            <button type="button" className="btn btn--ghost" data-testid="gate-delete-account" onClick={() => navigateTo('/delete-account')}>
              Delete account
            </button>
          </div>
        </section>
      </AppShell>
    );
  }

  if (gate === 'profile') {
    const birthIssues = birthDate ? validateBirthDate(birthDate) : [];
    const age = birthDate && birthIssues.length === 0 ? computedAge(birthDate) : null;

    const handleProfileSubmit = async (event: React.FormEvent) => {
      event.preventDefault();
      setProfileError(null);
      const nameIssues = validateFullName(fullName);
      if (nameIssues.length > 0) {
        setProfileError(nameIssues[0]!.message);
        return;
      }
      const dateIssues = validateBirthDate(birthDate);
      if (dateIssues.length > 0) {
        setProfileError(dateIssues[0]!.message);
        return;
      }
      if (phone.trim() && !phoneSharingConsent) {
        setProfileError('Tick the phone-sharing consent box to save your optional phone number, or leave phone blank.');
        return;
      }
      const ok = await saveProfile.run({
        fullName: fullName.trim(),
        birthDate,
        phone: phone.trim(),
        phoneSharingConsent,
      });
      if (ok) session.retry();
    };

    return (
      <AppShell
        title={title}
        subtitle="Account setup"
        singleColumn
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-profile"
      >
        {isOffline && (
          <StatePanel
            kind="offline"
            title="Offline"
            message="Profile updates require an internet connection to save to your account."
          />
        )}

        <section className="card">
          <h1>{title}</h1>
          <StateMessage state="ready" message={message} />

          {profileError && <StateMessage state="error" message={profileError} />}
          {saveProfile.error && <StateMessage state="error" message={saveProfile.error} />}
          {saveProfile.state === 'saved' && (
            <StatePanel
              kind="saved"
              title="Profile saved"
              message="Your profile has been updated."
              testId="profile-save-state"
            />
          )}

          <form className="stack-md" onSubmit={(event) => { void handleProfileSubmit(event); }} noValidate>
            <label className="field">
              <span className="field__label">Name</span>
              <input
                data-testid="profile-name"
                type="text"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
                placeholder="2 to 80 characters"
              />
            </label>

            <label className="field">
              <span className="field__label">Birth date</span>
              <input
                data-testid="profile-birth-date"
                type="date"
                value={birthDate}
                onChange={(event) => setBirthDate(event.target.value)}
                required
                autoComplete="bday"
              />
              <span className="caption" data-testid="profile-computed-age">
                {age === null
                  ? 'Used to check whether guardian confirmation is required.'
                  : age < 18
                    ? `Computed age: ${age} years (under 18 — guardian confirmation will be required).`
                    : `Computed age: ${age} years.`}
              </span>
            </label>

            <label className="field">
              <span className="field__label">Phone (optional)</span>
              <input
                data-testid="profile-phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                autoComplete="tel"
                inputMode="tel"
                placeholder="Optional phone number"
              />
            </label>

            <label className="check-row">
              <input
                data-testid="phone-sharing-consent"
                type="checkbox"
                checked={phoneSharingConsent}
                onChange={(event) => setPhoneSharingConsent(event.target.checked)}
              />
              <span className="check-row__text">
                <strong>I consent to phone sharing</strong>
                <span className="muted">
                  Optional and separate: shares your phone number only with your center in-charge and admins.
                </span>
              </span>
            </label>

            <button
              data-testid="profile-save"
              type="submit"
              className="btn btn--gold btn--full"
              disabled={saveProfile.state === 'saving' || isOffline}
            >
              {saveProfile.state === 'saving' ? 'Saving…' : 'Save profile'}
            </button>
          </form>

          <div className="row-wrap">
            <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
              Sign out
            </button>
            <button type="button" className="btn btn--ghost" data-testid="gate-delete-account" onClick={() => navigateTo('/delete-account')}>
              Delete account
            </button>
          </div>
        </section>
      </AppShell>
    );
  }

  if (gate === 'guardian') {
    const handleGuardianSubmit = async () => {
      setGuardianError(null);
      if (guardianName.trim().length < 2 || guardianName.trim().length > 80) {
        setGuardianError('Enter your parent or guardian’s full name (2 to 80 characters).');
        return;
      }
      if (guardianContact.trim().length < 5) {
        setGuardianError('Enter a valid phone number or email for your guardian.');
        return;
      }
      const ok = await submitGuardian.run({ name: guardianName, contact: guardianContact });
      if (ok) session.retry();
    };

    return (
      <AppShell
        title={title}
        subtitle="Under-18 approval step"
        singleColumn
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-guardian"
      >
        {isOffline && (
          <StatePanel kind="offline" title="Offline" message="Connect to the internet to submit or check guardian confirmation status." />
        )}

        <section className="card">
          <h1>{title}</h1>
          <StateMessage state="ready" message={message} />
          <p className="muted">
            Because you are under 18, Sadhana requires a center in-charge to speak with your parent or guardian and confirm consent before activating your account.
          </p>

          {guardianError && <StateMessage state="error" message={guardianError} />}
          {submitGuardian.error && <StateMessage state="error" message={submitGuardian.error} />}
          {submitGuardian.state === 'saved' && (
            <StatePanel
              kind="saved"
              title="Guardian details submitted"
              message="Your center in-charge can now confirm guardian consent."
              testId="guardian-save-state"
            />
          )}

          <label className="field">
            <span className="field__label">Guardian name</span>
            <input
              data-testid="guardian-name"
              type="text"
              value={guardianName}
              onChange={(event) => setGuardianName(event.target.value)}
              minLength={2}
              maxLength={80}
              required
            />
          </label>

          <label className="field">
            <span className="field__label">Guardian contact</span>
            <input
              data-testid="guardian-contact"
              type="text"
              value={guardianContact}
              onChange={(event) => setGuardianContact(event.target.value)}
              placeholder="Phone number or email"
              required
            />
          </label>

          <button
            data-testid="guardian-continue"
            type="button"
            className="btn btn--gold btn--full"
            disabled={submitGuardian.state === 'saving' || isOffline}
            onClick={() => { void handleGuardianSubmit(); }}
          >
            {submitGuardian.state === 'saving' ? 'Submitting…' : 'Submit for confirmation'}
          </button>

          <button type="button" className="btn btn--secondary btn--full" onClick={session.retry}>
            <RefreshCw size={18} strokeWidth={1.75} aria-hidden="true" />
            <span>Refresh approval status</span>
          </button>

          <div className="row-wrap">
            <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
              Sign out
            </button>
            <button type="button" className="btn btn--ghost" data-testid="gate-delete-account" onClick={() => navigateTo('/delete-account')}>
              Delete account
            </button>
          </div>
        </section>
      </AppShell>
    );
  }

  if (gate === 'reminders') {
    const saveChoices = async (reminders: boolean, announcements: boolean) => {
      setRemindersError(null);
      if (isOffline) {
        setRemindersError('Connect to the internet to save your notification preferences.');
        return;
      }
      setGateSubmitting(true);
      try {
        const okRem = await saveConsent.run({ kind: 'reminders', version: reqVersion, granted: reminders });
        if (!okRem) return;
        const okAnn = await saveConsent.run({ kind: 'announcements', version: reqVersion, granted: announcements });
        if (!okAnn) return;
        await saveNotificationPrefs.run({
          remindersEnabled: reminders,
          announcementsEnabled: announcements,
        });
        void refreshLocalReminders(reminders, false).catch(() => undefined);
        session.retry();
      } finally {
        setGateSubmitting(false);
      }
    };

    const permissionState =
      typeof Notification !== 'undefined' ? Notification.permission : 'default';
    const busy = gateSubmitting || saveConsent.state === 'saving' || saveNotificationPrefs.state === 'saving';

    return (
      <AppShell
        title={title}
        subtitle="Reminders & announcements"
        singleColumn
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-reminders"
      >
        <section className="card" data-testid="reminders-choice">
          <div className="row-wrap">
            <Bell size={22} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
            <h1>{title}</h1>
          </div>
          <StateMessage state="ready" message={message} />
          <p className="caption">
            Notifications never include your name, batch, or score. You can change either preference anytime in Settings.
          </p>

          <label className="check-row">
            <input
              type="checkbox"
              data-testid="reminders-pref-checkbox"
              checked={gateRemindersPref}
              onChange={(event) => setGateRemindersPref(event.target.checked)}
            />
            <span className="check-row__text">
              <strong>Daily card reminders</strong>
              <span className="muted">
                Sent at 7:00 PM, 9:00 PM, and 10:30 PM IST only if today’s card is not yet marked complete.
              </span>
            </span>
          </label>

          <label className="check-row">
            <input
              type="checkbox"
              data-testid="announcements-pref-checkbox"
              checked={gateAnnouncementsPref}
              onChange={(event) => setGateAnnouncementsPref(event.target.checked)}
            />
            <span className="check-row__text">
              <strong>Center &amp; batch announcements</strong>
              <span className="muted">
                Receive push updates when your center in-charge or admin posts an announcement.
              </span>
            </span>
          </label>

          {permissionState === 'denied' && (
            <StatePanel
              kind="warning"
              title="Notifications blocked in browser or phone settings"
              message="Sadhana works without notifications. If you want alerts later, allow notifications for Sadhana in your browser or Android app settings."
              testId="reminders-permission-denied"
            />
          )}

          {remindersError && <StateMessage state="error" message={remindersError} />}
          {saveConsent.error && <StateMessage state="error" message={saveConsent.error} />}
          {saveNotificationPrefs.error && <StateMessage state="error" message={saveNotificationPrefs.error} />}

          <button
            data-testid="reminders-continue"
            type="button"
            className="btn btn--gold btn--full"
            disabled={busy || isOffline}
            onClick={() => { void saveChoices(gateRemindersPref, gateAnnouncementsPref); }}
          >
            {busy ? 'Saving…' : 'Save & continue'}
          </button>

          <button
            data-testid="reminders-not-now"
            type="button"
            className="btn btn--secondary btn--full"
            disabled={busy || isOffline}
            onClick={() => { void saveChoices(false, false); }}
          >
            Skip notifications for now
          </button>

          <div className="row-wrap">
            <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
              Sign out
            </button>
            <button type="button" className="btn btn--ghost" data-testid="gate-delete-account" onClick={() => navigateTo('/delete-account')}>
              Delete account
            </button>
          </div>
        </section>
      </AppShell>
    );
  }

  if (gate === 'blocked') {
    const exactStatus = session.data?.status;
    const statusDescription =
      exactStatus === 'suspended'
        ? 'Your account is currently suspended. Please reach out to your center in-charge for help.'
        : exactStatus === 'expired'
          ? 'Your center access window has expired. Ask your center in-charge to extend your access date.'
          : message;

    return (
      <AppShell
        title={title}
        subtitle="Account status"
        singleColumn
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-blocked"
      >
        <section className="card">
          <div className="row-between">
            <div className="row-wrap">
              <Lock size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--danger)' }} />
              <h1>{title}</h1>
            </div>
            <span className="badge badge--danger">{exactStatus ?? 'blocked'}</span>
          </div>
          <StateMessage state="ready" message={statusDescription} />
          <button
            data-testid="blocked-continue"
            type="button"
            className="btn btn--secondary btn--full"
            onClick={session.retry}
          >
            Continue
          </button>
          <div className="row-wrap">
            <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
              Sign out
            </button>
            <button type="button" className="btn btn--ghost" data-testid="gate-delete-account" onClick={() => navigateTo('/delete-account')}>
              Delete account
            </button>
          </div>
        </section>
      </AppShell>
    );
  }

  // gate === 'pending'
  const isUninvited = !session.data?.centerId;
  const pendingMessage = isUninvited
    ? 'This account authenticated, but your email is not invited to a center yet.'
    : message;

  return (
    <AppShell
      title={title}
      subtitle="Center approval"
      singleColumn
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-pending"
    >
      <section className="card">
        <div className="row-between">
          <div className="row-wrap">
            <Clock size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--kumkum)' }} />
            <h1>{title}</h1>
          </div>
          <span className="badge badge--kumkum">Pending</span>
        </div>
        <div data-testid={isUninvited ? 'pending-uninvited-reason' : 'pending-approval-reason'}>
          <StateMessage state="ready" message={pendingMessage} />
        </div>
        <p className="muted">
          {isUninvited
            ? 'Ask your center in-charge or administrator to invite this email address, then tap Continue — or sign out to try a different account.'
            : 'Once your center in-charge approves your profile and assigns your batch, tap below to enter Today’s card.'}
        </p>
        <button
          data-testid="pending-continue"
          type="button"
          className="btn btn--gold btn--full"
          onClick={session.retry}
        >
          Continue
        </button>
        {isUninvited && (
          <button
            data-testid="pending-sign-out-switch"
            type="button"
            className="btn btn--secondary btn--full"
            onClick={() => { void handleSignOutEscape(); }}
          >
            Sign out &amp; try another account
          </button>
        )}
        <div className="row-wrap">
          <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
            Sign out
          </button>
          <button type="button" className="btn btn--ghost" data-testid="gate-delete-account" onClick={() => navigateTo('/delete-account')}>
            Delete account
          </button>
        </div>
      </section>
    </AppShell>
  );
}

export function AnnouncementScreen({
  postId,
  pauseAnnouncements = false,
  maintenanceMessage = null,
}: {
  postId: string | null;
  pauseAnnouncements?: boolean;
  maintenanceMessage?: string | null;
}) {
  const session = useSession();
  const singlePost = useAnnouncement(postId);
  const allPosts = useAnnouncements();
  const ackMutation = useAcknowledgePost();
  const [filter, setFilter] = useState<'all' | 'active'>('active');
  const [ackedLocalIds, setAckedLocalIds] = useState<ReadonlySet<string>>(() => new Set());

  const isOffline =
    session.status === 'offline' ||
    (postId ? singlePost.status === 'offline' : allPosts.status === 'offline') ||
    !navigator.onLine;

  const selectedPost = singlePost.data;
  const listPosts = allPosts.data ?? [];
  const visiblePosts = filter === 'active' ? listPosts.filter((p) => !p.deleted) : listPosts;

  const handleAck = async (id: string) => {
    const ok = await ackMutation.run({ postId: id });
    if (ok) {
      setAckedLocalIds((prev) => new Set([...prev, id]));
      if (postId) singlePost.retry();
      else allPosts.retry();
    }
  };

  const singlePostSafeLink = isSafeHttpsUrl(selectedPost?.linkUrl);

  return (
    <AppShell
      title={selectedPost ? (selectedPost.deleted ? 'Announcement removed' : selectedPost.title) : 'Updates'}
      subtitle="Center and batch announcements"
      showBack
      backTo="/"
      showNav
      activeTab="updates"
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-announcement"
    >
      {pauseAnnouncements && (
        <StatePanel
          kind="warning"
          title="Announcement alerts paused"
          message="Push notifications for new announcements are temporarily paused by your administrator. Cached and published posts remain readable here."
          testId="announcements-paused-banner"
        />
      )}

      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline updates"
          message="Showing announcements already cached on this phone."
        />
      )}

      {postId ? (
        singlePost.status === 'loading' ? (
          <StatePanel kind="loading" title="Loading announcement" message="Fetching announcement details…" />
        ) : singlePost.status === 'error' ? (
          <StatePanel
            kind="error"
            title="Could not load announcement"
            message={singlePost.error ?? 'Unable to load this announcement right now.'}
            onRetry={singlePost.retry}
          />
        ) : !selectedPost || selectedPost.deleted ? (
          <StatePanel
            kind="empty"
            title="Announcement unavailable"
            message={
              singlePost.lockedReason ??
              'This announcement was deleted or is no longer accessible to your account.'
            }
            testId="announcement-unavailable"
            onRetry={singlePost.retry}
          >
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn--secondary"
                data-testid="announcement-back-list"
                onClick={() => navigateTo('/announcements')}
              >
                View all updates
              </button>
            </div>
          </StatePanel>
        ) : (
          <article className="card" data-testid="announcement-detail">
            <div className="row-between">
              <h1>{selectedPost.title}</h1>
              {(selectedPost.acked || ackedLocalIds.has(selectedPost.id)) && (
                <span className="badge badge--saved" data-testid="post-acknowledged-badge">
                  <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>Acknowledged</span>
                </span>
              )}
            </div>
            <p className="caption tabular-nums">Published {selectedPost.publishAt.slice(0, 10)}</p>
            <p style={{ whiteSpace: 'pre-wrap' }}>
              <SafeTextWithLinks text={selectedPost.body} />
            </p>
            {singlePostSafeLink && (
              <a
                href={singlePostSafeLink}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn--secondary"
                data-testid="announcement-external-link"
              >
                <ExternalLink size={18} strokeWidth={1.75} aria-hidden="true" />
                <span>Open attached link</span>
              </a>
            )}
            {ackMutation.error && <StateMessage state="error" message={ackMutation.error} />}
            {!(selectedPost.acked || ackedLocalIds.has(selectedPost.id)) && (
              <button
                type="button"
                className="btn btn--gold"
                data-testid="acknowledge-post"
                disabled={ackMutation.state === 'saving' || isOffline}
                onClick={() => { void handleAck(selectedPost.id); }}
              >
                <CheckCircle2 size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>{ackMutation.state === 'saving' ? 'Saving…' : 'Acknowledge'}</span>
              </button>
            )}
          </article>
        )
      ) : (
        <section className="stack-md">
          <div className="row-between">
            <h1>Updates</h1>
            <div className="chip-group" role="group" aria-label="Channel filter">
              <button
                type="button"
                className="chip"
                aria-pressed={filter === 'active'}
                onClick={() => setFilter('active')}
              >
                Active
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
              >
                All
              </button>
            </div>
          </div>

          {allPosts.status === 'loading' && (
            <StatePanel kind="loading" title="Loading updates" message="Checking for center announcements…" />
          )}

          {allPosts.status === 'error' && allPosts.error && (
            <StatePanel
              kind="error"
              title="Could not sync updates"
              message={allPosts.error}
              onRetry={allPosts.retry}
            />
          )}

          {allPosts.status !== 'loading' && visiblePosts.length === 0 ? (
            <StatePanel
              kind="empty"
              title="No announcements yet"
              message="Announcements from your center in-charge or administrator will appear here."
              onRetry={allPosts.retry}
            />
          ) : (
            visiblePosts.map((post) => {
              const postLink = isSafeHttpsUrl(post.linkUrl);
              const isAcked = Boolean(post.acked || ackedLocalIds.has(post.id));
              return (
                <article key={post.id} className="card" data-testid={`announcement-card-${post.id}`}>
                  <div className="row-between">
                    <h2>{post.deleted ? 'Announcement removed' : post.title}</h2>
                    {!post.deleted && isAcked && (
                      <span className="badge badge--saved">
                        <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />
                        <span>Acknowledged</span>
                      </span>
                    )}
                  </div>
                  <p className="caption tabular-nums">{post.publishAt.slice(0, 10)}</p>
                  <p style={{ whiteSpace: 'pre-wrap' }}>
                    {post.deleted ? (
                      'This announcement was removed by staff.'
                    ) : (
                      <SafeTextWithLinks text={post.body} />
                    )}
                  </p>
                  {!post.deleted && postLink && (
                    <a
                      href={postLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link-inline"
                    >
                      <ExternalLink size={16} strokeWidth={1.75} aria-hidden="true" />
                      <span>Open link</span>
                    </a>
                  )}
                  {!post.deleted && (
                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn--secondary"
                        onClick={() => navigateTo(`/announcements?postId=${encodeURIComponent(post.id)}`)}
                      >
                        Open
                      </button>
                      {!isAcked && (
                        <button
                          type="button"
                          className="btn btn--gold"
                          disabled={ackMutation.state === 'saving' || isOffline}
                          onClick={() => { void handleAck(post.id); }}
                        >
                          <CheckCircle2 size={18} strokeWidth={1.75} aria-hidden="true" />
                          <span>Acknowledge</span>
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}
    </AppShell>
  );
}

export function PrivacyPage({
  terms = false,
  maintenanceMessage = null,
}: {
  terms?: boolean;
  maintenanceMessage?: string | null;
}) {
  return (
    <AppShell
      title={terms ? 'Terms of Use' : 'Privacy Policy'}
      subtitle="Sadhana app information"
      showBack
      backTo="/"
      singleColumn
      maintenanceMessage={maintenanceMessage}
      mainTestId={terms ? 'page-terms' : 'page-privacy'}
    >
      {terms ? (
        <article className="card stack-md">
          <h1>Terms of Use</h1>
          <p className="muted">
            Sadhana is an invitation-only daily practice companion. Access is granted by your center in-charge or administrator and may include an access expiry date.
          </p>
          <section className="stack-sm">
            <h2>1. Accounts &amp; approval</h2>
            <p>
              Accounts start as pending until verified and approved by your center. Users under 18 require guardian consent confirmation by a center in-charge before activation.
            </p>
          </section>
          <section className="stack-sm">
            <h2>2. Daily cards &amp; dates</h2>
            <p>
              Card dates follow India Standard Time (Asia/Kolkata). Devotees can enter or edit today’s card and the previous two days; older dates can only be unlocked by an authorized in-charge.
            </p>
          </section>
          <section className="stack-sm">
            <h2>3. Announcements &amp; conduct</h2>
            <p>
              Center and batch announcements are one-way staff updates. Accounts may be suspended or expired by authorized staff if required.
            </p>
          </section>
          <p className="caption">
            Terms version v1 · Contact your center in-charge or administrator for program and account questions.
          </p>
        </article>
      ) : (
        <article className="card stack-md">
          <h1>Privacy Policy</h1>
          <p className="muted">
            This policy explains how Sadhana handles your account and daily practice information.
          </p>
          <section className="stack-sm">
            <h2>1. Information stored</h2>
            <p>
              Sadhana stores your verified email address, full name, birth date (to check age and guardian requirements), optional phone number (only when you tick phone-sharing consent), consent records, daily sadhana card entries, and 12 months of sign-in history.
            </p>
          </section>
          <section className="stack-sm">
            <h2>2. Notifications &amp; offline storage</h2>
            <p>
              If you enable notifications on Android, a hashed device token is registered to deliver reminders and center announcements with no personal names or scores. Unsent offline card drafts are stored locally on your device until synced. Error reporting receives no personal data.
            </p>
          </section>
          <section className="stack-sm">
            <h2>3. Your choices &amp; deletion</h2>
            <p>
              You can review login history, manage reminder and announcement preferences separately, sign out on this device or all devices, and request permanent account deletion after re-authentication, which removes your profile, cards, and consent records.
            </p>
          </section>
          <p className="caption">
            Privacy policy version v1 · Contact your center in-charge or administrator for privacy or account-deletion assistance.
          </p>
        </article>
      )}
    </AppShell>
  );
}

export function EmbeddedBrowserScreen() {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <AppShell title="Open in Chrome" subtitle="Browser compatibility" singleColumn mainTestId="screen-embedded-browser">
      <section className="card">
        <div className="row-wrap">
          <ShieldAlert size={22} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--kumkum)' }} />
          <h1>Open in Chrome</h1>
        </div>
        <p className="muted">
          You opened Sadhana inside an in-app browser (such as WhatsApp or Instagram). Secure sign-in and home-screen install require your standard browser (Chrome on Android or Safari on iPhone).
        </p>
        <a
          className="btn btn--gold btn--full"
          data-testid="open-in-chrome"
          href={typeof window !== 'undefined' ? window.location.href : '/'}
        >
          <ExternalLink size={20} strokeWidth={1.75} aria-hidden="true" />
          <span>Open in Chrome</span>
        </a>
        <button
          type="button"
          className="btn btn--secondary btn--full"
          onClick={() => { void copyLink(); }}
        >
          {copied ? 'Link copied — paste in Chrome or Safari' : 'Copy Sadhana link'}
        </button>
        <button
          type="button"
          className="btn btn--ghost btn--full"
          data-testid="embedded-retry"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </section>
    </AppShell>
  );
}
