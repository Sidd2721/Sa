import { AlertTriangle, CheckCircle2, CloudOff, Inbox, Lock, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';

export type PanelKind = 'loading' | 'empty' | 'error' | 'offline' | 'locked' | 'saved' | 'queued' | 'warning';

type StatePanelProps = {
  kind: PanelKind;
  title: string;
  message: string;
  testId?: string;
  onRetry?: () => void;
  retryLabel?: string;
  children?: ReactNode;
};

const bannerClassByKind: Record<PanelKind, string> = {
  loading: 'banner',
  empty: 'banner',
  error: 'banner banner--error',
  offline: 'banner banner--offline',
  locked: 'banner banner--warning',
  saved: 'banner banner--saved',
  queued: 'banner banner--queued',
  warning: 'banner banner--warning',
};

function renderKindIcon(kind: PanelKind) {
  const props = { size: 20, strokeWidth: 1.75, 'aria-hidden': true as const };
  switch (kind) {
    case 'saved':
      return <CheckCircle2 {...props} />;
    case 'offline':
      return <CloudOff {...props} />;
    case 'locked':
      return <Lock {...props} />;
    case 'empty':
      return <Inbox {...props} />;
    case 'error':
    case 'queued':
    case 'warning':
      return <AlertTriangle {...props} />;
    default:
      return null;
  }
}

export function StatePanel({
  kind,
  title,
  message,
  testId,
  onRetry,
  retryLabel = 'Try again',
  children,
}: StatePanelProps) {
  if (kind === 'loading') {
    return (
      <section
        className="card"
        data-testid={testId ?? 'state-loading'}
        role="status"
        aria-live="polite"
        aria-label={title}
      >
        <div className="row-wrap">
          <span className="badge badge--teal">{title}</span>
        </div>
        <p className="muted">{message}</p>
        <div className="stack-sm" aria-hidden="true">
          <div className="skeleton skeleton--title" />
          <div className="skeleton skeleton--line" />
          <div className="skeleton skeleton--line" style={{ width: '82%' }} />
        </div>
        {children}
      </section>
    );
  }

  const isAlert = kind === 'error';
  return (
    <section
      className={bannerClassByKind[kind]}
      data-testid={testId ?? `state-${kind}`}
      role={isAlert ? 'alert' : 'status'}
      aria-live={isAlert ? 'assertive' : 'polite'}
    >
      <div className="stack-sm">
        <div className="row-wrap">
          {renderKindIcon(kind)}
          <strong>{title}</strong>
        </div>
        <p>{message}</p>
      </div>
      {children}
      {onRetry && (
        <div className="row-wrap">
          <button type="button" className="btn btn--secondary" onClick={onRetry} data-testid={`${testId ?? `state-${kind}`}-retry`}>
            <RefreshCw size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>{retryLabel}</span>
          </button>
        </div>
      )}
    </section>
  );
}
