import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Clock, RefreshCw, WifiOff, AlertTriangle } from 'lucide-react';
import type { AccountStatus, WriteState } from '@sadhana/shared';
import type { ReadStatus } from './adminData';

type StatePanelProps = {
  status: ReadStatus;
  error: string | null;
  lockedReason?: string | null | undefined;
  retry?: (() => void) | undefined;
  emptyTitle?: string | undefined;
  emptyMessage?: string | undefined;
  children?: ReactNode;
};

export function StatePanel({
  status,
  error,
  lockedReason,
  retry,
  emptyTitle = 'No records available',
  emptyMessage = 'Nothing to display for the current filter or configuration.',
  children,
}: StatePanelProps) {
  if (status === 'loading') {
    return (
      <div className="stack" data-testid="state-loading" role="status" aria-live="polite" aria-label="Loading dashboard data">
        <div className="skeleton-grid">
          <div className="card stack">
            <div className="skeleton-line skeleton-line--sm" />
            <div className="skeleton-line skeleton-line--lg" />
            <div className="skeleton-line" />
          </div>
          <div className="card stack">
            <div className="skeleton-line skeleton-line--sm" />
            <div className="skeleton-line skeleton-line--lg" />
            <div className="skeleton-line" />
          </div>
          <div className="card stack">
            <div className="skeleton-line skeleton-line--sm" />
            <div className="skeleton-line skeleton-line--lg" />
            <div className="skeleton-line" />
          </div>
        </div>
        <p className="muted">Loading staff-scoped data…</p>
      </div>
    );
  }

  if (status === 'offline') {
    return (
      <div className="banner banner-neutral" data-testid="state-offline" role="status" aria-live="polite">
        <div className="row-wrap">
          <WifiOff size={20} strokeWidth={1.75} aria-hidden="true" />
          <strong>Offline</strong>
        </div>
        <p>Network connection is unavailable. Existing screen state is preserved without signing you out.</p>
        {retry && (
          <div>
            <button type="button" data-testid="state-retry" onClick={retry}>
              <RefreshCw size={18} strokeWidth={1.75} aria-hidden="true" />
              Retry
            </button>
          </div>
        )}
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="banner banner-danger" data-testid="state-error" role="alert">
        <div className="row-wrap">
          <AlertCircle size={20} strokeWidth={1.75} aria-hidden="true" />
          <strong>Unable to load data</strong>
        </div>
        <p>{error ?? 'An unexpected error occurred.'}</p>
        {retry && (
          <div>
            <button type="button" data-testid="state-retry" onClick={retry}>
              <RefreshCw size={18} strokeWidth={1.75} aria-hidden="true" />
              Retry
            </button>
          </div>
        )}
      </div>
    );
  }

  if (status === 'empty') {
    return (
      <div className="card-subtle stack" data-testid="state-empty" role="status">
        <p><strong>{emptyTitle}</strong></p>
        <p className="muted">{lockedReason ?? emptyMessage}</p>
        {retry && (
          <div className="row-wrap">
            <button type="button" data-testid="state-retry" onClick={retry}>
              <RefreshCw size={18} strokeWidth={1.75} aria-hidden="true" />
              Retry
            </button>
          </div>
        )}
      </div>
    );
  }

  return <>{children}</>;
}

const writeLabels: Record<WriteState, { label: string; tone: string }> = {
  idle: { label: 'Ready', tone: 'badge-neutral' },
  saving: { label: 'Saving…', tone: 'badge-warn' },
  saved: { label: 'Saved', tone: 'badge-ok' },
  queued: { label: 'Queued (offline — not yet sent)', tone: 'badge-warn' },
  conflict: { label: 'Conflict — refresh before saving', tone: 'badge-danger' },
  failed: { label: 'Save failed', tone: 'badge-danger' },
};

export function WriteStateBanner({ state, error, testIdPrefix = 'write-state' }: { state: WriteState; error: string | null; testIdPrefix?: string }) {
  if (state === 'idle' && !error) return null;
  const meta = writeLabels[state];
  return (
    <div
      className="row-wrap"
      data-testid={`${testIdPrefix}-${state}`}
      role={state === 'failed' || state === 'conflict' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <span className={`badge ${meta.tone}`}>
        {state === 'saved' && <CheckCircle2 size={16} strokeWidth={1.75} aria-hidden="true" />}
        {(state === 'saving' || state === 'queued') && <Clock size={16} strokeWidth={1.75} aria-hidden="true" />}
        {(state === 'failed' || state === 'conflict') && <AlertTriangle size={16} strokeWidth={1.75} aria-hidden="true" />}
        {meta.label}
      </span>
      {error && <span className="muted">{error}</span>}
    </div>
  );
}

const ACCOUNT_STATUS_META: Record<AccountStatus, { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'badge-ok' },
  pending: { label: 'Pending', tone: 'badge-warn' },
  suspended: { label: 'Suspended', tone: 'badge-danger' },
  expired: { label: 'Expired', tone: 'badge-warn' },
  blocked: { label: 'Blocked', tone: 'badge-danger' },
};

export function AccountStatusBadge({ status, testId }: { status: AccountStatus; testId?: string }) {
  const meta = ACCOUNT_STATUS_META[status] ?? { label: status, tone: 'badge-neutral' };
  return (
    <span className={`badge ${meta.tone}`} data-testid={testId}>
      {status === 'active' && <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />}
      {(status === 'pending' || status === 'expired') && <Clock size={14} strokeWidth={1.75} aria-hidden="true" />}
      {(status === 'suspended' || status === 'blocked') && <AlertCircle size={14} strokeWidth={1.75} aria-hidden="true" />}
      {meta.label}
    </span>
  );
}
