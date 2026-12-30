import { addDays, indiaDate, isDateEditable, type DateString } from '@sadhana/shared';
import {
  Activity,
  Award,
  BookOpen,
  Check,
  Clock,
  Flame,
  Headphones,
  HeartHandshake,
  Moon,
  Save,
  Sun,
  Sunrise,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useQueuedCards, useSaveDailyCard, useSession, useToday } from '../data/hooks';
import { refreshLocalReminders } from '../notifications/localReminders';
import { AppShell } from '../ui/AppShell';
import { StatePanel } from '../ui/StatePanel';
import { useLocationPath } from '../ui/navigation';
import {
  cardOfflineQueue,
  emptyDailyCardForm,
  formatEntrySummary,
  fromServerEntryPayload,
  toServerEntryPayload,
  type DailyCardForm,
  type MorningProgramChoice,
  type SlokaChoice,
} from '../ui/cardModel';

type CardWriteState = 'idle' | 'saving' | 'saved' | 'queued' | 'conflict' | 'failed';

const sleepPresets = ['21:30', '22:00', '22:30', '23:00'] as const;
const wakePresets = ['03:30', '04:00', '04:30', '05:00'] as const;
const chantingPresets = [0, 4, 8, 12, 16] as const;
const minutePresets = [0, 15, 30, 45, 60] as const;
const dayRestPresets = [15, 30, 45, 60] as const;
const sevaPresets = [0, 30, 60, 90] as const;

function stepNumber(current: number | null, delta: number, min = 0, max = 1440): number {
  const base = current ?? 0;
  return Math.min(max, Math.max(min, base + delta));
}

function formatDateLabel(dateStr: DateString, todayStr: DateString): string {
  if (dateStr === todayStr) return 'Today';
  if (dateStr === addDays(todayStr, -1)) return 'Yesterday';
  return '2 days ago';
}

export function TodayScreen({ maintenanceMessage = null }: { maintenanceMessage?: string | null }) {
  const session = useSession();
  const saveDailyCard = useSaveDailyCard();
  const queuedCardsHook = useQueuedCards();

  const { search } = useLocationPath();
  const initialDate = useMemo(() => {
    const param = new URLSearchParams(search).get('date');
    if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) return param as DateString;
    return indiaDate(new Date()) as DateString;
  }, [search]);

  const [selectedDate, setSelectedDate] = useState<DateString>(initialDate);

  useEffect(() => {
    const param = new URLSearchParams(search).get('date');
    if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) {
      setSelectedDate(param as DateString);
    }
  }, [search]);
  const todayHook = useToday(selectedDate);
  const todayIst = useMemo(
    () => (todayHook.data?.date as DateString | undefined) ?? (indiaDate(new Date()) as DateString),
    [todayHook.data?.date],
  );
  const [form, setForm] = useState<DailyCardForm>(emptyDailyCardForm);
  const [formDirty, setFormDirty] = useState(false);
  const [writeState, setWriteState] = useState<CardWriteState>('idle');
  const [writeError, setWriteError] = useState<string | null>(null);
  const [conflictServerEntry, setConflictServerEntry] = useState<Record<string, unknown> | null>(null);
  const [conflictServerVersion, setConflictServerVersion] = useState<number | null>(null);
  const [clientVersion, setClientVersion] = useState(0);
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const isOffline = session.status === 'offline' || todayHook.status === 'offline' || !online;
  const userId = session.data?.userId ?? null;

  const editable = todayHook.data?.editable ?? isDateEditable(selectedDate, new Date(), Boolean(todayHook.data?.unlocked));
  const lockedReason =
    todayHook.lockedReason ??
    (!editable
      ? 'Only today and the previous 2 days (IST) are open for editing. Ask your center in-charge to unlock an older date.'
      : null);

  const editableDates = useMemo(
    () => [addDays(todayIst, -2), addDays(todayIst, -1), todayIst] as const,
    [todayIst],
  );

  const queuedItems = queuedCardsHook.data ?? [];
  const queuedCount = queuedItems.length;
  const queuedOutsideWindow = useMemo(
    () =>
      queuedItems
        .filter(
          (item) =>
            Boolean(item.lockedReason) ||
            item.payload.cardDate < addDays(todayIst, -2) ||
            item.payload.cardDate > todayIst,
        )
        .map((item) => ({
          cardDate: item.payload.cardDate,
          summary: formatEntrySummary(item.payload.entry),
          reason:
            item.lockedReason ??
            'Outside the 3-day editing window (IST). Ask your center in-charge to unlock this date.',
        })),
    [queuedItems, todayIst],
  );

  useEffect(() => {
    setFormDirty(false);
    setWriteState('idle');
    setWriteError(null);
    setConflictServerEntry(null);
    setConflictServerVersion(null);
  }, [selectedDate]);

  useEffect(() => {
    const match = queuedItems.find((item) => item.payload.cardDate === selectedDate);
    if (match) {
      setForm(fromServerEntryPayload(match.payload.entry, match.payload.markComplete));
      setFormDirty(false);
      setClientVersion(match.conflict?.serverVersion ?? match.payload.clientVersion);
      if (match.conflict) {
        setConflictServerEntry(match.conflict.serverEntry ?? null);
        setConflictServerVersion(match.conflict.serverVersion ?? null);
        setWriteState('conflict');
        setWriteError(match.lastError ?? 'Another save updated this card on the server while your phone had edits.');
      } else {
        setConflictServerEntry(null);
        setConflictServerVersion(null);
        setWriteState('queued');
        setWriteError(match.lockedReason ?? null);
      }
      return;
    }

    if (formDirty) return;

    if (todayHook.data?.saved && todayHook.data.entry) {
      setForm(fromServerEntryPayload(todayHook.data.entry, todayHook.data.isComplete));
      setClientVersion(todayHook.data.clientVersion);
    } else {
      setForm(emptyDailyCardForm);
      setClientVersion(0);
    }
    setConflictServerEntry(null);
    setConflictServerVersion(null);
  }, [formDirty, queuedItems, selectedDate, todayHook.data?.clientVersion, todayHook.data?.entry, todayHook.data?.isComplete, todayHook.data?.saved]);

  const updateForm = (updater: (prev: DailyCardForm) => DailyCardForm) => {
    setFormDirty(true);
    setForm(updater);
  };

  const handleSave = async () => {
    if (!editable) return;
    setWriteError(null);
    setWriteState('saving');

    const entry = toServerEntryPayload(form);
    const queue = cardOfflineQueue();
    const queueId = `card-${selectedDate}`;
    const currentlyOffline =
      (typeof navigator !== 'undefined' && !navigator.onLine) ||
      session.status === 'offline' ||
      todayHook.status === 'offline';

    if (currentlyOffline) {
      if (!userId) {
        setWriteState('failed');
        setWriteError('Sign in while online before saving offline cards on this phone.');
        return;
      }
      await queue.enqueue(
        userId,
        {
          cardDate: selectedDate,
          entry,
          markComplete: form.mark_complete,
          clientVersion,
          savedAtIso: new Date().toISOString(),
        },
        queueId,
      );
      queuedCardsHook.retry();
      if (selectedDate === todayIst) {
        void refreshLocalReminders(Boolean(session.data?.remindersEnabled), Boolean(form.mark_complete)).catch(() => undefined);
      }
      setWriteState('queued');
      return;
    }

    const result = await saveDailyCard.run({
      cardDate: selectedDate,
      entry,
      markComplete: form.mark_complete,
      clientVersion,
    });

    if (result && !result.conflict && !result.error) {
      if (typeof result.version === 'number') setClientVersion(result.version);
      if (userId) {
        await queue.removeAfterConfirmed(userId, queueId);
        queuedCardsHook.retry();
      }
      if (selectedDate === todayIst) {
        void refreshLocalReminders(Boolean(session.data?.remindersEnabled), Boolean(form.mark_complete)).catch(() => undefined);
      }
      setFormDirty(false);
      setWriteState('saved');
      return;
    }

    if (userId) {
      await queue.enqueue(
        userId,
        {
          cardDate: selectedDate,
          entry,
          markComplete: form.mark_complete,
          clientVersion,
          savedAtIso: new Date().toISOString(),
        },
        queueId,
      );
      queuedCardsHook.retry();
    }

    if (result?.conflict || saveDailyCard.state === 'conflict') {
      setConflictServerEntry(result?.serverEntry ?? null);
      setConflictServerVersion(result?.serverVersion ?? null);
      setWriteState('conflict');
      setWriteError(result?.error ?? saveDailyCard.error ?? 'A newer version exists on the server.');
    } else {
      setWriteState('failed');
      setWriteError(
        result?.error ??
          saveDailyCard.error ??
          'Unable to reach server. Your draft is safely stored on this phone and marked not yet sent.',
      );
    }
  };

  const resolveConflict = (choice: 'local' | 'server') => {
    if (choice === 'server' && conflictServerEntry) {
      setForm(fromServerEntryPayload(conflictServerEntry, false));
      setFormDirty(false);
    }
    if (conflictServerVersion !== null) {
      setClientVersion(conflictServerVersion);
    }
    setConflictServerEntry(null);
    setConflictServerVersion(null);
    setWriteState('idle');
  };

  if (todayHook.status === 'loading') {
    return (
      <AppShell title="Daily card" subtitle="India Standard Time" showBack backTo="/" showNav activeTab="card" isOffline={isOffline} mainTestId="screen-card">
        <StatePanel kind="loading" title="Loading today’s card" message="Checking your India Standard Time card date…" />
      </AppShell>
    );
  }

  if (todayHook.status === 'error') {
    return (
      <AppShell title="Daily card" subtitle="India Standard Time" showBack backTo="/" showNav activeTab="card" isOffline={isOffline} mainTestId="screen-card">
        <StatePanel
          kind="error"
          title="Could not load today’s card"
          message={todayHook.error ?? 'Something went wrong while loading your card.'}
          onRetry={todayHook.retry}
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Daily card"
      subtitle={`IST date: ${selectedDate}`}
      showBack
      backTo="/"
      showNav
      activeTab="card"
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-card"
    >
      {/* Date Selector */}
      <section className="card card--compact" aria-label="Select card date">
        <div className="date-tabs" role="group" aria-label="Editable dates in India Standard Time">
          {editableDates.map((dateStr) => (
            <button
              key={dateStr}
              type="button"
              className="date-tab"
              aria-pressed={selectedDate === dateStr}
              data-testid={`today-date-${dateStr}`}
              onClick={() => setSelectedDate(dateStr)}
            >
              <span>{formatDateLabel(dateStr, todayIst)}</span>
              <span>{dateStr.slice(5)}</span>
            </button>
          ))}
        </div>
        <p className="caption">
          Card for <strong className="tabular-nums">{selectedDate}</strong> records last night’s sleep plus today’s wake-up and activities (Asia/Kolkata).
        </p>
      </section>

      {/* Scoring Status Banner (compact above form so Sticky Save Bar clears floating nav) */}
      <div className="banner banner--warning" data-testid="scoring-blocked-banner" role="status">
        <div className="row-between">
          <strong>Provisional scores: official chart pending</strong>
          <span className="badge badge--gold">Provisional</span>
        </div>
        <p className="caption">
          Dimension totals show — until the official batch chart is published.
        </p>
      </div>

      {queuedOutsideWindow.length > 0 && (
        <section className="banner banner--warning" data-testid="queued-locked-cards" role="status">
          <strong>Queued cards waiting for date unlock</strong>
          <p className="caption">
            These drafts stay safely on your phone and are never deleted. Ask your center in-charge to unlock the date so they can sync:
          </p>
          <ul className="stack-sm" style={{ margin: 0, paddingLeft: '1.15rem' }}>
            {queuedOutsideWindow.map((item) => (
              <li key={item.cardDate} className="caption">
                <strong className="tabular-nums">{item.cardDate}</strong> ({item.summary}) — {item.reason}
              </li>
            ))}
          </ul>
        </section>
      )}

      {isOffline && (
        <StatePanel
          kind="offline"
          title="Offline mode"
          message="Your card stays available on this phone and will queue locally until you reconnect."
          testId="today-offline"
        />
      )}
      {!isOffline && (
        <p className="caption" data-testid="today-offline">
          Your saved card stays available offline.
        </p>
      )}

      {lockedReason && (
        <StatePanel kind="locked" title="Date locked" message={lockedReason} testId="today-state-locked" />
      )}

      {writeState === 'saving' && (
        <StatePanel kind="loading" title="Saving card…" message="Sending your sadhana entry." testId="today-state-saving" />
      )}

      {writeState === 'saved' && (
        <StatePanel kind="saved" title="Saved" message="Your card has been saved to the server." testId="today-state-saved" />
      )}

      {writeState === 'queued' && (
        <StatePanel
          kind="queued"
          title="Saved on this phone, not yet sent"
          message={`Stored safely on this phone (${queuedCount || 1} queued). It remains here until sent and confirmed.`}
          testId="today-state-queued"
          {...(!isOffline ? { onRetry: () => { void queuedCardsHook.drainNow(); }, retryLabel: 'Sync now' } : {})}
        />
      )}

      {writeState === 'conflict' && (
        <section className="banner banner--warning" data-testid="today-state-conflict" role="alert">
          <strong>Saved conflict — choose which version to keep</strong>
          <p className="caption">{writeError ?? 'Another save updated this card on the server while your phone had edits.'}</p>
          <div className="conflict-grid">
            <div className="card card--compact">
              <strong>On this phone</strong>
              <p className="caption">{formatEntrySummary(toServerEntryPayload(form))}</p>
              <button type="button" className="btn btn--primary" onClick={() => resolveConflict('local')}>
                Keep phone version
              </button>
            </div>
            <div className="card card--compact">
              <strong>On server</strong>
              <p className="caption">{formatEntrySummary(conflictServerEntry ?? {})}</p>
              <button type="button" className="btn btn--secondary" onClick={() => resolveConflict('server')}>
                Use server version
              </button>
            </div>
          </div>
        </section>
      )}

      {writeState === 'failed' && writeError && (
        <StatePanel
          kind="error"
          title="Not yet sent to server"
          message={writeError}
          testId="today-state-failed"
          onRetry={() => { void handleSave(); }}
          retryLabel="Retry save"
        />
      )}

      <form
        className="stack-lg"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
      >
        {/* Pair 1: Sleep | Wake */}
        <div className="grid">
          <section className="card card--sky card--pair-desktop" aria-labelledby="label-sleep">
            <div className="row-between">
              <div className="row-wrap">
                <Moon size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--sky-text)' }} />
                <h2 id="label-sleep">Sleep</h2>
              </div>
              <span className="badge badge--sky tabular-nums">{form.sleep || '—'}</span>
            </div>
            <div className="chip-group" role="group" aria-label="Sleep time quick choices">
              {sleepPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="chip"
                  aria-pressed={form.sleep === preset}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, sleep: preset }))}
                >
                  {preset}
                </button>
              ))}
            </div>
            <label className="field">
              <span className="field__label">Last night’s sleep (24h)</span>
              <input
                data-testid="field-sleep"
                type="time"
                value={form.sleep}
                disabled={!editable}
                onChange={(event) => updateForm((prev) => ({ ...prev, sleep: event.target.value }))}
              />
            </label>
          </section>

          <section className="card card--sky card--pair-desktop" aria-labelledby="label-wake">
            <div className="row-between">
              <div className="row-wrap">
                <Sunrise size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--sky-text)' }} />
                <h2 id="label-wake">Wake</h2>
              </div>
              <span className="badge badge--sky tabular-nums">{form.wake || '—'}</span>
            </div>
            <div className="chip-group" role="group" aria-label="Wake time quick choices">
              {wakePresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="chip"
                  aria-pressed={form.wake === preset}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, wake: preset }))}
                >
                  {preset}
                </button>
              ))}
            </div>
            <label className="field">
              <span className="field__label">Wake-up time (24h)</span>
              <input
                data-testid="field-wake"
                type="time"
                value={form.wake}
                disabled={!editable}
                onChange={(event) => updateForm((prev) => ({ ...prev, wake: event.target.value }))}
              />
            </label>
          </section>

          {/* Wide: Chanting */}
          <section className="card card--accent card--wide" aria-labelledby="label-chanting">
            <div className="row-between">
              <div className="row-wrap">
                <Flame size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--gold-text)' }} />
                <h2 id="label-chanting">Chanting (rounds)</h2>
              </div>
              <span className="badge badge--gold tabular-nums">{form.chanting !== null ? `${form.chanting} rounds` : '—'}</span>
            </div>
            <div className="chip-group" role="group" aria-label="Chanting rounds quick choices">
              {chantingPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="chip"
                  aria-pressed={form.chanting === preset}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, chanting: preset }))}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="stepper">
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Decrease chanting rounds"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, chanting: stepNumber(prev.chanting, -1, 0, 128) }))}
              >
                −
              </button>
              <input
                data-testid="field-chanting"
                type="number"
                inputMode="numeric"
                min={0}
                max={128}
                aria-label="Chanting rounds"
                placeholder="—"
                value={form.chanting ?? ''}
                disabled={!editable}
                onChange={(event) =>
                  updateForm((prev) => ({
                    ...prev,
                    chanting: event.target.value === '' ? null : Math.max(0, Number(event.target.value)),
                  }))
                }
              />
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Increase chanting rounds"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, chanting: stepNumber(prev.chanting, 1, 0, 128) }))}
              >
                +
              </button>
            </div>
          </section>

          {/* Pair 2: Reading | Hearing */}
          <section className="card card--pair-desktop" aria-labelledby="label-reading">
            <div className="row-between">
              <div className="row-wrap">
                <BookOpen size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
                <h2 id="label-reading">Reading</h2>
              </div>
              <span className="badge badge--teal tabular-nums">{form.reading !== null ? `${form.reading} min` : '—'}</span>
            </div>
            <div className="chip-group" role="group" aria-label="Reading minutes quick choices">
              {minutePresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="chip"
                  aria-pressed={form.reading === preset}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, reading: preset }))}
                >
                  {preset}m
                </button>
              ))}
            </div>
            <div className="stepper">
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Decrease reading minutes by 5"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, reading: stepNumber(prev.reading, -5, 0, 600) }))}
              >
                −5
              </button>
              <input
                data-testid="field-reading"
                type="number"
                inputMode="numeric"
                min={0}
                max={600}
                aria-label="Reading minutes"
                placeholder="—"
                value={form.reading ?? ''}
                disabled={!editable}
                onChange={(event) =>
                  updateForm((prev) => ({
                    ...prev,
                    reading: event.target.value === '' ? null : Math.max(0, Number(event.target.value)),
                  }))
                }
              />
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Increase reading minutes by 5"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, reading: stepNumber(prev.reading, 5, 0, 600) }))}
              >
                +5
              </button>
            </div>
          </section>

          <section className="card card--teal card--pair-desktop" aria-labelledby="label-hearing">
            <div className="row-between">
              <div className="row-wrap">
                <Headphones size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
                <h2 id="label-hearing">Hearing</h2>
              </div>
              <span className="badge badge--teal tabular-nums">{form.hearing !== null ? `${form.hearing} min` : '—'}</span>
            </div>
            <div className="chip-group" role="group" aria-label="Hearing minutes quick choices">
              {minutePresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="chip"
                  aria-pressed={form.hearing === preset}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, hearing: preset }))}
                >
                  {preset}m
                </button>
              ))}
            </div>
            <div className="stepper">
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Decrease hearing minutes by 5"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, hearing: stepNumber(prev.hearing, -5, 0, 600) }))}
              >
                −5
              </button>
              <input
                data-testid="field-hearing"
                type="number"
                inputMode="numeric"
                min={0}
                max={600}
                aria-label="Hearing minutes"
                placeholder="—"
                value={form.hearing ?? ''}
                disabled={!editable}
                onChange={(event) =>
                  updateForm((prev) => ({
                    ...prev,
                    hearing: event.target.value === '' ? null : Math.max(0, Number(event.target.value)),
                  }))
                }
              />
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Increase hearing minutes by 5"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, hearing: stepNumber(prev.hearing, 5, 0, 600) }))}
              >
                +5
              </button>
            </div>
          </section>

          {/* Pair 3: Morning program | Sloka */}
          <section className="card card--pair-desktop" aria-labelledby="label-mp">
            <div className="row-between">
              <div className="row-wrap">
                <Sun size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--gold-text)' }} />
                <h2 id="label-mp">Morning program</h2>
              </div>
              <span className="badge badge--neutral">{form.morning_program || '—'}</span>
            </div>
            <div className="chip-group" role="group" aria-label="Morning program" data-testid="field-morning-program">
              {([
                ['attended', 'Attended'],
                ['partial', 'Partial'],
                ['missed', 'Missed'],
                ['', 'Clear'],
              ] as ReadonlyArray<[MorningProgramChoice, string]>).map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  className="chip"
                  aria-pressed={form.morning_program === value && value !== ''}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, morning_program: value }))}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          <section className="card card--accent card--pair-desktop" aria-labelledby="label-sloka">
            <div className="row-between">
              <div className="row-wrap">
                <Award size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--gold-text)' }} />
                <h2 id="label-sloka">
                  Sloka <span className="devanagari-text caption">(श्लोक)</span>
                </h2>
              </div>
              <span className="badge badge--gold">{form.sloka ? form.sloka.replace('_', ' ') : '—'}</span>
            </div>
            <div className="chip-group" role="group" aria-label="Sloka" data-testid="field-sloka">
              {([
                ['done', 'Done'],
                ['not_yet', 'Not today'],
                ['', 'Clear'],
              ] as ReadonlyArray<[SlokaChoice, string]>).map(([value, label]) => (
                <button
                  key={label}
                  type="button"
                  className="chip"
                  aria-pressed={form.sloka === value && value !== ''}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, sloka: value }))}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {/* Pair 4: Day rest | Seva */}
          <section className="card card--pair-desktop" aria-labelledby="label-day-rest">
            <div className="row-between">
              <div className="row-wrap">
                <Activity size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--sky-text)' }} />
                <h2 id="label-day-rest">Day rest</h2>
              </div>
              <span className="badge badge--neutral tabular-nums">
                {form.day_rest_mode === 'blank'
                  ? 'Not filled'
                  : form.day_rest_mode === 'none'
                    ? 'No day rest (0m)'
                    : `${form.day_rest_minutes ?? 0} min`}
              </span>
            </div>
            <div className="chip-group" role="group" aria-label="Day rest choices" data-testid="field-day-rest">
              <button
                type="button"
                className="chip"
                aria-pressed={form.day_rest_mode === 'blank'}
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, day_rest_mode: 'blank', day_rest_minutes: null }))}
              >
                Not filled
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={form.day_rest_mode === 'none'}
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, day_rest_mode: 'none', day_rest_minutes: 0 }))}
              >
                No day rest (0m)
              </button>
              {dayRestPresets.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  className="chip"
                  aria-pressed={form.day_rest_mode === 'minutes' && form.day_rest_minutes === mins}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, day_rest_mode: 'minutes', day_rest_minutes: mins }))}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </section>

          <section className="card card--leaf card--pair-desktop" aria-labelledby="label-seva">
            <div className="row-between">
              <div className="row-wrap">
                <HeartHandshake size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--leaf-text)' }} />
                <h2 id="label-seva">Seva</h2>
              </div>
              <span className="badge badge--leaf tabular-nums">{form.seva !== null ? `${form.seva} min` : '—'}</span>
            </div>
            <div className="chip-group" role="group" aria-label="Seva minutes quick choices">
              {sevaPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="chip"
                  aria-pressed={form.seva === preset}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, seva: preset }))}
                >
                  {preset}m
                </button>
              ))}
            </div>
            <div className="stepper">
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Decrease seva minutes by 15"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, seva: stepNumber(prev.seva, -15, 0, 720) }))}
              >
                −15
              </button>
              <input
                data-testid="field-seva"
                type="number"
                inputMode="numeric"
                min={0}
                max={720}
                aria-label="Seva minutes"
                placeholder="—"
                value={form.seva ?? ''}
                disabled={!editable}
                onChange={(event) =>
                  updateForm((prev) => ({
                    ...prev,
                    seva: event.target.value === '' ? null : Math.max(0, Number(event.target.value)),
                  }))
                }
              />
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Increase seva minutes by 15"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, seva: stepNumber(prev.seva, 15, 0, 720) }))}
              >
                +15
              </button>
            </div>
            <label className="field">
              <span className="field__label">Seva note (optional)</span>
              <input
                data-testid="field-seva-note"
                type="text"
                maxLength={160}
                placeholder="Short note (optional)"
                value={form.seva_note}
                disabled={!editable}
                onChange={(event) => updateForm((prev) => ({ ...prev, seva_note: event.target.value }))}
              />
            </label>
          </section>
        </div>

        {/* Sticky Save & Mark complete bar above the keyboard */}
        <div className="sticky-save-bar">
          <label className="check-row">
            <input
              data-testid="mark-complete-toggle"
              type="checkbox"
              checked={form.mark_complete}
              disabled={!editable}
              onChange={(event) => updateForm((prev) => ({ ...prev, mark_complete: event.target.checked }))}
            />
            <span className="check-row__text">
              <strong>
                <Check size={16} strokeWidth={1.75} aria-hidden="true" style={{ verticalAlign: 'text-bottom' }} /> Mark card complete
              </strong>
              <span className="caption">Counts toward streak and skips remaining reminders today.</span>
            </span>
          </label>

          <button
            data-testid="save-card"
            type="submit"
            className="btn btn--gold btn--full"
            disabled={!editable || writeState === 'saving' || saveDailyCard.state === 'saving'}
          >
            <Save size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>
              {writeState === 'saving' || saveDailyCard.state === 'saving'
                ? 'Saving…'
                : form.mark_complete
                  ? 'Save & mark complete'
                  : 'Save card'}
            </span>
          </button>
        </div>
      </form>

      <section className="card card--compact" aria-label="Score dimensions">
        <div className="row-between">
          <h3>Score dimensions</h3>
          <span className="badge badge--gold">Provisional</span>
        </div>
        <p className="caption">Provisional scores: official chart pending.</p>
        <div className="score-grid">
          {(['Soul', 'Body', 'Seva', 'Reading', 'Hearing'] as const).map((dim) => (
            <div key={dim} className="score-tile">
              <span className="score-tile__label">{dim}</span>
              <span className="score-tile__value">—</span>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}
