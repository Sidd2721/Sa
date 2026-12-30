import { addDays, indiaDate, weekStart, type DateString } from '@sadhana/shared';
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  Clock,
  Flame,
  HeartHandshake,
  Minus,
  NotebookPen,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { useAnnouncements, useMyProgress, useQueuedCards, useSession, useToday } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { QuarterBar, ScoreRing, quartersFromPercentage } from '../ui/BentoVisuals';
import { StatePanel } from '../ui/StatePanel';
import { navigateTo } from '../ui/navigation';
import { SafeTextWithLinks } from '../ui/safeLinks';

const WEEKDAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function istGreeting(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date()),
  );
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function HomeScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const todayHook = useToday();
  const todayIst = (todayHook.data?.date as DateString | undefined) ?? (indiaDate(new Date()) as DateString);
  const currentWeekStart = weekStart(todayIst);
  const progress = useMyProgress(currentWeekStart);
  const queuedCardsHook = useQueuedCards();
  const announcements = useAnnouncements();

  const queuedDates = useMemo(
    () => new Set((queuedCardsHook.data ?? []).map((item) => item.payload.cardDate)),
    [queuedCardsHook.data],
  );
  const isOffline =
    session.status === 'offline' || todayHook.status === 'offline' || progress.status === 'offline' || !navigator.onLine;

  const cachedPosts = useMemo(
    () => (announcements.data ?? []).filter((post) => !post.deleted),
    [announcements.data],
  );
  const latestPost = cachedPosts[cachedPosts.length - 1] ?? null;

  const weekDates = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(currentWeekStart, i)),
    [currentWeekStart],
  );

  const completedMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const card of progress.data?.cards ?? []) {
      map.set(card.date, card.complete);
    }
    return map;
  }, [progress.data?.cards]);

  const streak = progress.data?.streak ?? 0;
  const todayComplete = completedMap.get(todayIst) === true;
  const todayQueued = queuedDates.has(todayIst);
  const greeting = istGreeting();

  return (
    <AppShell
      title="Sadhana"
      subtitle={`IST · ${todayIst}`}
      showNav
      activeTab="today"
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-today"
    >
      {isOffline ? (
        <StatePanel
          kind="offline"
          title="Offline mode"
          message="Your existing session and saved drafts remain available on this phone."
          testId="today-offline"
        />
      ) : (
        <p className="caption" data-testid="today-offline">
          Your saved card stays available offline.
        </p>
      )}

      {progress.status === 'error' && progress.error && (
        <StatePanel
          kind="error"
          title="Could not refresh weekly progress"
          message={progress.error}
          onRetry={progress.retry}
        />
      )}

      {progress.status === 'loading' ? (
        <StatePanel
          kind="loading"
          title="Preparing today’s view"
          message="Loading your Monday–Sunday week and card status…"
        />
      ) : (
        <div className="grid">
          {/* 1. Greeting, title, streak chip (hidden when streak <= 0 or unknown) */}
          <section className="card card--wide card--compact" aria-label="Greeting and week overview">
            <div className="row-between">
              <div className="stack-sm" style={{ gap: '2px' }}>
                <span className="muted">{greeting}</span>
                <h1>Daily sadhana</h1>
              </div>
              {streak > 0 && (
                <span className="badge badge--gold" data-testid="home-streak-chip">
                  <Flame size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className="tabular-nums">{streak} day streak</span>
                </span>
              )}
            </div>

            {/* 2. Mon-Sun Week Strip */}
            <div className="week-strip" role="list" aria-label="Monday to Sunday week strip">
              {weekDates.map((dateStr, idx) => {
                const isToday = dateStr === todayIst;
                const isFuture = dateStr > todayIst;
                const isFilled = completedMap.get(dateStr) === true || queuedDates.has(dateStr);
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
                    aria-label={`${WEEKDAY_SHORT[idx]} ${dateStr}, ${statusText}`}
                    onClick={() => navigateTo(`/card?date=${encodeURIComponent(dateStr)}`)}
                  >
                    <span>{WEEKDAY_SHORT[idx]}</span>
                    {isFilled ? (
                      <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                    ) : isToday ? (
                      <span className="tabular-nums">{dateStr.slice(8)}</span>
                    ) : isFuture ? (
                      <span className="tabular-nums">{dateStr.slice(8)}</span>
                    ) : (
                      <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Hero tile */}
          <section className="card card--hero" aria-labelledby="home-hero-heading">
            <div className="row-between">
              <span className="badge badge--kumkum">
                <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{todayComplete ? 'Completed today' : todayQueued ? 'Saved on phone' : 'Waiting for today'}</span>
              </span>
              <span className="caption tabular-nums">{todayIst}</span>
            </div>

            <div className="stack-sm">
              <h2 id="home-hero-heading">
                {todayComplete
                  ? 'Today’s card is complete'
                  : todayQueued
                    ? 'Draft saved on this phone'
                    : 'Your daily sadhana card'}
              </h2>
              <p className="muted">
                Last night’s sleep plus today’s wake-up, chanting, reading, hearing, morning program, sloka, day rest, and seva.
              </p>
            </div>

            <p className="caption" data-testid="home-reminder-times">
              Evening reminders (when enabled): 7:00 PM, 9:00 PM, 10:30 PM IST — skipped once complete.
            </p>

            <div>
              <button
                type="button"
                className="btn btn--gold btn--full"
                data-testid="home-open-card"
                onClick={() => navigateTo('/card')}
              >
                <NotebookPen size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>{todayComplete || todayQueued ? 'Edit today’s card' : 'Fill today’s card'}</span>
              </button>
            </div>
          </section>

          {/* 4. Wide: Reading this week with 4-quarter bar */}
          <section className="card card--pair-desktop" aria-label="Reading this week">
            <div className="row-between">
              <div className="row-wrap">
                <BookOpen size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
                <h3>Reading this week</h3>
              </div>
              <span className="display-number" style={{ fontSize: '1.5rem', lineHeight: 1.2 }}>
                {progress.data?.dimensions.reading != null ? `${Math.round(progress.data.dimensions.reading)}%` : '—'}
              </span>
            </div>
            <QuarterBar quartersFilled={quartersFromPercentage(progress.data?.dimensions.reading ?? null)} tone="teal" label="Reading this week" />
            <p className="caption">
              Pending quota: <span className="tabular-nums">{progress.data ? `${progress.data.filled} of ${progress.data.expected}` : '— of —'}</span> days · Hearing:{' '}
              <span className="tabular-nums">{progress.data?.dimensions.hearing != null ? `${Math.round(progress.data.dimensions.hearing)}%` : '—'}</span>
            </p>
          </section>

          {/* 5. Wide: Soul & Overall percentage with SVG ring */}
          <section className="card card--accent card--pair-desktop" aria-label="Soul percentage">
            <div className="row-between">
              <ScoreRing
                percentage={progress.data?.dimensions.soul ?? progress.data?.percentage ?? null}
                label="Soul"
                subtitle={
                  progress.data?.percentage != null
                    ? `Weekly total: ${Math.round(progress.data.percentage)}%`
                    : 'Provisional score'
                }
              />
              <span className="badge badge--gold" data-testid="scoring-blocked-banner">Provisional</span>
            </div>
            <p className="caption">
              Provisional scores: 5 categories × 25 pts. Official batch chart pending.
            </p>
          </section>

          {/* 6. Pair (2 columns at 360px): Body (sky) | Seva (leaf) */}
          <section className="card card--sky card--interactive" aria-label="Body dimension" onClick={() => navigateTo('/progress')}>
            <div className="row-between">
              <Activity size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--sky-text)' }} />
              <span className="badge badge--sky">Body</span>
            </div>
            <span className="display-number tile-stat">
              {progress.data?.dimensions.body != null ? `${Math.round(progress.data.dimensions.body)}%` : '—'}
            </span>
            <span className="caption">Sleep, wake &amp; rest</span>
          </section>

          <section className="card card--leaf card--interactive" aria-label="Seva dimension" onClick={() => navigateTo('/progress')}>
            <div className="row-between">
              <HeartHandshake size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--leaf-text)' }} />
              <span className="badge badge--leaf">Seva</span>
            </div>
            <span className="display-number tile-stat">
              {progress.data?.dimensions.seva != null ? `${Math.round(progress.data.dimensions.seva)}%` : '—'}
            </span>
            <span className="caption">Daily service</span>
          </section>

          {/* 7. Latest center update (sky) + direct quick links */}
          <section className="card card--wide card--sky" aria-label="Latest center update">
            <div className="row-between">
              <div className="row-wrap">
                <Bell size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--sky-text)' }} />
                <h3>Latest center update</h3>
              </div>
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => navigateTo('/announcements')}
              >
                Open updates
              </button>
            </div>
            {latestPost ? (
              <div className="stack-sm">
                <strong>{latestPost.title}</strong>
                <p className="muted">
                  <SafeTextWithLinks text={`${latestPost.body.slice(0, 120)}${latestPost.body.length > 120 ? '…' : ''}`} />
                </p>
              </div>
            ) : (
              <p className="muted">No announcements cached on this phone yet. Open Updates to check for center messages.</p>
            )}
          </section>

          {/* Quick section links preserving stable data-testids */}
          <section className="card card--wide" aria-label="More sections">
            <h3>Explore</h3>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn--secondary"
                data-testid="nav-progress"
                onClick={() => navigateTo('/progress')}
              >
                <TrendingUp size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>My progress</span>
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
                <span>Center scores</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
