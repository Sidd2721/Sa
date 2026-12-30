import { addDays, indiaDate, weekStart, type DateString } from '@sadhana/shared';
import { ArrowLeft, ArrowRight, Flame, NotebookPen } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMyProgress, useQueuedCards, useSession, useToday } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import {
  CategoryRadarChart,
  QuarterBar,
  ScoreRing,
  TrendAreaChart,
  quartersFromPercentage,
  scoreTierLabel,
} from '../ui/BentoVisuals';
import { StatePanel } from '../ui/StatePanel';
import { navigateTo } from '../ui/navigation';

export function ProgressScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const todayHook = useToday();
  const todayIst = (todayHook.data?.date as DateString | undefined) ?? (indiaDate(new Date()) as DateString);
  const currentWeekStart = weekStart(todayIst);
  const [selectedWeekStart, setSelectedWeekStart] = useState<DateString>(currentWeekStart);

  const progress = useMyProgress(selectedWeekStart);
  const queuedCardsHook = useQueuedCards();
  const queuedDates = useMemo(
    () => (queuedCardsHook.data ?? []).map((item) => item.payload.cardDate),
    [queuedCardsHook.data],
  );

  const isOffline =
    session.status === 'offline' || todayHook.status === 'offline' || progress.status === 'offline' || !navigator.onLine;
  const weekEndStr = addDays(selectedWeekStart, 6);

  const data = progress.data;
  const streak = data?.streak ?? 0;

  return (
    <AppShell
      title="My progress"
      subtitle={`Week ${selectedWeekStart} to ${weekEndStr}`}
      showBack
      backTo="/"
      showNav
      activeTab="today"
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-progress"
    >
      {(session.status === 'loading' || progress.status === 'loading') && (
        <StatePanel kind="loading" title="Loading progress" message="Checking your weekly sadhana summary…" />
      )}

      {(session.status === 'error' || progress.status === 'error') && (
        <StatePanel
          kind="error"
          title="Could not load progress"
          message={progress.error ?? session.error ?? 'Unable to reach your progress data.'}
          onRetry={() => {
            session.retry();
            progress.retry();
          }}
        />
      )}

      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline summary"
          message="Showing local queued information on this phone. Server totals sync when online."
        />
      )}

      {/* Week Switcher */}
      <section className="card card--compact">
        <div className="row-between">
          <button
            type="button"
            className="btn btn--secondary"
            data-testid="progress-prev-week"
            onClick={() => setSelectedWeekStart((prev) => addDays(prev, -7))}
          >
            <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Prev week</span>
          </button>
          <span className="field__label tabular-nums">{selectedWeekStart} – {weekEndStr}</span>
          <button
            type="button"
            className="btn btn--secondary"
            data-testid="progress-next-week"
            disabled={selectedWeekStart >= currentWeekStart}
            onClick={() => setSelectedWeekStart((prev) => addDays(prev, 7))}
          >
            <span>Next</span>
            <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      </section>

      <div className="banner banner--warning" data-testid="progress-scoring-blocked" role="status">
        <div className="row-between">
          <strong>Provisional scores: official chart pending</strong>
          <span className="badge badge--gold">Provisional</span>
        </div>
        <p className="caption">
          5 categories × 25 pts (125 max/day) computed on the server using provisional rules.
        </p>
      </div>

      {/* Hero Weekly Total */}
      <section className="card card--hero" data-testid="progress-weekly" aria-label="Weekly total">
        <div className="row-between">
          <ScoreRing
            percentage={data?.percentage ?? null}
            label="Weekly total"
            subtitle={
              data?.earned != null && data?.maximum != null
                ? `${data.earned} / ${data.maximum} pts`
                : 'Provisional · 125 pt scale'
            }
          />
          <div className="row-wrap">
            {data?.percentage != null && (
              <span className={`badge ${scoreTierLabel(data.percentage).badgeClass}`}>
                {scoreTierLabel(data.percentage).label}
              </span>
            )}
            {streak > 0 && (
              <span className="badge badge--gold" data-testid="progress-streak">
                <Flame size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="tabular-nums">{streak} day streak</span>
              </span>
            )}
          </div>
        </div>
        {streak <= 0 && (
          <div data-testid="progress-streak" className="caption">
            Complete today’s card to start a streak.
          </div>
        )}
        <div className="row-between" data-testid="progress-quota">
          <span>Cards filled</span>
          <strong className="tabular-nums">{data ? `${data.filled} of ${data.expected} days` : '— of — days'}</strong>
        </div>
        <p className="caption">
          Complete days this week: <strong className="tabular-nums">{data?.completeDays ?? 0}</strong> · Queued on phone: <strong className="tabular-nums">{queuedDates.length}</strong>
        </p>
      </section>

      {/* Category Tiles + 4-Quarter Bars */}
      <div className="grid">
        {([
          ['soul', 'Soul', 'card--accent', 'gold'],
          ['body', 'Body', 'card--sky', 'teal'],
          ['seva', 'Seva', 'card--leaf', 'leaf'],
          ['reading', 'Reading', '', 'teal'],
          ['hearing', 'Hearing', 'card--teal', 'teal'],
        ] as const).map(([key, label, cardTone, barTone]) => {
          const val = data?.dimensions[key] ?? null;
          return (
            <section key={label} className={`card ${cardTone} card--pair-desktop`} aria-label={`${label} progress`}>
              <div className="row-between">
                <h3>{label}</h3>
                <span className="display-number" style={{ fontSize: '1.5rem', lineHeight: 1.2 }}>
                  {val === null ? '—' : `${Math.round(val)}%`}
                </span>
              </div>
              <QuarterBar quartersFilled={quartersFromPercentage(val)} tone={barTone} label={label} />
              <span className="caption">
                {val === null ? 'Provisional — no scored cards this week' : `Provisional · ${Math.round((val / 100) * 25 * 10) / 10} / 25 pts avg`}
              </span>
            </section>
          );
        })}
      </div>

      {/* 5-Category Balance Radar + 8-Week Trend */}
      {data && (
        <div className="grid">
          <section className="card card--pair-desktop" aria-label="Category balance radar">
            <div className="row-between">
              <h3>5-category balance</h3>
              <span className="badge badge--gold">Provisional</span>
            </div>
            <CategoryRadarChart dimensions={data.dimensions} />
          </section>

          <section className="card card--pair-desktop" aria-label="8-week trend">
            <div className="row-between">
              <h3>8-week trend</h3>
              <span className="caption">IST weekly %</span>
            </div>
            <TrendAreaChart
              points={data.weeklyTrend.map((w) => ({
                label: w.weekStart.slice(5),
                value: w.percentage,
              }))}
            />
          </section>
        </div>
      )}

      {(!data || data.cards.length === 0) && queuedDates.length === 0 && progress.status === 'ready' && (
        <StatePanel
          kind="empty"
          title="No cards filled in this week"
          message="Fill today’s card to start tracking your practice."
        />
      )}

      <button type="button" className="btn btn--gold btn--full" onClick={() => navigateTo('/card')}>
        <NotebookPen size={20} strokeWidth={1.75} aria-hidden="true" />
        <span>Open daily card</span>
      </button>
    </AppShell>
  );
}
