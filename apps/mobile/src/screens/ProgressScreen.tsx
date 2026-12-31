import { addDays, indiaDate, weekStart, type DateString, type TargetKey } from '@sadhana/shared';
import { ArrowLeft, ArrowRight, Award, CalendarDays, Check, Minus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useMyProgress, useQueuedCards, useSession, useToday } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import {
  QuarterBar,
  ScoreRing,
  TrendAreaChart,
  quartersFromPercentage,
} from '../ui/BentoVisuals';
import { StatePanel } from '../ui/StatePanel';
import { navigateTo } from '../ui/navigation';

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const TARGET_LABELS: Readonly<Record<TargetKey, { label: string; unit: string }>> = {
  reading: { label: 'Reading', unit: 'min' },
  sp_lecture: { label: 'Srila Prabhupada lecture', unit: 'min' },
  sm_lecture: { label: 'Senior Maharaj lecture', unit: 'min' },
  gs_ns_class: { label: 'GS / NS class', unit: 'min' },
  brahmachari_class: { label: 'Brahmachari class', unit: 'min' },
  seva: { label: 'Seva', unit: 'min' },
  preaching: { label: 'Preaching', unit: 'min' },
  sloka: { label: 'Sloka', unit: 'slokas' },
};

export function ProgressScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const todayHook = useToday();
  const todayStr = (todayHook.data?.date as DateString | undefined) ?? (indiaDate(new Date()) as DateString);
  const currentWeekStart = weekStart(todayStr);
  const [selectedWeekStart, setSelectedWeekStart] = useState<DateString>(currentWeekStart);

  const progress = useMyProgress(selectedWeekStart);
  const queuedCardsHook = useQueuedCards();
  const queuedDates = useMemo(
    () => new Set((queuedCardsHook.data ?? []).map((item) => item.payload.cardDate)),
    [queuedCardsHook.data],
  );

  const isOffline =
    session.status === 'offline' || todayHook.status === 'offline' || progress.status === 'offline' || !navigator.onLine;
  const weekEndStr = addDays(selectedWeekStart, 6);
  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, idx) => addDays(selectedWeekStart, idx)),
    [selectedWeekStart],
  );

  const data = progress.data;
  const summary = data?.summary ?? null;
  const cardByDate = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const c of data?.cards ?? []) map.set(c.date, c.complete);
    return map;
  }, [data?.cards]);

  const trackedTargets = useMemo(() => {
    if (!summary) return [];
    return (Object.keys(TARGET_LABELS) as TargetKey[])
      .map((key) => ({ key, ...TARGET_LABELS[key], progress: summary.targets[key] }))
      .filter((item) => item.progress.target !== null && item.progress.target > 0);
  }, [summary]);

  return (
    <AppShell
      title="Week"
      subtitle={`${selectedWeekStart} to ${weekEndStr}`}
      showNav
      activeTab="week"
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-progress"
    >
      {(session.status === 'loading' || progress.status === 'loading') && (
        <StatePanel kind="loading" title="Loading weekly summary" message="Checking your Monday–Sunday targets…" />
      )}

      {(session.status === 'error' || progress.status === 'error') && (
        <StatePanel
          kind="error"
          title="Could not load weekly progress"
          message={progress.error ?? session.error ?? 'Unable to load weekly progress.'}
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
          message="Showing local queued entries on this phone. Synced weekly totals update when online."
        />
      )}

      {/* Week Switcher & 7 Day Dots */}
      <section className="card card--compact" aria-label="Week selector and 7 day dots">
        <div className="row-between">
          <button
            type="button"
            className="btn btn--secondary"
            data-testid="progress-prev-week"
            onClick={() => setSelectedWeekStart((prev) => addDays(prev, -7))}
          >
            <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Prev</span>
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

        <div className="week-strip" role="list" aria-label="Monday to Sunday days">
          {weekDates.map((dateStr, idx) => {
            const isToday = dateStr === todayStr;
            const isFuture = dateStr > todayStr;
            const isFilled = cardByDate.has(dateStr) || queuedDates.has(dateStr);
            const cls = isToday
              ? 'week-strip__day--today'
              : isFilled
                ? 'week-strip__day--filled'
                : isFuture
                  ? 'week-strip__day--future'
                  : 'week-strip__day--missed';

            return (
              <button
                key={dateStr}
                type="button"
                role="listitem"
                className={`week-strip__day ${cls}`}
                aria-label={`${WEEKDAY_SHORT[idx]} ${dateStr}, ${isFilled ? 'filled' : isFuture ? 'upcoming' : 'not filled'}`}
                onClick={() => navigateTo(`/card?date=${encodeURIComponent(dateStr)}`)}
              >
                <span>{WEEKDAY_SHORT[idx]}</span>
                {isFilled ? (
                  <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : isFuture || isToday ? (
                  <span className="tabular-nums">{dateStr.slice(8)}</span>
                ) : (
                  <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Hero Weekly Score */}
      <section className="card card--hero" data-testid="progress-weekly" aria-label="Weekly summary">
        <div className="row-between">
          <ScoreRing
            percentage={data?.percentage ?? null}
            label="Week total"
            subtitle={data?.batchName ? `${data.batchName} · so far this week` : 'So far this week'}
          />
          <span className="badge badge--gold" data-testid="progress-scores-confirmed">
            Being confirmed
          </span>
        </div>

        {data?.excludeFromAverages && (
          <p className="caption">
            Your batch is excluded from center averages while building foundational habits.
          </p>
        )}

        <div className="row-wrap">
          <button
            type="button"
            className="btn btn--secondary"
            data-testid="week-open-calendar"
            onClick={() => navigateTo('/calendar')}
          >
            <CalendarDays size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Calendar</span>
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            data-testid="week-open-center"
            onClick={() => navigateTo('/center-scores')}
          >
            <Award size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Center average</span>
          </button>
        </div>
      </section>

      {/* Weekly Batch Targets with time left & per-day needed */}
      {trackedTargets.length > 0 && (
        <section className="card" data-testid="progress-targets" aria-label="Weekly targets">
          <div className="row-between">
            <h2>Weekly targets</h2>
            <span className="caption">So far this week</span>
          </div>
          <div className="stack-md">
            {trackedTargets.map(({ key, label, unit, progress: tp }) => (
              <div key={key} className="stack-sm" data-testid={`target-${key}`}>
                <div className="row-between">
                  <strong className="tabular-nums">
                    {label} {tp.done} of {tp.target} {unit} ({Math.round(tp.percentage ?? 0)}%)
                  </strong>
                  <span className="caption">So far this week</span>
                </div>
                <QuarterBar quartersFilled={quartersFromPercentage(tp.percentage)} tone="teal" label={label} />
                <span className="caption tabular-nums">
                  {tp.remaining && tp.remaining > 0
                    ? `${tp.remaining} ${unit} left · ${tp.dailyPaceNeeded ?? tp.remaining} ${unit}/day needed`
                    : 'Target reached this week'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Soul, Body, Seva, Reading, Hearing bars */}
      <div className="grid" data-testid="progress-categories">
        {([
          [
            'soul',
            'Soul',
            'card--accent',
            'gold',
            'Average of morning program, reading, lectures, classes, and sloka % (chanting being confirmed).',
          ],
          [
            'body',
            'Body',
            'card--sky',
            'teal',
            'Sleep and day rest marks over filled days (floors at 0%; wake-up being confirmed).',
          ],
          [
            'seva',
            'Seva',
            'card--leaf',
            'leaf',
            'Average of your seva and preaching target % this week.',
          ],
          [
            'reading',
            'Reading',
            '',
            'teal',
            'Reading minutes this week divided by your batch target (up to 100%).',
          ],
          [
            'hearing',
            'Hearing',
            'card--teal',
            'teal',
            'Average of your batch lecture and class target % this week.',
          ],
        ] as const).map(([key, label, cardTone, barTone, formulaHint]) => {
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
                {val === null ? 'Not tracked or no data yet' : `${Math.round(val)}% so far this week`}
              </span>
              <span className="caption">{formulaHint}</span>
            </section>
          );
        })}
      </div>

      {/* 8-Week Trend */}
      {data && (
        <section className="card" aria-label="8-week trend">
          <div className="row-between">
            <h3>8-week trend</h3>
            <span className="caption">Weekly %</span>
          </div>
          <TrendAreaChart
            points={data.weeklyTrend.map((w) => ({
              label: w.weekStart.slice(5),
              value: w.percentage,
            }))}
          />
        </section>
      )}

      {(!data || data.cards.length === 0) && queuedDates.size === 0 && progress.status === 'ready' && (
        <StatePanel
          kind="empty"
          title="No cards filled this week yet"
          message="Fill today’s card to start tracking your week."
          onRetry={() => navigateTo('/card')}
          retryLabel="Fill today’s card"
        />
      )}
    </AppShell>
  );
}
