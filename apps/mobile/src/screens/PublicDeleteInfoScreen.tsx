import { LogIn, ShieldCheck, Trash2 } from 'lucide-react';
import { useSession } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { navigateTo } from '../ui/navigation';

export function PublicDeleteInfoScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const isSignedIn = Boolean(session.data?.userId);

  return (
    <AppShell
      title="Account deletion"
      subtitle="How to remove your Sadhana account"
      showBack
      backTo={isSignedIn ? '/settings' : '/sign-in'}
      singleColumn
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-delete-account-request"
    >
      <section className="card">
        <div className="row-wrap">
          <Trash2 size={22} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--danger)' }} />
          <h1>Request account deletion</h1>
        </div>
        <p className="muted">
          You can permanently delete your Sadhana account and personal data at any time.
        </p>

        <div className="stack-sm">
          <h2>Option 1: Delete directly in the app</h2>
          <ol className="stack-sm" style={{ margin: 0, paddingLeft: '1.25rem' }}>
            <li>Sign in to Sadhana (including pending or suspended accounts).</li>
            <li>Open <strong>You (Settings)</strong> → <strong>Delete my account</strong>, or tap <strong>Delete account</strong> on your status screen.</li>
            <li>Confirm with your password or Google re-authentication to permanently erase your login, profile, daily cards, revisions, and consent records.</li>
          </ol>
        </div>

        <div className="stack-sm">
          <h2>Option 2: If you cannot sign in</h2>
          <p className="muted">
            Contact your center in-charge or administrator with your registered email address so they can verify your request and remove your account.
          </p>
        </div>

        <div className="banner banner--warning" role="status">
          <div className="row-wrap">
            <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" />
            <strong>What is removed vs. retained</strong>
          </div>
          <p className="caption">
            Your login, profile, phone number, daily sadhana cards, and consent records are permanently deleted. Only an anonymous compliance log without your name or email is retained.
          </p>
        </div>

        <div className="row-wrap">
          <button
            type="button"
            className="btn btn--gold btn--full"
            data-testid="delete-info-sign-in"
            onClick={() => navigateTo(isSignedIn ? '/delete-account' : '/sign-in')}
          >
            <LogIn size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{isSignedIn ? 'Open account deletion' : 'Sign in to delete account'}</span>
          </button>
        </div>
      </section>
    </AppShell>
  );
}
