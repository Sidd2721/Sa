import { AlertTriangle } from 'lucide-react';

type BlockedBannerProps = {
  area: 'scoring';
  testId?: string;
};

export function BlockedBanner({ area, testId }: BlockedBannerProps) {
  return (
    <aside className="banner banner-warn" data-testid={testId ?? `blocked-banner-${area}`} role="note">
      <div className="row-wrap">
        <span className="badge badge-kumkum">
          <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" />
          Provisional scoring
        </span>
        <strong>Provisional scores: official chart pending</strong>
      </div>
      <p style={{ margin: 0 }}>
        Official batch score charts have not been published yet. Daily cards are saved normally, and scores shown here are provisional until the official chart is configured.
      </p>
    </aside>
  );
}
