import {
  addDays,
  getOfficialBatchSpec,
  indiaDate,
  isDateEditable,
  MORNING_ITEM_MARKS,
  scoreDailyOfficial,
  scoreDayRestMarks,
  scoreSleepMarks,
  validateCardEntryPayload,
  type DateString,
  type OfficialRulesOverride,
  type TargetKey,
} from '@sadhana/shared';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  Copy,
  Headphones,
  HeartHandshake,
  Moon,
  Save,
  Sparkles,
  Sun,
  Sunrise,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  extractRulesOverride,
  useHomeSnapshot,
  useQueuedCards,
  useSaveDailyCard,
  useSession,
} from '../data/hooks';
import { isNetworkSaveError } from '../data/offlineQueue';
import { refreshLocalReminders } from '../notifications/localReminders';
import { AppShell } from '../ui/AppShell';
import { StatePanel } from '../ui/StatePanel';
import {
  cardOfflineQueue,
  clearCardDraft,
  copyYesterdayRest,
  emptyDailyCardForm,
  formatEntrySummary,
  fromServerEntryPayload,
  readCardDraft,
  saveCardDraft,
  toServerEntryPayload,
  type DailyCardForm,
} from '../ui/cardModel';
import { useLocationPath } from '../ui/navigation';

type CardWriteState = 'idle' | 'saving' | 'saved' | 'queued' | 'conflict' | 'failed';

const sleepPresets = ['21:30', '22:00', '22:30', '23:00'] as const;
const wakePresets = ['03:30', '04:00', '04:30', '05:00'] as const;
const chantingPresets = [0, 4, 8, 12, 16] as const;
const dayRestPresets = [15, 30, 45, 60, 90] as const;

function stepNumber(current: number | null, delta: number, min = 0, max = 960): number {
  const base = current ?? 0;
  return Math.min(max, Math.max(min, base + delta));
}

function formatDateLabel(dateStr: DateString, todayStr: DateString): string {
  if (dateStr === todayStr) return 'Today';
  if (dateStr === addDays(todayStr, -1)) return 'Yesterday';
  return '2 days ago';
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

function greetingByTime(): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date()),
  );
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const TARGET_FIELD_META: ReadonlyArray<{
  key: 'sp_lecture' | 'sm_lecture' | 'gs_ns_class' | 'brahmachari_class' | 'seva' | 'preaching';
  label: string;
  hint?: string;
}> = [
  { key: 'sp_lecture', label: 'Srila Prabhupada lecture (min)' },
  { key: 'sm_lecture', label: 'Senior Maharaj lecture (min)' },
  { key: 'gs_ns_class', label: 'GS / NS class (min)' },
  { key: 'brahmachari_class', label: 'Brahmachari class (min)' },
  { key: 'seva', label: 'Seva (min)' },
  { key: 'preaching', label: 'Preaching (min)' },
];

const MORNING_CHIPS: ReadonlyArray<{
  key: keyof typeof MORNING_ITEM_MARKS;
  label: string;
  marks: number;
}> = [
  { key: 'mangal_aarti', label: 'Mangal Aarti', marks: MORNING_ITEM_MARKS.mangal_aarti },
  { key: 'narasimha_aarti', label: 'Narasimha Aarti', marks: MORNING_ITEM_MARKS.narasimha_aarti },
  { key: 'tulasi_aarti', label: 'Tulasi Aarti', marks: MORNING_ITEM_MARKS.tulasi_aarti },
  { key: 'guru_puja', label: 'Guru Puja', marks: MORNING_ITEM_MARKS.guru_puja },
  { key: 'morning_class', label: 'Morning Class', marks: MORNING_ITEM_MARKS.morning_class },
];

type ScoreFeedback = Readonly<{
  rawEarned: number | null;
  earned: number | null;
  maximum: number | null;
  sleepMarks: number | null;
  dayRestMarks: number | null;
  dayRestMax: number | null;
  wakeStatus: 'scored' | 'marks_not_set_yet';
  wakeMarks: number | null;
  wakeMax: number | null;
  chantingValue: number | null;
  chantingTarget: number;
  chantingStatus: 'scored' | 'marks_not_set_yet';
  chantingMarks: number | null;
  chantingMax: number | null;
  bodyRawEarned: number | null;
  bodyEarned: number | null;
  bodyMax: number | null;
  bodyPct: number | null;
  morningEnabled: boolean;
  morningEarned: number | null;
  morningMax: number | null;
  reasons: readonly string[];
}>;

function numField(obj: Record<string, unknown> | null, key: string): number | null {
  return obj && typeof obj[key] === 'number' && Number.isFinite(obj[key]) ? (obj[key] as number) : null;
}

function extractScoreFeedback(rawScore: Record<string, unknown> | null): ScoreFeedback | null {
  if (!rawScore) return null;
  const reasons = Array.isArray(rawScore.reasons)
    ? rawScore.reasons.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  const sleep = rawScore.sleep && typeof rawScore.sleep === 'object' ? (rawScore.sleep as Record<string, unknown>) : null;
  const dayRest = rawScore.day_rest && typeof rawScore.day_rest === 'object'
    ? (rawScore.day_rest as Record<string, unknown>)
    : rawScore.dayRest && typeof rawScore.dayRest === 'object'
      ? (rawScore.dayRest as Record<string, unknown>)
      : null;
  const wake = rawScore.wake && typeof rawScore.wake === 'object' ? (rawScore.wake as Record<string, unknown>) : null;
  const chanting = rawScore.chanting && typeof rawScore.chanting === 'object' ? (rawScore.chanting as Record<string, unknown>) : null;
  const body = rawScore.body && typeof rawScore.body === 'object' ? (rawScore.body as Record<string, unknown>) : null;
  const morning = rawScore.morning && typeof rawScore.morning === 'object' ? (rawScore.morning as Record<string, unknown>) : null;
  return {
    rawEarned: numField(rawScore, 'raw_earned') ?? numField(rawScore, 'rawEarned'),
    earned: numField(rawScore, 'earned'),
    maximum: numField(rawScore, 'maximum'),
    sleepMarks: numField(sleep, 'marks'),
    dayRestMarks: numField(dayRest, 'marks'),
    dayRestMax: numField(dayRest, 'maximum'),
    wakeStatus: wake?.status === 'scored' ? 'scored' : 'marks_not_set_yet',
    wakeMarks: numField(wake, 'marks'),
    wakeMax: numField(wake, 'maximum'),
    chantingValue: numField(chanting, 'value'),
    chantingTarget: numField(chanting, 'target') ?? 16,
    chantingStatus: chanting?.status === 'scored' ? 'scored' : 'marks_not_set_yet',
    chantingMarks: numField(chanting, 'marks'),
    chantingMax: numField(chanting, 'maximum'),
    bodyRawEarned: numField(body, 'raw_earned') ?? numField(body, 'rawEarned'),
    bodyEarned: numField(body, 'earned'),
    bodyMax: numField(body, 'maximum'),
    bodyPct: numField(body, 'percentage'),
    morningEnabled: morning ? morning.enabled !== false : false,
    morningEarned: numField(morning, 'earned'),
    morningMax: numField(morning, 'maximum'),
    reasons,
  };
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

  const snapshot = useHomeSnapshot(selectedDate);
  const snapData = snapshot.data;
  const todayStr = (snapData?.today as DateString | undefined) ?? (indiaDate(new Date()) as DateString);
  const userId = snapData?.profile.userId || session.data?.userId || null;

  const [form, setForm] = useState<DailyCardForm>(emptyDailyCardForm);
  const [formDirty, setFormDirty] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [writeState, setWriteState] = useState<CardWriteState>('idle');
  const [writeError, setWriteError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Readonly<Record<string, string>>>({});
  const [updateRequired, setUpdateRequired] = useState(false);
  const [savedScore, setSavedScore] = useState<ScoreFeedback | null>(null);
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

  const isOffline = session.status === 'offline' || snapshot.status === 'offline' || !online;
  const rulesOverride: OfficialRulesOverride | undefined = useMemo(
    () => extractRulesOverride(snapData?.batchRules),
    [snapData?.batchRules],
  );
  const chantingTarget = rulesOverride?.chantingTarget ?? 16;
  const batchSpec = useMemo(
    () => snapData?.batchSpec ?? getOfficialBatchSpec(snapData?.profile.batchName),
    [snapData?.batchSpec, snapData?.profile.batchName],
  );
  const editable = snapData?.editable ?? isDateEditable(selectedDate, new Date());
  const lockedReason =
    snapshot.lockedReason ??
    snapData?.lockMessage ??
    (!editable
      ? 'Only today and the previous 2 days are open for editing. Ask your center in-charge to unlock an older date.'
      : null);

  const editableDates = useMemo(
    () => [addDays(todayStr, -2), addDays(todayStr, -1), todayStr] as const,
    [todayStr],
  );

  const queuedItems = queuedCardsHook.data ?? [];
  const queuedCount = queuedItems.length;
  const queuedOutsideWindow = useMemo(
    () =>
      queuedItems
        .filter(
          (item) =>
            Boolean(item.lockedReason) ||
            item.payload.cardDate < addDays(todayStr, -2) ||
            item.payload.cardDate > todayStr,
        )
        .map((item) => ({
          cardDate: item.payload.cardDate,
          summary: formatEntrySummary(item.payload.entry),
          reason:
            item.lockedReason ??
            'Outside the 3-day editing window. Ask your center in-charge to unlock this date.',
        })),
    [queuedItems, todayStr],
  );

  useEffect(() => {
    setFormDirty(false);
    setDraftRestored(false);
    setWriteState('idle');
    setWriteError(null);
    setFieldErrors({});
    setUpdateRequired(false);
    setSavedScore(null);
    setConflictServerEntry(null);
    setConflictServerVersion(null);
  }, [selectedDate]);

  useEffect(() => {
    const match = queuedItems.find((item) => item.payload.cardDate === selectedDate);
    if (match) {
      setForm(fromServerEntryPayload(match.payload.entry, match.payload.markComplete));
      setFormDirty(false);
      setDraftRestored(false);
      setClientVersion(match.conflict?.serverVersion ?? match.payload.clientVersion);
      if (match.conflict) {
        setConflictServerEntry(match.conflict.serverEntry ?? null);
        setConflictServerVersion(match.conflict.serverVersion ?? null);
        setWriteState('conflict');
        setWriteError(match.lastError ?? 'Another save updated this card while your phone had edits.');
      } else if (match.nonRetryable || match.updateRequired) {
        setConflictServerEntry(null);
        setConflictServerVersion(null);
        setUpdateRequired(Boolean(match.updateRequired));
        setWriteState('failed');
        setWriteError(match.lastError ?? 'Could not save this card.');
      } else {
        setConflictServerEntry(null);
        setConflictServerVersion(null);
        setWriteState('queued');
        setWriteError(match.lockedReason ?? null);
      }
      return;
    }

    if (formDirty) return;

    const draft = readCardDraft(userId, selectedDate);
    const savedAtIso = snapData?.card.lastSavedAt;
    if (draft && (!savedAtIso || draft.savedAtIso > savedAtIso)) {
      setForm(draft.form);
      setDraftRestored(true);
      setClientVersion(snapData?.card.clientVersion ?? 0);
      setSavedScore(extractScoreFeedback(snapData?.card.score ?? null));
      return;
    }

    setDraftRestored(false);
    if (snapData?.card.saved && snapData.card.entry) {
      setForm(fromServerEntryPayload(snapData.card.entry, snapData.card.isComplete));
      setClientVersion(snapData.card.clientVersion);
      setSavedScore(extractScoreFeedback(snapData.card.score));
    } else {
      setForm(emptyDailyCardForm);
      setClientVersion(0);
      setSavedScore(null);
    }
    setConflictServerEntry(null);
    setConflictServerVersion(null);
  }, [
    formDirty,
    queuedItems,
    selectedDate,
    snapData?.card.clientVersion,
    snapData?.card.entry,
    snapData?.card.isComplete,
    snapData?.card.lastSavedAt,
    snapData?.card.saved,
    snapData?.card.score,
    userId,
  ]);

  const updateForm = (updater: (prev: DailyCardForm) => DailyCardForm, clearField?: string) => {
    setFormDirty(true);
    setWriteState((prev) => (prev === 'saved' || prev === 'failed' ? 'idle' : prev));
    if (clearField) {
      setFieldErrors((prev) => {
        if (!(clearField in prev)) return prev;
        const next = { ...prev };
        delete next[clearField];
        return next;
      });
    }
    setForm((prev) => {
      const next = updater(prev);
      saveCardDraft(userId, selectedDate, next);
      return next;
    });
  };

  const visibleTargetFields = useMemo(
    () =>
      TARGET_FIELD_META.filter((meta) => {
        if (!batchSpec) return true;
        return batchSpec.targets[meta.key] !== null;
      }),
    [batchSpec],
  );

  const showDayRest = !batchSpec || batchSpec.restBand !== null;
  const showMorning = !batchSpec || batchSpec.morningEnabled;
  const showReading = !batchSpec || batchSpec.targets.reading !== null;
  const showSloka = !batchSpec || batchSpec.targets.sloka !== null;

  const doneCountSummary = useMemo(() => {
    const items: boolean[] = [
      Boolean(form.sleep),
      Boolean(form.wake),
      form.chanting !== null,
    ];
    if (showDayRest) items.push(form.day_rest_mode !== 'blank');
    if (showMorning) {
      items.push(
        form.mangal_aarti ||
          form.narasimha_aarti ||
          form.tulasi_aarti ||
          form.guru_puja ||
          form.morning_class,
      );
    }
    if (showReading) items.push(form.reading !== null);
    for (const meta of visibleTargetFields) {
      items.push(form[meta.key] !== null);
    }
    if (showSloka) items.push(form.sloka !== null);
    return { done: items.filter(Boolean).length, total: items.length };
  }, [form, showDayRest, showMorning, showReading, showSloka, visibleTargetFields]);

  const sleepMarksPreview = useMemo(() => scoreSleepMarks(form.sleep), [form.sleep]);
  const dayRestValue =
    form.day_rest_mode === 'none'
      ? 0
      : form.day_rest_mode === 'minutes'
        ? form.day_rest_minutes
        : null;
  const dayRestMarksPreview = useMemo(
    () => (batchSpec?.restBand ? scoreDayRestMarks(dayRestValue, batchSpec.restBand) : null),
    [batchSpec?.restBand, dayRestValue],
  );
  const morningEarnedPreview = useMemo(() => {
    let total = 0;
    for (const item of MORNING_CHIPS) {
      if (form[item.key]) total += item.marks;
    }
    return total;
  }, [form]);

  const yesterdayRest = snapData?.yesterdayRest ?? null;
  const canCopyYesterday =
    editable &&
    Boolean(
      yesterdayRest &&
        (yesterdayRest.sleep || yesterdayRest.wake || yesterdayRest.dayRest !== null),
    );

  const handleCopyYesterday = () => {
    if (!yesterdayRest) return;
    updateForm((prev) =>
      copyYesterdayRest(prev, {
        sleep: yesterdayRest.sleep,
        wake: yesterdayRest.wake,
        day_rest: yesterdayRest.dayRest,
      }),
    );
  };

  const targetProgressText = (key: TargetKey): string => {
    const t = snapData?.weekSummary?.targets[key];
    if (!t || !t.target) return 'Tracked daily';
    const suffix = key === 'sloka' ? 'slokas' : 'min';
    const base = `${t.done} of ${t.target} ${suffix} this week`;
    if (key === 'preaching' && batchSpec?.preachingDailyTarget) {
      return `${base} (${batchSpec.preachingDailyTarget} min/day)`;
    }
    return base;
  };

  const handleSave = async () => {
    setWriteError(null);
    setFieldErrors({});
    setUpdateRequired(false);

    if (!snapData) {
      setWriteState('failed');
      setWriteError('Please retry loading today’s card before saving.');
      return;
    }

    if (!editable) {
      setWriteState('failed');
      setWriteError(lockedReason ?? 'This date is currently locked.');
      return;
    }

    const entry = toServerEntryPayload(form);
    const localValidation = validateCardEntryPayload(entry, batchSpec, form.mark_complete);
    if (!localValidation.valid) {
      const nextErrors: Record<string, string> = {};
      for (const issue of localValidation.issues) {
        if (!nextErrors[issue.field]) nextErrors[issue.field] = issue.message;
      }
      setFieldErrors(nextErrors);
      setWriteState('failed');
      setWriteError(localValidation.issues[0]?.message ?? 'Please check your highlighted card fields.');
      return;
    }

    const enqueueLocally = async (reason?: string) => {
      if (!userId) return;
      await cardOfflineQueue().enqueue(
        userId,
        {
          cardDate: selectedDate,
          entry,
          markComplete: form.mark_complete,
          clientVersion,
          savedAtIso: new Date().toISOString(),
        },
        selectedDate,
      );
      setFormDirty(false);
      setWriteState('queued');
      setWriteError(reason ?? null);
      queuedCardsHook.retry();
      if (selectedDate === todayStr && form.mark_complete) {
        void refreshLocalReminders(Boolean(session.data?.remindersEnabled), true).catch(() => undefined);
      }
    };

    if (isOffline) {
      await enqueueLocally();
      return;
    }

    setWriteState('saving');
    const result = await saveDailyCard.run({
      cardDate: selectedDate,
      entry,
      markComplete: form.mark_complete,
      clientVersion,
    });

    if (result && !result.conflict && !result.lockedReason && !result.nonRetryable && !result.error) {
      clearCardDraft(userId, selectedDate);
      setDraftRestored(false);
      setFormDirty(false);
      if (typeof result.version === 'number') setClientVersion(result.version);
      if (userId) await cardOfflineQueue().removeAfterConfirmed(userId, selectedDate);

      let feedback = extractScoreFeedback(result.score ?? null);
      if (!feedback && batchSpec) {
        const computed = scoreDailyOfficial(batchSpec, entry, rulesOverride);
        feedback = {
          rawEarned: computed.rawEarned,
          earned: computed.earned,
          maximum: computed.maximum,
          sleepMarks: computed.sleep.marks,
          dayRestMarks: computed.dayRest.marks,
          dayRestMax: computed.dayRest.maximum,
          wakeStatus: computed.wake.status,
          wakeMarks: computed.wake.marks,
          wakeMax: computed.wake.maximum,
          chantingValue: computed.chanting.value,
          chantingTarget: computed.chanting.target,
          chantingStatus: computed.chanting.status,
          chantingMarks: computed.chanting.marks,
          chantingMax: computed.chanting.maximum,
          bodyRawEarned: computed.body.rawEarned,
          bodyEarned: computed.body.earned,
          bodyMax: computed.body.maximum,
          bodyPct: computed.body.percentage,
          morningEnabled: computed.morning.enabled,
          morningEarned: computed.morning.earned,
          morningMax: computed.morning.maximum,
          reasons: computed.reasons,
        };
      }
      setSavedScore(feedback);
      setWriteState('saved');
      queuedCardsHook.retry();
      snapshot.retry();
      if (selectedDate === todayStr) {
        void refreshLocalReminders(Boolean(session.data?.remindersEnabled), form.mark_complete).catch(() => undefined);
      }
      return;
    }

    if (result?.updateRequired) {
      setUpdateRequired(true);
      setWriteState('failed');
      setWriteError(result.error ?? 'Please update the app to save your card.');
      return;
    }

    if (result?.conflict || saveDailyCard.state === 'conflict') {
      setConflictServerEntry(result?.serverEntry ?? null);
      setConflictServerVersion(result?.serverVersion ?? null);
      setWriteState('conflict');
      setWriteError(result?.error ?? saveDailyCard.error ?? 'A newer version of this card was saved elsewhere.');
      return;
    }

    if (result?.lockedReason) {
      setWriteState('failed');
      setWriteError(result.lockedReason);
      return;
    }

    if (result?.field) {
      setFieldErrors({ [result.field]: result.error ?? 'Please check this field.' });
      setWriteState('failed');
      setWriteError(result.error ?? 'Please check the highlighted field.');
      return;
    }

    if (!result?.nonRetryable && isNetworkSaveError(result?.error ?? saveDailyCard.error)) {
      await enqueueLocally();
      return;
    }

    setWriteState('failed');
    setWriteError(result?.error ?? saveDailyCard.error ?? 'Please check your card values and try again.');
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

  const readableDate = formatReadableDate(selectedDate);

  if (snapshot.status === 'loading' && !snapData) {
    return (
      <AppShell
        title="Today"
        subtitle={readableDate}
        showBack
        backTo="/"
        showNav
        activeTab="today"
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-card"
      >
        <StatePanel kind="loading" title="Loading today’s card" message="Checking your card and targets…" />
      </AppShell>
    );
  }

  // Defect #7: block saving completely if today's card failed to load online.
  if (snapshot.status === 'error' || (!snapData && !isOffline)) {
    return (
      <AppShell
        title="Today"
        subtitle={readableDate}
        showBack
        backTo="/"
        showNav
        activeTab="today"
        isOffline={isOffline}
        maintenanceMessage={maintenanceMessage}
        mainTestId="screen-card"
      >
        <StatePanel
          kind="error"
          title="Could not load today’s card"
          message={snapshot.error ?? 'Please check your connection and retry before editing.'}
          onRetry={snapshot.retry}
          testId="card-load-blocked"
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Today"
      subtitle={readableDate}
      showBack
      backTo="/"
      showNav
      activeTab="today"
      unreadUpdates={(snapData?.unreadUpdatesCount ?? 0) > 0}
      isOffline={isOffline}
      maintenanceMessage={maintenanceMessage}
      mainTestId="screen-card"
    >
      {/* Greeting, Readable Date, Done Count & Date Tabs */}
      <section className="card card--compact" aria-label="Today header and date selector">
        <div className="row-between">
          <div className="stack-sm" style={{ gap: '2px' }}>
            <span className="muted">
              {greetingByTime()}
              {snapData?.profile.fullName ? `, ${snapData.profile.fullName.split(' ')[0]}` : ''}
            </span>
            <h1 style={{ fontSize: 'var(--text-h2)' }}>{readableDate}</h1>
          </div>
          <span className="badge badge--teal tabular-nums" data-testid="card-done-count">
            {doneCountSummary.done} of {doneCountSummary.total} done
          </span>
        </div>

        <div className="date-tabs" role="group" aria-label="Editable dates">
          {editableDates.map((dateStr) => (
            <button
              key={dateStr}
              type="button"
              className="date-tab"
              aria-pressed={selectedDate === dateStr}
              data-testid={`today-date-${dateStr}`}
              onClick={() => setSelectedDate(dateStr)}
            >
              <span>{formatDateLabel(dateStr, todayStr)}</span>
              <span>{dateStr.slice(5)}</span>
            </button>
          ))}
        </div>

        <div className="row-between">
          <span className="caption">
            {snapData?.profile.batchName ? `${snapData.profile.batchName} targets` : 'Daily sadhana card'}
            {draftRestored ? ' · Draft restored from this phone' : ''}
          </span>
          {canCopyYesterday && (
            <button
              type="button"
              className="btn btn--secondary"
              data-testid="copy-yesterday-rest"
              onClick={handleCopyYesterday}
            >
              <Copy size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Same as yesterday</span>
            </button>
          )}
        </div>
      </section>

      {updateRequired && (
        <div className="banner banner--error" data-testid="today-update-required" role="alert">
          <div className="row-wrap">
            <AlertTriangle size={18} strokeWidth={1.75} aria-hidden="true" />
            <strong>Please update the app to save your card.</strong>
          </div>
          <p className="caption">
            Your draft stays safely on this phone and was not dropped.
          </p>
        </div>
      )}

      {queuedOutsideWindow.length > 0 && (
        <section className="banner banner--warning" data-testid="queued-locked-cards" role="status">
          <strong>Waiting for date unlock</strong>
          <p className="caption">
            These drafts stay safely on your phone. Ask your center in-charge to unlock the date so they can sync:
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
          message="Your edits save as a draft on this phone and wait to send when you reconnect."
          testId="today-offline"
        />
      )}

      {lockedReason && (
        <StatePanel kind="locked" title="Date locked" message={lockedReason} testId="today-state-locked" />
      )}

      {writeState === 'conflict' && (
        <section className="banner banner--warning" data-testid="today-state-conflict" role="alert">
          <strong>Saved conflict — choose which version to keep</strong>
          <p className="caption">{writeError ?? 'Another save updated this card while your phone had edits.'}</p>
          <div className="conflict-grid">
            <div className="card card--compact">
              <strong>On this phone</strong>
              <p className="caption">{formatEntrySummary(toServerEntryPayload(form))}</p>
              <button type="button" className="btn btn--secondary" onClick={() => resolveConflict('local')}>
                Keep phone version
              </button>
            </div>
            <div className="card card--compact">
              <strong>Existing saved card</strong>
              <p className="caption">{formatEntrySummary(conflictServerEntry ?? {})}</p>
              <button type="button" className="btn btn--secondary" onClick={() => resolveConflict('server')}>
                Use saved version
              </button>
            </div>
          </div>
        </section>
      )}

      {fieldErrors.total_minutes && (
        <div className="banner banner--error" data-testid="error-total_minutes" role="alert">
          <strong>Total minutes exceeded</strong>
          <p className="caption">{fieldErrors.total_minutes}</p>
        </div>
      )}

      <form
        className="stack-lg"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
      >
        {/* 1. REST CARD: Sleep, Wake, Day rest */}
        <section className="card" aria-labelledby="section-rest">
          <div className="row-between">
            <div className="row-wrap">
              <Moon size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
              <h2 id="section-rest">Rest</h2>
            </div>
            {sleepMarksPreview !== null && (
              <span className="badge badge--gold tabular-nums">Sleep: {sleepMarksPreview}/25</span>
            )}
          </div>

          {/* Sleep */}
          <div className="field">
            <div className="row-between">
              <label className="field__label" htmlFor="input-sleep">Slept at</label>
              <span className="caption tabular-nums">{form.sleep || 'Not set'}</span>
            </div>
            <div className="chip-group">
              {sleepPresets.map((time) => (
                <button
                  key={time}
                  type="button"
                  className="chip"
                  data-testid={`chip-sleep-${time}`}
                  aria-pressed={form.sleep === time}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, sleep: time }), 'sleep')}
                >
                  {time}
                </button>
              ))}
            </div>
            <input
              id="input-sleep"
              data-testid="field-sleep"
              type="time"
              aria-invalid={Boolean(fieldErrors.sleep)}
              value={form.sleep}
              disabled={!editable}
              onChange={(event) => updateForm((prev) => ({ ...prev, sleep: event.target.value }), 'sleep')}
            />
            {fieldErrors.sleep && (
              <p className="caption" style={{ color: 'var(--danger)' }} role="alert" data-testid="error-sleep">
                {fieldErrors.sleep}
              </p>
            )}
          </div>

          <hr className="divider" />

          {/* Wake */}
          <div className="field">
            <div className="row-between">
              <label className="field__label" htmlFor="input-wake">Woke at</label>
              <span className="badge badge--neutral">Marks not set yet</span>
            </div>
            <div className="chip-group">
              {wakePresets.map((time) => (
                <button
                  key={time}
                  type="button"
                  className="chip"
                  data-testid={`chip-wake-${time}`}
                  aria-pressed={form.wake === time}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, wake: time }), 'wake')}
                >
                  {time}
                </button>
              ))}
            </div>
            <input
              id="input-wake"
              data-testid="field-wake"
              type="time"
              aria-invalid={Boolean(fieldErrors.wake)}
              value={form.wake}
              disabled={!editable}
              onChange={(event) => updateForm((prev) => ({ ...prev, wake: event.target.value }), 'wake')}
            />
            {fieldErrors.wake && (
              <p className="caption" style={{ color: 'var(--danger)' }} role="alert" data-testid="error-wake">
                {fieldErrors.wake}
              </p>
            )}
          </div>

          {/* Day rest (filtered by batch restBand) */}
          {showDayRest && (
            <>
              <hr className="divider" />
              <div className="field">
                <div className="row-between">
                  <label className="field__label" htmlFor="input-day-rest">
                    Day rest (min)
                  </label>
                  {dayRestMarksPreview !== null && (
                    <span className="badge badge--gold tabular-nums">{dayRestMarksPreview}/25</span>
                  )}
                </div>
                <div className="chip-group">
                  <button
                    type="button"
                    className="chip"
                    data-testid="chip-day_rest-none"
                    aria-pressed={form.day_rest_mode === 'none'}
                    disabled={!editable}
                    onClick={() =>
                      updateForm((prev) => ({ ...prev, day_rest_mode: 'none', day_rest_minutes: 0 }), 'day_rest')
                    }
                  >
                    None (0)
                  </button>
                  {dayRestPresets.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className="chip"
                      data-testid={`chip-day_rest-${mins}`}
                      aria-pressed={form.day_rest_mode === 'minutes' && form.day_rest_minutes === mins}
                      disabled={!editable}
                      onClick={() =>
                        updateForm((prev) => ({ ...prev, day_rest_mode: 'minutes', day_rest_minutes: mins }), 'day_rest')
                      }
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
                <input
                  id="input-day-rest"
                  data-testid="field-day_rest"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={960}
                  placeholder="Minutes (0 if none)"
                  aria-invalid={Boolean(fieldErrors.day_rest)}
                  value={form.day_rest_mode === 'blank' ? '' : (form.day_rest_minutes ?? 0)}
                  disabled={!editable}
                  onChange={(event) => {
                    const raw = event.target.value;
                    if (raw === '') {
                      updateForm((prev) => ({ ...prev, day_rest_mode: 'blank', day_rest_minutes: null }), 'day_rest');
                      return;
                    }
                    const parsed = Math.max(0, Math.round(Number(raw)));
                    updateForm(
                      (prev) => ({
                        ...prev,
                        day_rest_mode: parsed === 0 ? 'none' : 'minutes',
                        day_rest_minutes: parsed,
                      }),
                      'day_rest',
                    );
                  }}
                />
                {fieldErrors.day_rest && (
                  <p className="caption" style={{ color: 'var(--danger)' }} role="alert" data-testid="error-day_rest">
                    {fieldErrors.day_rest}
                  </p>
                )}
              </div>
            </>
          )}
        </section>

        {/* 2. MORNING PROGRAM (5 toggles showing marks) */}
        {showMorning && (
          <section className="card" aria-labelledby="section-morning">
            <div className="row-between">
              <div className="row-wrap">
                <Sunrise size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--gold-text)' }} />
                <h2 id="section-morning">Morning program</h2>
              </div>
              <span className="badge badge--gold tabular-nums" data-testid="morning-marks-preview">
                {morningEarnedPreview} / 45
              </span>
            </div>
            <div className="chip-group" role="group" aria-label="Morning program items">
              {MORNING_CHIPS.map(({ key, label, marks }) => (
                <button
                  key={key}
                  type="button"
                  className="chip"
                  data-testid={`chip-${key}`}
                  aria-pressed={form[key]}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, [key]: !prev[key] }))}
                >
                  {label} ({marks})
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 3. PRACTICE CARD: Chanting rounds + Reading */}
        <section className="card" aria-labelledby="section-practice">
          <div className="row-between">
            <div className="row-wrap">
              <Sparkles size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
              <h2 id="section-practice">Practice</h2>
            </div>
            <span className="badge badge--neutral tabular-nums">
              {form.chanting ?? 0} of {chantingTarget} rounds · marks not set yet
            </span>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="input-chanting">Chanting rounds</label>
            <div className="stepper">
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Decrease chanting rounds"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, chanting: stepNumber(prev.chanting, -1, 0, 192) }), 'chanting')}
              >
                −1
              </button>
              <input
                id="input-chanting"
                data-testid="field-chanting"
                type="number"
                inputMode="numeric"
                min={0}
                max={192}
                placeholder="—"
                aria-invalid={Boolean(fieldErrors.chanting)}
                value={form.chanting ?? ''}
                disabled={!editable}
                onChange={(event) =>
                  updateForm(
                    (prev) => ({
                      ...prev,
                      chanting: event.target.value === '' ? null : Math.round(Number(event.target.value)),
                    }),
                    'chanting',
                  )
                }
              />
              <button
                type="button"
                className="btn btn--secondary"
                aria-label="Increase chanting rounds"
                disabled={!editable}
                onClick={() => updateForm((prev) => ({ ...prev, chanting: stepNumber(prev.chanting, 1, 0, 192) }), 'chanting')}
              >
                +1
              </button>
            </div>
            <div className="chip-group">
              {chantingPresets.map((rounds) => (
                <button
                  key={rounds}
                  type="button"
                  className="chip"
                  data-testid={`chip-chanting-${rounds}`}
                  aria-pressed={form.chanting === rounds}
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, chanting: rounds }), 'chanting')}
                >
                  {rounds}
                </button>
              ))}
            </div>
            {fieldErrors.chanting && (
              <p className="caption" style={{ color: 'var(--danger)' }} role="alert" data-testid="error-chanting">
                {fieldErrors.chanting}
              </p>
            )}
          </div>

          {showReading && (
            <>
              <hr className="divider" />
              <div className="field">
                <div className="row-between">
                  <label className="field__label" htmlFor="input-reading">
                    <BookOpen size={16} strokeWidth={1.75} aria-hidden="true" style={{ verticalAlign: 'text-bottom' }} /> Reading (min)
                  </label>
                  <span className="caption tabular-nums">{targetProgressText('reading')}</span>
                </div>
                <div className="stepper">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    aria-label="Decrease reading minutes by 15"
                    disabled={!editable}
                    onClick={() => updateForm((prev) => ({ ...prev, reading: stepNumber(prev.reading, -15) }), 'reading')}
                  >
                    −15
                  </button>
                  <input
                    id="input-reading"
                    data-testid="field-reading"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={960}
                    placeholder="—"
                    aria-invalid={Boolean(fieldErrors.reading)}
                    value={form.reading ?? ''}
                    disabled={!editable}
                    onChange={(event) =>
                      updateForm(
                        (prev) => ({
                          ...prev,
                          reading: event.target.value === '' ? null : Math.round(Number(event.target.value)),
                        }),
                        'reading',
                      )
                    }
                  />
                  <button
                    type="button"
                    className="btn btn--secondary"
                    aria-label="Increase reading minutes by 15"
                    disabled={!editable}
                    onClick={() => updateForm((prev) => ({ ...prev, reading: stepNumber(prev.reading, 15) }), 'reading')}
                  >
                    +15
                  </button>
                </div>
                <div className="chip-group">
                  {[15, 30, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className="chip"
                      aria-pressed={form.reading === m}
                      disabled={!editable}
                      onClick={() => updateForm((prev) => ({ ...prev, reading: stepNumber(prev.reading, m) }), 'reading')}
                    >
                      +{m}
                    </button>
                  ))}
                </div>
                {fieldErrors.reading && (
                  <p className="caption" style={{ color: 'var(--danger)' }} role="alert" data-testid="error-reading">
                    {fieldErrors.reading}
                  </p>
                )}
              </div>
            </>
          )}
        </section>

        {/* 4. CLASSES & SEVA (filtered by batch targets) */}
        {visibleTargetFields.length > 0 && (
          <section className="card" aria-labelledby="section-classes-seva">
            <div className="row-wrap">
              <Headphones size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--teal)' }} />
              <h2 id="section-classes-seva">Classes and seva</h2>
            </div>

            {visibleTargetFields.map((meta, idx) => (
              <div key={meta.key} className="field">
                {idx > 0 && <hr className="divider" />}
                <div className="row-between">
                  <label className="field__label" htmlFor={`input-${meta.key}`}>{meta.label}</label>
                  <span className="caption tabular-nums">{targetProgressText(meta.key)}</span>
                </div>
                <div className="stepper">
                  <button
                    type="button"
                    className="btn btn--secondary"
                    aria-label={`Decrease ${meta.label} by 15`}
                    disabled={!editable}
                    onClick={() =>
                      updateForm((prev) => ({ ...prev, [meta.key]: stepNumber(prev[meta.key], -15) }), meta.key)
                    }
                  >
                    −15
                  </button>
                  <input
                    id={`input-${meta.key}`}
                    data-testid={`field-${meta.key}`}
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={960}
                    placeholder="—"
                    aria-invalid={Boolean(fieldErrors[meta.key])}
                    value={form[meta.key] ?? ''}
                    disabled={!editable}
                    onChange={(event) =>
                      updateForm(
                        (prev) => ({
                          ...prev,
                          [meta.key]: event.target.value === '' ? null : Math.round(Number(event.target.value)),
                        }),
                        meta.key,
                      )
                    }
                  />
                  <button
                    type="button"
                    className="btn btn--secondary"
                    aria-label={`Increase ${meta.label} by 15`}
                    disabled={!editable}
                    onClick={() =>
                      updateForm((prev) => ({ ...prev, [meta.key]: stepNumber(prev[meta.key], 15) }), meta.key)
                    }
                  >
                    +15
                  </button>
                </div>
                {fieldErrors[meta.key] && (
                  <p
                    className="caption"
                    style={{ color: 'var(--danger)' }}
                    role="alert"
                    data-testid={`error-${meta.key}`}
                  >
                    {fieldErrors[meta.key]}
                  </p>
                )}
              </div>
            ))}

            {visibleTargetFields.some((item) => item.key === 'seva') && (
              <label className="field">
                <span className="field__label">
                  <HeartHandshake size={16} strokeWidth={1.75} aria-hidden="true" style={{ verticalAlign: 'text-bottom' }} /> Seva note (optional)
                </span>
                <input
                  data-testid="field-seva-note"
                  type="text"
                  maxLength={500}
                  placeholder="Short note (optional)"
                  aria-invalid={Boolean(fieldErrors.seva_note)}
                  value={form.seva_note}
                  disabled={!editable}
                  onChange={(event) => updateForm((prev) => ({ ...prev, seva_note: event.target.value }), 'seva_note')}
                />
                {fieldErrors.seva_note && (
                  <p className="caption" style={{ color: 'var(--danger)' }} role="alert" data-testid="error-seva_note">
                    {fieldErrors.seva_note}
                  </p>
                )}
              </label>
            )}
          </section>
        )}

        {/* 5. SLOKA (weekly count) */}
        {showSloka && (
          <section className="card" aria-labelledby="section-sloka">
            <div className="row-between">
              <div className="row-wrap">
                <Sun size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--gold-text)' }} />
                <h2 id="section-sloka">Sloka</h2>
              </div>
              <span className="caption tabular-nums">{targetProgressText('sloka')}</span>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="input-sloka">Slokas memorized today</label>
              <div className="stepper">
                <button
                  type="button"
                  className="btn btn--secondary"
                  aria-label="Decrease sloka count by 1"
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, sloka: stepNumber(prev.sloka, -1, 0, 20) }), 'sloka')}
                >
                  −1
                </button>
                <input
                  id="input-sloka"
                  data-testid="field-sloka"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={20}
                  placeholder="—"
                  aria-invalid={Boolean(fieldErrors.sloka)}
                  value={form.sloka ?? ''}
                  disabled={!editable}
                  onChange={(event) =>
                    updateForm(
                      (prev) => ({
                        ...prev,
                        sloka: event.target.value === '' ? null : Math.round(Number(event.target.value)),
                      }),
                      'sloka',
                    )
                  }
                />
                <button
                  type="button"
                  className="btn btn--secondary"
                  aria-label="Increase sloka count by 1"
                  disabled={!editable}
                  onClick={() => updateForm((prev) => ({ ...prev, sloka: stepNumber(prev.sloka, 1, 0, 20) }), 'sloka')}
                >
                  +1
                </button>
              </div>
              {fieldErrors.sloka && (
                <p className="caption" style={{ color: 'var(--danger)' }} role="alert" data-testid="error-sloka">
                  {fieldErrors.sloka}
                </p>
              )}
            </div>
          </section>
        )}

        {/* Sticky Bottom Save Bar */}
        <div className="sticky-save-bar">
          <div className="row-between">
            <span
              className={`badge ${
                writeState === 'saved'
                  ? 'badge--saved'
                  : writeState === 'queued'
                    ? 'badge--warning'
                    : writeState === 'failed'
                      ? 'badge--error'
                      : 'badge--neutral'
              }`}
              data-testid={
                writeState === 'saved'
                  ? 'today-state-saved'
                  : writeState === 'queued'
                    ? 'today-state-queued'
                    : writeState === 'failed'
                      ? 'today-state-failed'
                      : writeState === 'saving'
                        ? 'today-state-saving'
                        : 'today-save-status'
              }
            >
              {writeState === 'saved'
                ? 'Saved'
                : writeState === 'saving'
                  ? 'Saving…'
                  : writeState === 'queued'
                    ? 'Waiting to send'
                    : writeState === 'failed'
                      ? 'Check fields'
                      : formDirty
                        ? 'Draft saved on phone'
                        : 'Ready'}
            </span>
            {writeError && writeState === 'failed' && (
              <span className="caption" style={{ color: 'var(--danger)' }}>{writeError}</span>
            )}
          </div>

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
            className="btn btn--primary btn--full"
            disabled={!editable || writeState === 'saving' || saveDailyCard.state === 'saving'}
          >
            <Save size={20} strokeWidth={1.75} aria-hidden="true" />
            <span>
              {writeState === 'saving' || saveDailyCard.state === 'saving'
                ? 'Saving…'
                : form.mark_complete
                  ? 'Save & mark complete'
                  : 'Save'}
            </span>
          </button>
        </div>
      </form>

      {/* Post-save feedback: marks earned & why */}
      {savedScore && (
        <section className="card" data-testid="today-score-summary" aria-label="Marks earned and why">
          <div className="row-between">
            <div className="row-wrap">
              <Award size={20} strokeWidth={1.75} aria-hidden="true" style={{ color: 'var(--gold-text)' }} />
              <h3>Marks earned &amp; why</h3>
            </div>
            {savedScore.earned !== null && savedScore.maximum !== null && (
              <span className="badge badge--gold tabular-nums">
                {savedScore.earned} of {savedScore.maximum} marks
              </span>
            )}
          </div>

          <div className="score-grid">
            {savedScore.bodyEarned !== null && savedScore.bodyMax !== null && (
              <div className="score-tile">
                <span className="score-tile__label">Body</span>
                <span className="score-tile__value">{savedScore.bodyEarned} of {savedScore.bodyMax}</span>
              </div>
            )}
            {savedScore.morningEnabled && savedScore.morningEarned !== null && savedScore.morningMax !== null && savedScore.morningMax > 0 && (
              <div className="score-tile">
                <span className="score-tile__label">Morning</span>
                <span className="score-tile__value">{savedScore.morningEarned} of {savedScore.morningMax}</span>
              </div>
            )}
          </div>

          <ul className="stack-sm" style={{ margin: 0, paddingLeft: '1.15rem' }}>
            {savedScore.sleepMarks !== null && (
              <li className="caption tabular-nums">Sleep {savedScore.sleepMarks} of 25</li>
            )}
            {savedScore.dayRestMax !== null && savedScore.dayRestMax > 0 && savedScore.dayRestMarks !== null && (
              <li className="caption tabular-nums">Day rest {savedScore.dayRestMarks} of 25</li>
            )}
            {savedScore.morningEnabled && savedScore.morningEarned !== null && savedScore.morningMax !== null && savedScore.morningMax > 0 && (
              <li className="caption tabular-nums">Morning {savedScore.morningEarned} of {savedScore.morningMax}</li>
            )}
            <li className="caption tabular-nums">
              {savedScore.wakeStatus === 'scored' && savedScore.wakeMarks !== null && savedScore.wakeMax !== null
                ? `Wake-up ${savedScore.wakeMarks} of ${savedScore.wakeMax}`
                : 'Wake-up: marks not set yet'}
            </li>
            <li className="caption tabular-nums">
              {savedScore.chantingStatus === 'scored' && savedScore.chantingMarks !== null && savedScore.chantingMax !== null
                ? `Chanting ${savedScore.chantingValue ?? 0} of ${savedScore.chantingTarget} rounds: ${savedScore.chantingMarks} of ${savedScore.chantingMax}`
                : `Chanting ${savedScore.chantingValue ?? 0} of ${savedScore.chantingTarget} rounds (marks not set yet)`}
            </li>
            {savedScore.bodyRawEarned !== null &&
              savedScore.bodyRawEarned < 0 &&
              savedScore.earned !== null &&
              savedScore.maximum !== null && (
                <li className="caption tabular-nums">
                  Body floors at 0% (raw {savedScore.bodyRawEarned} of {savedScore.bodyMax}); daily net total {savedScore.earned} of {savedScore.maximum}.
                </li>
              )}
          </ul>
        </section>
      )}
    </AppShell>
  );
}
