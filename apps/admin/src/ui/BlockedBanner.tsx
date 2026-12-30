import { AlertTriangle } from 'lucide-react';

type BlockedBannerProps = {
  area: 'scoring' | 'syllabus' | 'media';
  testId?: string;
};

const copy: Record<BlockedBannerProps['area'], { badge: string; title: string; detail: string }> = {
  scoring: {
    badge: 'BLOCKED / TEST_ONLY',
    title: 'Official score chart and golden cards are missing',
    detail:
      'Production scoring rules, bands, targets, and maximum marks are absent under docs/inputs/. Any fixtures shown here are strictly TEST_ONLY and must never be treated as official scores.',
  },
  syllabus: {
    badge: 'TEST_ONLY / BLOCKED',
    title: 'Official Camp and Vani syllabus lists are missing',
    detail:
      'Authoritative Camp and Vani syllabus items have not been added under docs/inputs/. No syllabus items are invented here; existing rows are TEST_ONLY or empty.',
  },
  media: {
    badge: 'BLOCKED',
    title: 'Media upload storage (sign-media / Cloudflare R2) is deferred',
    detail:
      'Client-side image preview and progress indicator are ready, while server-signed R2 upload links remain blocked until R2 is enabled and sign-media is deployed.',
  },
};

export function BlockedBanner({ area, testId }: BlockedBannerProps) {
  const info = copy[area];
  return (
    <aside className="banner banner-warn" data-testid={testId ?? `blocked-banner-${area}`} role="note">
      <div className="row-wrap">
        <span className="badge badge-kumkum">
          <AlertTriangle size={14} strokeWidth={1.75} aria-hidden="true" />
          {info.badge}
        </span>
        <strong>{info.title}</strong>
      </div>
      <p style={{ margin: 0 }}>{info.detail}</p>
    </aside>
  );
}
