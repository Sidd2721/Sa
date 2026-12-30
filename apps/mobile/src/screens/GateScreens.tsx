import {
  computedAge,
  validateBirthDate,
  validateFullName,
  type Gate,
} from '@sadhana/shared';
import { Bell, CheckCircle2, Clock, ExternalLink, FileText, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { configuredAuthClient } from '../auth/client';
import { StateMessage } from '../components/StateMessage';
import { useSaveConsent, useSaveProfile, useSession, useSubmitGuardian } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { StatePanel } from '../ui/StatePanel';
import { readCachedAnnouncements } from '../ui/cardModel';
import { navigateTo } from '../ui/navigation';
export { SettingsScreen, DeleteAccountScreen } from './SettingsAndDeletionScreens';
export { TodayScreen } from './TodayScreen';

export function GateScreen({ gate }: { gate: Exclude<Gate, 'sign-in' | 'today'> }) {
  const session = useSession();
  const saveProfile = useSaveProfile();
  const saveConsent = useSaveConsent();
  const submitGuardian = useSubmitGuardian();
  const authClient = useMemo(() => configuredAuthClient(), []);

  const [privacyChecked, setPrivacyChecked] = useState(false);
  const [termsChecked, setTermsChecked] = useState(false);
  const [remindersChecked, setRemindersChecked] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneSharingConsent, setPhoneSharingConsent] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [guardianName, setGuardianName] = useState('');
  const [guardianContact, setGuardianContact] = useState('');
  const [guardianError, setGuardianError] = useState<string | null>(null);

  const [remindersError, setRemindersError] = useState<string | null>(null);

  const isOffline = session.status === 'offline' || !navigator.onLine;
  const reqVersion = session.data?.requiredLegalConsentVersion ?? 'v1';

  const copy: Record<typeof gate, [string, string]> = {
    consent: ['Review terms', 'Please review the current Privacy Policy and Terms of Use before continuing.'],
    profile: ['Your profile', 'Add your full name and birth date.'],
    guardian: ['Guardian confirmation', 'An in-charge must confirm guardian consent before approval.'],
    pending: ['Waiting for approval', 'Your account is pending approval by your center.'],
    blocked: ['Account unavailable', 'This account is suspended, expired, or blocked. Contact your center.'],
    reminders: ['Reminder choice', 'Choose whether Sadhana may send daily reminders.'],
  };
  const [title, message] = copy[gate];

  const handleSignOutEscape = async () => {
    try {
      await authClient.signOut('local');
      localStorage.removeItem('sadhana.session-established');
      navigateTo('/');
    } catch {
      // Ignore sign-out errors on fallback escape button.
    }
  };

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
      const okPrivacy = await saveConsent.run({ kind: 'privacy', version: reqVersion, granted: true });
      if (!okPrivacy) return;
      const okTerms = await saveConsent.run({ kind: 'terms', version: reqVersion, granted: true });
      if (!okTerms) return;
      const okReminders = await saveConsent.run({ kind: 'reminders', version: reqVersion, granted: remindersChecked });
      if (okReminders) session.retry();
    };

    return (
      <AppShell title={title} subtitle={`Version ${reqVersion}`} singleColumn isOffline={isOffline} mainTestId="screen-consent">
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
              <strong>Allow reminders (optional)</strong>
              <span className="muted">You can turn evening reminders on or off anytime in Settings.</span>
            </span>
          </label>

          <button
            data-testid="consent-continue"
            type="button"
            className="btn btn--gold btn--full"
            disabled={saveConsent.state === 'saving' || isOffline}
            onClick={() => { void submitConsent(); }}
          >
            {saveConsent.state === 'saving' ? 'Saving…' : 'Continue'}
          </button>

          <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
            Sign out
          </button>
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
      <AppShell title={title} subtitle="Account setup" singleColumn isOffline={isOffline} mainTestId="screen-profile">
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
          {saveProfile.state === 'queued' && (
            <StatePanel
              kind="queued"
              title="Saved locally, not yet sent"
              message="Connect to the internet to finish saving your profile."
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
              disabled={saveProfile.state === 'saving'}
            >
              {saveProfile.state === 'saving' ? 'Saving…' : 'Save profile'}
            </button>
          </form>

          <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
            Sign out
          </button>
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
      <AppShell title={title} subtitle="Under-18 approval step" singleColumn isOffline={isOffline} mainTestId="screen-guardian">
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

          <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
            Sign out
          </button>
        </section>
      </AppShell>
    );
  }

  if (gate === 'reminders') {
    const continueReminders = async (allow: boolean) => {
      setRemindersError(null);
      if (isOffline) {
        setRemindersError('Connect to the internet to save your reminder preference.');
        return;
      }
      const ok = await saveConsent.run({ kind: 'reminders', version: reqVersion, granted: allow });
      if (ok) session.retry();
    };

    const permissionState =
      typeof Notification !== 'undefined' ? Notification.permission : 'default';

    return (
      <AppShell title={title} subtitle="Evening check-ins" singleColumn isOffline={isOffline} mainTestId="screen-reminders">
        <section className="card" data-testid="reminders-choice">
          <div className="row-wrap">
            <Bell size={22} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
            <h1>{title}</h1>
          </div>
          <StateMessage state="ready" message={message} />
          <p className="muted">
            When reminders are enabled, Sadhana sends gentle notifications at <strong>7:00 PM</strong>, <strong>9:00 PM</strong>, and <strong>10:30 PM IST</strong> only if today’s card is not yet marked complete.
          </p>
          <p className="caption">
            Notifications never include your name, batch, or score. You can change this preference anytime in Settings.
          </p>

          {permissionState === 'denied' && (
            <StatePanel
              kind="warning"
              title="Notifications blocked in browser or phone settings"
              message="If you want reminders later, allow notifications for Sadhana in your browser or Android app settings."
              testId="reminders-permission-denied"
            />
          )}

          {remindersError && <StateMessage state="error" message={remindersError} />}
          {saveConsent.error && <StateMessage state="error" message={saveConsent.error} />}

          <button
            data-testid="reminders-continue"
            type="button"
            className="btn btn--gold btn--full"
            disabled={saveConsent.state === 'saving' || isOffline}
            onClick={() => { void continueReminders(true); }}
          >
            {saveConsent.state === 'saving' ? 'Saving…' : 'Allow reminders'}
          </button>

          <button
            data-testid="reminders-not-now"
            type="button"
            className="btn btn--secondary btn--full"
            disabled={saveConsent.state === 'saving' || isOffline}
            onClick={() => { void continueReminders(false); }}
          >
            Not now
          </button>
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
      <AppShell title={title} subtitle="Account status" singleColumn isOffline={isOffline} mainTestId="screen-blocked">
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
          <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
            Sign out
          </button>
        </section>
      </AppShell>
    );
  }

  // gate === 'pending'
  return (
    <AppShell title={title} subtitle="Center approval" singleColumn isOffline={isOffline} mainTestId="screen-pending">
      <section className="card">
        <div className="row-between">
          <div className="row-wrap">
            <Clock size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--kumkum)' }} />
            <h1>{title}</h1>
          </div>
          <span className="badge badge--kumkum">Pending</span>
        </div>
        <StateMessage state="ready" message={message} />
        <p className="muted">
          Once your center in-charge approves your profile and assigns your batch, tap below to enter Today’s card.
        </p>
        <button
          data-testid="pending-continue"
          type="button"
          className="btn btn--gold btn--full"
          onClick={session.retry}
        >
          Continue
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => { void handleSignOutEscape(); }}>
          Sign out
        </button>
      </section>
    </AppShell>
  );
}

export function AnnouncementScreen({ postId }: { postId: string | null }) {
  const session = useSession();
  const cachedPosts = useMemo(() => readCachedAnnouncements(), []);
  const selectedPost = postId ? cachedPosts.find((p) => p.id === postId) ?? null : null;
  const isOffline = session.status === 'offline' || !navigator.onLine;
  const [ackNote, setAckNote] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'active'>('all');

  const visiblePosts = filter === 'active' ? cachedPosts.filter((p) => !p.deleted) : cachedPosts;

  return (
    <AppShell
      title={selectedPost ? (selectedPost.deleted ? 'Announcement removed' : selectedPost.title) : 'Updates'}
      subtitle="Center and batch announcements"
      showBack
      backTo="/"
      showNav
      activeTab="updates"
      isOffline={isOffline}
      mainTestId="screen-announcement"
    >
      {session.status === 'loading' && (
        <StatePanel kind="loading" title="Loading updates" message="Checking for center announcements…" />
      )}

      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline updates"
          message="Showing announcements already cached on this phone."
        />
      )}

      {postId ? (
        selectedPost ? (
          <article className="card">
            <h1>{selectedPost.deleted ? 'Announcement removed' : selectedPost.title}</h1>
            <p className="caption tabular-nums">Published {selectedPost.publishAt.slice(0, 10)}</p>
            <p>{selectedPost.deleted ? 'This announcement was deleted by staff.' : selectedPost.body}</p>
            {ackNote && <StateMessage state="error" message={ackNote} />}
            {!selectedPost.deleted && (
              <button
                type="button"
                className="btn btn--gold"
                data-testid="acknowledge-post"
                onClick={() =>
                  setAckNote(
                    'Announcement acknowledgement hook (useAcknowledgePost) is pending in apps/mobile/src/data/hooks.ts.',
                  )
                }
              >
                <CheckCircle2 size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>Acknowledge</span>
              </button>
            )}
          </article>
        ) : (
          <StatePanel
            kind="empty"
            title="Announcement not loaded"
            message="Live announcement sync hook (useAnnouncement) is pending in apps/mobile/src/data/hooks.ts, and this announcement is not in the local cache."
          />
        )
      ) : (
        <section className="stack-md">
          <div className="row-between">
            <h1>Updates</h1>
            <div className="chip-group" role="group" aria-label="Channel filter">
              <button
                type="button"
                className="chip"
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
              >
                All cached
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={filter === 'active'}
                onClick={() => setFilter('active')}
              >
                Active only
              </button>
            </div>
          </div>

          {visiblePosts.length === 0 ? (
            <StatePanel
              kind="empty"
              title="No announcements cached yet"
              message="No announcement was selected, and the live updates sync hook (useAnnouncements) is pending in apps/mobile/src/data/hooks.ts."
            />
          ) : (
            visiblePosts.map((post) => (
              <article key={post.id} className="card">
                <h2>{post.deleted ? 'Announcement removed' : post.title}</h2>
                <p className="caption tabular-nums">{post.publishAt.slice(0, 10)}</p>
                <p>{post.deleted ? 'This announcement was removed by staff.' : post.body}</p>
              </article>
            ))
          )}
        </section>
      )}
    </AppShell>
  );
}

export function PrivacyPage({ terms = false }: { terms?: boolean }) {
  return (
    <AppShell
      title={terms ? 'Terms of Use' : 'Privacy Policy'}
      subtitle="Sadhana app information"
      showBack
      backTo="/"
      singleColumn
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
          <div className="banner banner--warning" role="status">
            <strong>Pending final publication</strong>
            <p className="caption">
              Organization legal entity name, grievance contact email, and lawyer-reviewed final Terms text are pending owner publication before production launch.
            </p>
          </div>
        </article>
      ) : (
        <article className="card stack-md">
          <h1>Privacy Policy</h1>
          <p className="muted">
            This summary describes how the current Sadhana app handles your information.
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
              If you enable reminders on Android, a hashed device notification token is registered to deliver generic reminders with no personal names or scores. Unsent offline card drafts are stored locally on your device until synced. Error monitoring receives no personal data.
            </p>
          </section>
          <section className="stack-sm">
            <h2>3. Your choices &amp; deletion</h2>
            <p>
              You can review login history, manage reminder consent, sign out on this device or all devices, and request permanent account deletion after re-authentication, which removes your profile, cards, and consent records.
            </p>
          </section>
          <div className="banner banner--warning" role="status">
            <strong>Pending final publication</strong>
            <p className="caption">
              Organization legal entity name, grievance contact email, and lawyer-reviewed final Privacy Policy text are pending owner publication before production launch.
            </p>
          </div>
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
          href="https://app.sadhana.example/auth/callback"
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
