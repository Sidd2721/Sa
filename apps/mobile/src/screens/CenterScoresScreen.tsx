import { addDays, indiaDate, weekStart, type DateString } from '@sadhana/shared';
import { ArrowLeft, ArrowRight, Award, Users } from 'lucide-react';
import { useState } from 'react';
import { useCenterScores, useSession, useToday } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { StatePanel } from '../ui/StatePanel';

function cleanCenterNotice(reason: string | null | undefined): string {
  if (!reason || /TEST_ONLY|BLOCKED/i.test(reason)) {
    return 'Provisional scores: official chart pending. Center averages display — until the official chart is published and center statistics are refreshed.';
  }
  return reason;
}

export function CenterScoresScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const todayHook = useToday();
  const todayIst = (todayHook.data?.date as DateString | undefined) ?? (indiaDate(new Date()) as DateString);
  const currentWeekStart = weekStart(todayIst);
  const [selectedWeekStart, setSelectedWeekStart] = useState<DateString>(currentWeekStart);
  const centerScores = useCenterScores(selectedWeekStart);

  const isOffline =
    session.status === 'offline' || centerScores.status === 'offline' || !navigator.onLine;
  const weekEnd = addDays(selectedWeekStart, 6);
  const stats = centerScores.data;
  const showBlockedScoring =
    !stats || stats.averagePercentage === null || stats.eligibleCount < 5;

  return (
    <AppShell
      title="Center scores"
      subtitle={stats?.centerName ? `${stats.centerName} (IST)` : 'Weekly center summary (IST)'}
      showBack
      backTo="/"
      showNav
      activeTab="today"
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-center-scores"
    >
      {(session.status === 'loading' || centerScores.status === 'loading') && (
        <StatePanel kind="loading" title="Loading center scores" message="Checking your center’s weekly summary…" />
      )}

      {(session.status === 'error' || centerScores.status === 'error') && (
        <StatePanel
          kind="error"
          title="Could not load center scores"
          message={centerScores.error ?? session.error ?? 'Unable to load center summary.'}
          onRetry={() => {
            session.retry();
            centerScores.retry();
          }}
        />
      )}

      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline"
          message="Center averages require an internet connection to refresh."
        />
      )}

      {showBlockedScoring && (
        <div className="banner banner--warning" data-testid="center-scores-blocked" role="status">
          <div className="row-between">
            <strong>Provisional scores: official chart pending</strong>
            <span className="badge badge--gold">Provisional</span>
          </div>
          <p className="caption">
            {cleanCenterNotice(centerScores.lockedReason)}
          </p>
        </div>
      )}

      <section className="card">
        <div className="row-between">
          <button
            type="button"
            className="btn btn--secondary"
            data-testid="center-prev-week"
            onClick={() => setSelectedWeekStart((prev) => addDays(prev, -7))}
          >
            <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Prev week</span>
          </button>
          <span className="field__label tabular-nums" data-testid="center-week-range">
            {selectedWeekStart} to {weekEnd}
          </span>
          <button
            type="button"
            className="btn btn--secondary"
            data-testid="center-next-week"
            disabled={selectedWeekStart >= currentWeekStart}
            onClick={() => setSelectedWeekStart((prev) => addDays(prev, 7))}
          >
            <span>Next</span>
            <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="grid">
          <div className="card card--accent card--pair-desktop">
            <div className="row-between">
              <span className="field__label">Center average</span>
              <Award size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--gold-text)' }} />
            </div>
            <span className="display-number" style={{ fontSize: '2rem', lineHeight: 1.2 }} data-testid="center-average-value">
              {stats && stats.eligibleCount >= 5 && stats.averagePercentage !== null
                ? `${stats.averagePercentage}%`
                : '—'}
            </span>
          </div>

          <div className="card card--teal card--pair-desktop">
            <div className="row-between">
              <span className="field__label">Participation</span>
              <Users size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
            </div>
            <span className="display-number" style={{ fontSize: '1.5rem', lineHeight: 1.2 }} data-testid="center-filled-count">
              {stats ? `filled ${stats.filledCount} of ${stats.eligibleCount}` : 'filled — of —'}
            </span>
          </div>
        </div>

        {centerScores.status === 'empty' && (
          <StatePanel
            kind="empty"
            title="No center statistics for this week"
            message={cleanCenterNotice(centerScores.lockedReason)}
          />
        )}

        <p className="caption">
          Privacy &amp; fairness rules: Sahadev and Sahadev-Working batches are excluded from averages. Centers with fewer than 5 eligible devotees hide averages (—). “Filled X of Y” counts devotees with at least one card in the selected Monday–Sunday week.
        </p>
      </section>
    </AppShell>
  );
}
