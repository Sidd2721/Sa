import { addDays, indiaDate, isDateEditable, type DateString } from '@sadhana/shared';
import { ArrowLeft, ArrowRight, Check, Clock, Lock, Minus, NotebookPen, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useMyCalendar, useQueuedCards, useSession, useToday, type CardHistoryRow } from '../data/hooks';
import { AppShell } from '../ui/AppShell';
import { scoreTierLabel } from '../ui/BentoVisuals';
import { StatePanel } from '../ui/StatePanel';
import { type QueuedCardPayload } from '../ui/cardModel';
import { navigateTo } from '../ui/navigation';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function monthTitle(year: number, monthIndex: number): string {
  return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, monthIndex, 1)),
  );
}

function buildMonthGrid(year: number, monthIndex: number): readonly (DateString | null)[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const mondayBasedOffset = (firstDay.getUTCDay() + 6) % 7;
  const cells: (DateString | null)[] = Array.from({ length: mondayBasedOffset }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    cells.push(`${year}-${mm}-${dd}` as DateString);
  }
  return cells;
}

export function CalendarScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const initialToday = indiaDate(new Date()) as DateString;
  const [selectedDate, setSelectedDate] = useState<DateString>(initialToday);
  const todayHook = useToday(selectedDate);
  const todayIst = (todayHook.data?.date as DateString | undefined) ?? initialToday;
  const [cursorYear, cursorMonth] = useMemo(() => {
    const [y, m] = todayIst.split('-').map(Number);
    return [y ?? 2026, (m ?? 1) - 1] as const;
  }, [todayIst]);

  const [viewYear, setViewYear] = useState(cursorYear);
  const [viewMonth, setViewMonth] = useState(cursorMonth);
  const [sheetOpen, setSheetOpen] = useState(false);

  const monthStart = useMemo(() => {
    const mm = String(viewMonth + 1).padStart(2, '0');
    return `${viewYear}-${mm}-01` as DateString;
  }, [viewYear, viewMonth]);

  const monthEnd = useMemo(() => {
    const lastDay = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const mm = String(viewMonth + 1).padStart(2, '0');
    return `${viewYear}-${mm}-${String(lastDay).padStart(2, '0')}` as DateString;
  }, [viewYear, viewMonth]);

  const calendar = useMyCalendar(monthStart, monthEnd);
  const queuedCardsHook = useQueuedCards();
  const isOffline =
    session.status === 'offline' || todayHook.status === 'offline' || calendar.status === 'offline' || !navigator.onLine;

  const queuedMap = useMemo(() => {
    const map = new Map<string, { payload: QueuedCardPayload; lockedReason: string | null }>();
    for (const item of queuedCardsHook.data ?? []) {
      map.set(item.payload.cardDate, { payload: item.payload, lockedReason: item.lockedReason ?? null });
    }
    return map;
  }, [queuedCardsHook.data]);

  useEffect(() => {
    if (!sheetOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sheetOpen]);

  const serverCardMap = useMemo(() => {
    const map = new Map<string, CardHistoryRow>();
    for (const c of calendar.data?.cards ?? []) {
      map.set(c.date, c);
    }
    return map;
  }, [calendar.data?.cards]);

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    const d = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth());
  };

  const selectedEditable =
    todayHook.data?.editable ?? isDateEditable(selectedDate, new Date(), Boolean(todayHook.data?.unlocked));
  const selectedQueued = queuedMap.get(selectedDate);
  const selectedServer = serverCardMap.get(selectedDate);
  const isFuture = selectedDate > todayIst;

  return (
    <AppShell
      title="Calendar"
      subtitle="Monday – Sunday (IST)"
      showBack
      backTo="/"
      showNav
      activeTab="today"
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-calendar"
    >
      {(session.status === 'loading' || calendar.status === 'loading') && (
        <StatePanel kind="loading" title="Loading calendar" message="Preparing your IST calendar…" />
      )}

      {(session.status === 'error' || calendar.status === 'error') && (
        <StatePanel
          kind="error"
          title="Could not load calendar"
          message={calendar.error ?? session.error ?? 'Unable to load calendar data.'}
          onRetry={() => {
            session.retry();
            calendar.retry();
          }}
        />
      )}

      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline calendar"
          message="Showing local queued dates on this phone. Synced past cards appear once online."
        />
      )}

      <div className="banner banner--warning" data-testid="calendar-scoring-provisional" role="status">
        <div className="row-between">
          <strong>Provisional scores: official chart pending</strong>
          <span className="badge badge--gold">Provisional</span>
        </div>
        <p className="caption">
          Card completion and streak status are live; numerical marks appear once the official batch chart is published.
        </p>
      </div>

      <section className="card calendar-card" aria-label="Monthly sadhana calendar">
        <div className="row-between" style={{ paddingInline: '6px' }}>
          <button
            type="button"
            className="btn btn--secondary"
            aria-label="Previous month"
            data-testid="calendar-prev-month"
            onClick={() => shiftMonth(-1)}
          >
            <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>Prev</span>
          </button>
          <h2 data-testid="calendar-month-label">{monthTitle(viewYear, viewMonth)}</h2>
          <button
            type="button"
            className="btn btn--secondary"
            aria-label="Next month"
            data-testid="calendar-next-month"
            onClick={() => shiftMonth(1)}
          >
            <span>Next</span>
            <ArrowRight size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="calendar-grid" role="grid" aria-label={monthTitle(viewYear, viewMonth)}>
          {WEEKDAYS.map((day) => (
            <div key={day} className="calendar-weekday" role="columnheader">
              {day}
            </div>
          ))}
          {cells.map((dateStr, idx) => {
            if (!dateStr) {
              return <div key={`empty-${idx}`} aria-hidden="true" />;
            }
            const queued = queuedMap.get(dateStr)?.payload;
            const server = serverCardMap.get(dateStr);
            const past = dateStr < todayIst;
            const future = dateStr > todayIst;
            const dayNum = Number(dateStr.slice(8, 10));
            const isComplete = server?.complete || queued?.markComplete;
            const isDraft = Boolean((server && !server.complete) || (queued && !queued.markComplete));

            const statusClass = isComplete
              ? 'calendar-day--complete'
              : isDraft
                ? 'calendar-day--partial'
                : future
                  ? 'calendar-day--future'
                  : past
                    ? 'calendar-day--missed'
                    : '';

            const stateLabel = isComplete
              ? 'complete'
              : isDraft
                ? 'draft or queued'
                : future
                  ? 'future date'
                  : past
                    ? 'missed or unfilled'
                    : 'today';

            return (
              <button
                key={dateStr}
                type="button"
                className={`calendar-day ${statusClass} ${selectedDate === dateStr ? 'calendar-day--selected' : ''}`}
                aria-label={`${dateStr}, ${stateLabel}`}
                aria-pressed={selectedDate === dateStr}
                data-testid={`calendar-day-${dateStr}`}
                onClick={() => {
                  setSelectedDate(dateStr);
                  setSheetOpen(true);
                }}
              >
                <span>{dayNum}</span>
                {isComplete ? (
                  <Check size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : isDraft ? (
                  <Clock size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : past ? (
                  <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Icon + Color Legend */}
        <div className="row-wrap" style={{ paddingInline: '6px' }}>
          <span className="badge badge--gold">
            <Check size={16} strokeWidth={1.75} aria-hidden="true" /> Complete
          </span>
          <span className="badge badge--teal">
            <Clock size={16} strokeWidth={1.75} aria-hidden="true" /> Draft / Queued
          </span>
          <span className="badge badge--neutral">
            <Minus size={16} strokeWidth={1.75} aria-hidden="true" /> Missed (neutral)
          </span>
        </div>
      </section>

      {/* Inline selected-day summary (accessible even before opening sheet) */}
      <section className="card" data-testid="calendar-selected-detail" aria-live="polite">
        <div className="row-between">
          <h3 className="tabular-nums">{selectedDate}</h3>
          <span className="badge badge--neutral">
            {selectedDate === todayIst
              ? 'Today'
              : selectedDate === addDays(todayIst, -1)
                ? 'Yesterday'
                : isFuture
                  ? 'Upcoming'
                  : selectedEditable
                    ? 'Editable window'
                    : 'Locked'}
          </span>
        </div>
        <p className="muted">Tap any day above to open its detail sheet.</p>
      </section>

      {/* Day Detail Bottom Sheet */}
      {sheetOpen && (
        <div
          className="sheet-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendar-sheet-title"
          data-testid="calendar-day-sheet"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSheetOpen(false);
          }}
        >
          <div className="sheet-panel">
            <div className="row-between">
              <h2 id="calendar-sheet-title" className="tabular-nums">{selectedDate}</h2>
              <button
                type="button"
                className="btn btn--ghost btn--icon"
                aria-label="Close day sheet"
                data-testid="calendar-sheet-close"
                onClick={() => setSheetOpen(false)}
              >
                <X size={20} strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {selectedServer ? (
              <div className="stack-sm">
                <div className="row-between">
                  <p className="muted" style={{ margin: 0 }}>
                    Server card: <strong>{selectedServer.complete ? 'Complete' : 'Saved draft'}</strong>
                  </p>
                  <div className="row-wrap">
                    {selectedServer.percentage !== null && (
                      <span className={`badge ${scoreTierLabel(selectedServer.percentage).badgeClass}`}>
                        {Math.round(selectedServer.percentage)}% · {scoreTierLabel(selectedServer.percentage).label}
                      </span>
                    )}
                    {selectedServer.provisional && <span className="badge badge--gold">Provisional</span>}
                  </div>
                </div>
                {selectedServer.earned !== null && selectedServer.maximum !== null && (
                  <p className="caption" style={{ margin: 0 }}>
                    Total: <strong>{selectedServer.earned} / {selectedServer.maximum} pts</strong> (Soul {selectedServer.dimensions.soul ?? '—'}% · Body {selectedServer.dimensions.body ?? '—'}% · Seva {selectedServer.dimensions.seva ?? '—'}% · Reading {selectedServer.dimensions.reading ?? '—'}% · Hearing {selectedServer.dimensions.hearing ?? '—'}%)
                  </p>
                )}
                {selectedServer.entry && (
                  <div className="card card--compact" style={{ marginTop: '4px' }}>
                    <strong className="caption">Recorded card &amp; points</strong>
                    <div className="stack-sm" style={{ gap: '4px', marginTop: '6px' }}>
                      {([
                        ['sleep', 'Sleep time', String(selectedServer.entry.sleep ?? '—')],
                        ['wake', 'Wake time', String(selectedServer.entry.wake ?? '—')],
                        ['chanting', 'Chanting rounds', selectedServer.entry.chanting != null ? `${selectedServer.entry.chanting}` : '—'],
                        ['morning_program', 'Morning program', String(selectedServer.entry.morning_program ?? '—')],
                        ['sloka', 'Sloka memorized', String(selectedServer.entry.sloka ?? '—')],
                        ['reading', 'Reading (min)', selectedServer.entry.reading != null ? `${selectedServer.entry.reading} min` : '—'],
                        ['hearing', 'Hearing (min)', selectedServer.entry.hearing != null ? `${selectedServer.entry.hearing} min` : '—'],
                        ['day_rest', 'Day rest (min)', selectedServer.entry.day_rest != null ? `${selectedServer.entry.day_rest} min` : '—'],
                        ['seva', 'Seva (min)', selectedServer.entry.seva != null ? `${selectedServer.entry.seva} min` : '—'],
                      ] as const).map(([key, label, val]) => {
                        const pts = selectedServer.breakdown?.[key];
                        return (
                          <div key={key} className="row-between" style={{ fontSize: '0.85rem' }}>
                            <span className="muted">{label}</span>
                            <span className="tabular-nums">
                              <strong>{val}</strong>
                              {pts ? <span className="caption"> ({pts.earned}/{pts.max})</span> : null}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : selectedQueued ? (
              <p className="muted">
                Queued locally on this phone ({selectedQueued.payload.markComplete ? 'marked complete' : 'draft'}).
                {selectedQueued.lockedReason ? ` ${selectedQueued.lockedReason}` : ''}
              </p>
            ) : (
              <p className="muted">
                {isFuture
                  ? 'Future dates cannot be filled ahead of time.'
                  : 'No card saved for this date yet.'}
              </p>
            )}

            {!selectedEditable && !isFuture && (
              <div className="banner banner--warning" data-testid="calendar-locked-reason">
                <div className="row-wrap">
                  <Lock size={18} strokeWidth={1.75} aria-hidden="true" />
                  <strong>Date locked</strong>
                </div>
                <p className="caption">
                  {todayHook.lockedReason ??
                    'Outside the 3-day editing window (today and previous 2 days in IST). Ask your center in-charge to unlock this date.'}
                </p>
              </div>
            )}

            {selectedEditable && !isFuture && (
              <button
                type="button"
                className="btn btn--gold btn--full"
                onClick={() => {
                  setSheetOpen(false);
                  navigateTo(`/card?date=${encodeURIComponent(selectedDate)}`);
                }}
              >
                <NotebookPen size={20} strokeWidth={1.75} aria-hidden="true" />
                <span>Open card for {selectedDate}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
