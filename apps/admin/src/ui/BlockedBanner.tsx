import { AlertTriangle } from 'lucide-react';

type BlockedBannerProps = {
  area: 'scoring';
  testId?: string;
};

export function BlockedBanner({ area, testId }: BlockedBannerProps) {
  return (
    <aside className="banner banner-neutral" data-testid={testId ?? `blocked-banner-${area}`} role="note">
      <div className="row-wrap">
        <span className="badge badge-warn" data-testid="scores-being-confirmed-badge">
          <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" />
          Scores being confirmed
        </span>
        <strong>Wake and chanting marks remain pending confirmation</strong>
      </div>
      <p style={{ margin: 0 }}>
        Batch practice targets are active. Wake times and chanting rounds are recorded on daily cards while their marks are being confirmed.
      </p>
    </aside>
  );
}
