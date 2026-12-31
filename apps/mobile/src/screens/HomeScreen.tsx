import {
  addDays,
  getOfficialBatchSpec,
  indiaDate,
  weekStart,
  type DateString,
} from '@sadhana/shared';
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  Clock,
  HeartHandshake,
  Minus,
  NotebookPen,
  TrendingUp,
} from 'lucide-react';
import { useMemo } from 'react';
import { useHomeSnapshot, useQueuedCards, useSession } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { QuarterBar, ScoreRing, quartersFromPercentage } from '../ui/BentoVisuals';
import { StatePanel } from '../ui/StatePanel';
import { fromServerEntryPayload } from '../ui/cardModel';
import { navigateTo } from '../ui/navigation';

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function istGreeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date()),
  );
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatReadableDate(dateStr: DateString): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    }).format(new Date(`${dateStr}T00:00:00.000Z`));
  } catch {
    return dateStr;
  }
}

function countTodayProgress(
  entry: Record<string, unknown> | null,
  batchName: string | null | undefined,
): { done: number; total: number } {
  const form = entry ? fromServerEntryPayload(entry) : null;
  const spec = getOfficialBatchSpec(batchName);
  const checks: boolean[] = [
    Boolean(form?.sleep),
    Boolean(form?.wake),
    form?.chanting !== null && form?.chanting !== undefined,
  ];
  if (!spec || spec.restBand !== null) {
    checks.push(form !== null && form.day_rest_mode !== 'blank');
  }
  if (!spec || spec.morningEnabled) {
    checks.push(
      Boolean(
        form &&
          (form.mangal_aarti ||
            form.narasimha_aarti ||
            form.tulasi_aarti ||
            form.guru_puja ||
            form.morning_class),
      ),
    );
  }
  if (!spec || spec.targets.reading !== null) checks.push(form?.reading !== null && form?.reading !== undefined);
  if (!spec || spec.targets.sp_lecture !== null) checks.push(form?.sp_lecture !== null && form?.sp_lecture !== undefined);
  if (spec?.targets.sm_lecture !== null && spec?.targets.sm_lecture !== undefined) checks.push(form?.sm_lecture !== null && form?.sm_lecture !== undefined);
  if (spec?.targets.gs_ns_class !== null && spec?.targets.gs_ns_class !== undefined) checks.push(form?.gs_ns_class !== null && form?.gs_ns_class !== undefined);
  if (spec?.targets.brahmachari_class !== null && spec?.targets.brahmachari_class !== undefined) checks.push(form?.brahmachari_class !== null && form?.brahmachari_class !== undefined);
  if (!spec || spec.targets.seva !== null) checks.push(form?.seva !== null && form?.seva !== undefined);
  if (spec?.targets.preaching !== null && spec?.targets.preaching !== undefined) checks.push(form?.preaching !== null && form?.preaching !== undefined);
  if (!spec || spec.targets.sloka !== null) checks.push(form?.sloka !== null && form?.sloka !== undefined);

  return {
    done: checks.filter(Boolean).length,
    total: checks.length,
  };
}

export function HomeScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const snapshot = useHomeSnapshot();
  const queuedCardsHook = useQueuedCards();

  const data = snapshot.data;
  const todayStr = (data?.today as DateString | undefined) ?? (indiaDate(new Date()) as DateString);
  const currentWeekStart = (data?.weekStart as DateString | undefined) ?? weekStart(todayStr);

  const queuedItems = queuedCardsHook.data ?? [];
  const queuedDates = useMemo(
    () => new Set(queuedItems.map((item) => item.payload.cardDate)),
    [queuedItems],
  );
  const todayQueuedItem = useMemo(
    () => queuedItems.find((item) => item.payload.cardDate === todayStr) ?? null,
    [queuedItems, todayStr],
  );

  const isOffline =
    session.status === 'offline' || snapshot.status === 'offline' || !navigator.onLine;

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(currentWeekStart, i)),
    [currentWeekStart],
  );

  const weekDayMap = useMemo(() => {
    const map = new Map<string, { filled: boolean; isComplete: boolean }>();
    for (const day of data?.weekSummary?.days ?? []) {
      map.set(day.cardDate, { filled: day.filled, isComplete: day.isComplete });
    }
    return map;
  }, [data?.weekSummary?.days]);

  const todayComplete = Boolean(data?.card.isComplete || todayQueuedItem?.payload.markComplete);
  const todayQueued = Boolean(todayQueuedItem);
  const greeting = istGreeting();
  const readableDate = formatReadableDate(todayStr);
  const activeEntry = todayQueuedItem?.payload.entry ?? data?.card.entry ?? null;
  const todayCounts = countTodayProgress(activeEntry, data?.profile.batchName);
  const readingTarget = data?.weekSummary?.targets.reading;
  const dims = data?.weekSummary?.dimensions;
  const centerAvg = data?.centerAverage;
  const unreadCount = data?.unreadUpdatesCount ?? 0;

  return (
    <AppShell
      title="Sadhana"
      subtitle={readableDate}
      showNav
      activeTab="today"
      unreadUpdates={unreadCount > 0}
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-today"
    >
      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline mode"
          message="Your existing session and saved drafts remain available on this phone."
          testId="today-offline"
        />
      )}

      {snapshot.status === 'error' && snapshot.error && (
        <StatePanel
          kind="error"
          title="Could not load today’s summary"
          message={snapshot.error}
          onRetry={snapshot.retry}
        />
      )}

      {snapshot.status === 'loading' && !data ? (
        <StatePanel
          kind="loading"
          title="Preparing today’s view"
          message="Loading your Monday–Sunday week and card status…"
        />
      ) : data ? (
        <div className="grid">
          <section className="card card--wide card--compact" aria-label="Greeting and week strip">
            <div className="row-between">
              <div className="stack-sm" style={{ gap: '2px' }}>
                <span className="muted">
                  {greeting}
                  {data.profile.fullName ? `, ${data.profile.fullName.split(' ')[0]}` : ''}
                </span>
                <h1>{readableDate}</h1>
              </div>
              <span className="badge badge--teal tabular-nums" data-testid="home-done-count">
                {todayCounts.done} of {todayCounts.total} done
              </span>
            </div>

            <div className="week-strip" role="list" aria-label="Monday to Sunday week strip">
              {weekDates.map((dateStr, idx) => {
                const isToday = dateStr === todayStr;
                const isFuture = dateStr > todayStr;
                const dayInfo = weekDayMap.get(dateStr);
                const isFilled = Boolean(dayInfo?.isComplete || dayInfo?.filled || queuedDates.has(dateStr));
                const cls = isToday
                  ? 'week-strip__day--today'
                  : isFilled
                    ? 'week-strip__day--filled'
                    : isFuture
                      ? 'week-strip__day--future'
                      : 'week-strip__day--missed';

                const statusText = isToday
                  ? 'today'
                  : isFilled
                    ? 'filled'
                    : isFuture
                      ? 'upcoming'
                      : 'missed';

                return (
                  <button
                    key={dateStr}
                    type="button"
                    role="listitem"
                    className={`week-strip__day ${cls}`}
                    aria-label={`${WEEKDAY_SHORT[idx]} ${formatReadableDate(dateStr)}, ${statusText}`}
                    onClick={() => navigateTo(`/card?date=${encodeURIComponent(dateStr)}`)}
                  >
                    <span>{WEEKDAY_SHORT[idx]}</span>
                    {isFilled ? (
                      <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                    ) : isFuture ? (
                      <span className="tabular-nums">{dateStr.slice(8)}</span>
                    ) : isToday ? (
                      <span className="tabular-nums">{dateStr.slice(8)}</span>
                    ) : (
                      <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card card--hero" aria-labelledby="home-hero-heading">
            <div className="row-between">
              <span className={`badge ${todayComplete ? 'badge--saved' : todayQueued ? 'badge--warning' : 'badge--neutral'}`}>
                <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{todayComplete ? 'Completed today' : todayQueued ? 'Waiting to send' : 'Today’s card'}</span>
              </span>
              {data.profile.batchName && (
                <span className="badge badge--gold">{data.profile.batchName}</span>
              )}
            </div>

            <div className="stack-sm">
              <h2 id="home-hero-heading">
                {todayComplete
                  ? 'Today’s practice is recorded'
                  : todayQueued
                    ? 'Draft waiting to send'
                    : 'Fill your daily sadhana card'}
              </h2>
              <p className="muted">
                Rest, morning program, chanting, reading, classes, seva, and sloka for {readableDate}.
              </p>
            </div>

            <p className="caption" data-testid="home-reminder-times">
              Evening reminders (when enabled): 7:00 PM, 9:00 PM, 10:30 PM — skipped once complete.
            </p>

            <div>
              <button
                type="button"
                className="btn btn--primary btn--full"
                data-testid="home-open-card"
                onClick={() => navigateTo('/card')}
              >
                <NotebookPen size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>{todayComplete || todayQueued || data.card.saved ? 'Open today’s card' : 'Fill today’s card'}</span>
              </button>
            </div>
          </section>

          <section className="card card--pair-desktop" aria-label="Reading this week">
            <div className="row-between">
              <div className="row-wrap">
                <BookOpen size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
                <h3>Reading</h3>
              </div>
              <span className="display-number" style={{ fontSize: '1.5rem', lineHeight: 1.2 }}>
                {readingTarget?.percentage != null ? `${Math.round(readingTarget.percentage)}%` : '—'}
              </span>
            </div>
            <QuarterBar quartersFilled={quartersFromPercentage(readingTarget?.percentage ?? null)} tone="teal" label="Reading this week" />
            <p className="caption tabular-nums">
              {readingTarget?.target
                ? `${readingTarget.done} of ${readingTarget.target} min so far this week`
                : `${readingTarget?.done ?? 0} min this week`}
            </p>
          </section>

          <section className="card card--accent card--pair-desktop" aria-label="Weekly summary score">
            <div className="row-between">
              <ScoreRing
                percentage={data.weekSummary?.overallPercentage ?? null}
                label="Week"
                subtitle={
                  dims?.soul != null
                    ? `Soul ${Math.round(dims.soul)}% · Body ${dims.body != null ? `${Math.round(dims.body)}%` : '—'}`
                    : 'So far this week'
                }
              />
              <span className="badge badge--gold" data-testid="scoring-confirmed-badge">
                Scores being confirmed
              </span>
            </div>
            <p className="caption">
              Wake and chanting marks are pending final chart confirmation; sleep, rest, morning program, and weekly targets are active.
            </p>
          </section>

          <section className="card card--sky card--interactive" aria-label="Body dimension" onClick={() => navigateTo('/progress')}>
            <div className="row-between">
              <Activity size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--sky-text)' }} />
              <span className="badge badge--sky">Body</span>
            </div>
            <span className="display-number tile-stat">
              {dims?.body != null ? `${Math.round(dims.body)}%` : '—'}
            </span>
            <span className="caption">Sleep &amp; day rest</span>
          </section>

          <section className="card card--leaf card--interactive" aria-label="Seva dimension" onClick={() => navigateTo('/progress')}>
            <div className="row-between">
              <HeartHandshake size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--leaf-text)' }} />
              <span className="badge badge--leaf">Seva</span>
            </div>
            <span className="display-number tile-stat">
              {dims?.seva != null ? `${Math.round(dims.seva)}%` : '—'}
            </span>
            <span className="caption">Service &amp; preaching</span>
          </section>

          <section className="card card--wide" aria-label="Center updates and links">
            <div className="row-between">
              <div className="row-wrap">
                <Bell size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
                <h3>Updates &amp; shortcuts</h3>
              </div>
              {unreadCount > 0 && (
                <span className="badge badge--gold tabular-nums" data-testid="home-unread-updates">
                  {unreadCount} unread
                </span>
              )}
            </div>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn--secondary"
                data-testid="nav-progress"
                onClick={() => navigateTo('/progress')}
              >
                <TrendingUp size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>Week progress</span>
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                data-testid="nav-calendar"
                onClick={() => navigateTo('/calendar')}
              >
                <CalendarDays size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>Calendar</span>
              </button>
              <button
                type="button"
                className="btn btn--secondary"
                data-testid="nav-center"
                onClick={() => navigateTo('/center-scores')}
              >
                <Award size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {centerAvg && centerAvg.eligibleCount >= centerAvg.minMembersRequired && centerAvg.averagePercentage !== null
                    ? `Center: ${Math.round(centerAvg.averagePercentage)}%`
                    : 'Center: needs 5 members'}
                </span>
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </AppShell>
  );
}
