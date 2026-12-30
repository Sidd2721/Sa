import { useCallback, useEffect, useState } from 'react';
import {
  addDays,
  computedAge,
  indiaDate,
  isDateEditable,
  pendingQuota,
  streakEndingTodayOrYesterday,
  type AccountStatus,
  type DateString,
  type SessionSnapshot,
  weeklyTotals,
} from '@sadhana/shared';
import { authConfigurationError, getSupabaseClient } from '../auth/client';
import { configureConsumerPushNotifications } from '../notifications/pushRegistration';
import type { ReadHook, WriteHook, WriteState } from './contract';

const initialSession: SessionSnapshot = {
  userId: null, status: null, isOffline: false, sessionWasPreviouslyEstablished: false,
  legalConsentVersion: null, requiredLegalConsentVersion: 'v1', hasProfile: false,
  age: null, guardianConfirmed: false, remindersExplained: false,
};

function deriveAccountLockedReason(
  status: AccountStatus | null,
  accessUntil: string | null | undefined,
  todayIst: string,
): string | null {
  if (status === 'pending') {
    return 'Your account is pending approval by your center.';
  }
  if (status === 'suspended') {
    return 'Your account is suspended. Please contact your center in-charge.';
  }
  if (status === 'blocked') {
    return 'Your account is blocked. Please contact your center in-charge.';
  }
  if (status === 'expired' || (accessUntil && accessUntil < todayIst)) {
    return 'Your center access window has expired. Ask your center in-charge to extend your access date.';
  }
  return null;
}

export function useSession(): ReadHook<SessionSnapshot> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const [data, setData] = useState(initialSession);
  const [status, setStatus] = useState<ReadHook<SessionSnapshot>['status']>(configurationError ? 'error' : 'loading');
  const [error, setError] = useState<string | null>(configurationError);
  const [lockedReason, setLockedReason] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      setLockedReason(null);
      return;
    }
    setStatus('loading');
    const result = await client.auth.getSession();
    if (result.error) {
      setStatus(navigator.onLine ? 'error' : 'offline');
      setError(result.error.message);
      return;
    }
    const session = result.data.session;
    const userId = session?.user.id ?? null;
    if (!session?.user) {
      const marker = localStorage.getItem('sadhana.session-established') === '1';
      setData((current) => ({ ...current, userId: null, sessionWasPreviouslyEstablished: marker, isOffline: !navigator.onLine }));
      setStatus(!navigator.onLine && marker ? 'offline' : 'ready');
      setError(null);
      setLockedReason(null);
      return;
    }
    localStorage.setItem('sadhana.session-established', '1');
    void client.rpc('record_app_open');
    const profileResult = await client
      .from('profiles')
      .select('status,birth_date,access_until')
      .eq('user_id', userId)
      .maybeSingle();
    if (profileResult.error) {
      setStatus(navigator.onLine ? 'error' : 'offline');
      setError(profileResult.error.message);
      return;
    }
    const profile = profileResult.data;
    const age = profile?.birth_date ? Math.max(0, computedAge(profile.birth_date)) : null;
    const [privacy, guardian, reminders] = await Promise.all([
      client.from('consents').select('version').eq('user_id', userId).eq('kind', 'privacy').order('created_at', { ascending: false }).limit(1).maybeSingle(),
      client.from('consents').select('confirmed_at').eq('user_id', userId).eq('kind', 'guardian').not('confirmed_at', 'is', null).limit(1).maybeSingle(),
      client.from('consents').select('granted').eq('user_id', userId).eq('kind', 'reminders').limit(1).maybeSingle(),
    ]);
    const accountStatus = (profile?.status as AccountStatus | undefined) ?? 'pending';
    const todayIst = indiaDate(new Date());
    setLockedReason(deriveAccountLockedReason(accountStatus, profile?.access_until as string | null | undefined, todayIst));
    setData((current) => ({
      ...current,
      userId,
      status: accountStatus,
      isOffline: !navigator.onLine,
      sessionWasPreviouslyEstablished: true,
      legalConsentVersion: privacy.data?.version ?? null,
      hasProfile: Boolean(profile?.birth_date),
      age,
      guardianConfirmed: Boolean(guardian.data?.confirmed_at),
      remindersExplained: Boolean(reminders.data),
    }));
    setStatus(navigator.onLine ? 'ready' : 'offline');
    setError(null);
  }, [client, configurationError]);

  useEffect(() => {
    void refresh();
    if (!client) return undefined;
    const { data: authListener } = client.auth.onAuthStateChange((_event, session) => {
      const userId = session?.user.id ?? null;
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      setData((current) => ({
        ...current,
        userId: userId ?? (offline ? current.userId : null),
        isOffline: offline,
        sessionWasPreviouslyEstablished: offline
          ? current.sessionWasPreviouslyEstablished || Boolean(userId)
          : Boolean(userId),
      }));
      setStatus((prev) => (offline || (prev === 'offline' && !userId) ? 'offline' : 'ready'));
      setError(null);
    });
    return () => authListener.subscription.unsubscribe();
  }, [client, refresh]);

  useEffect(() => {
    if (!client || !data.userId || data.status !== 'active' || !data.remindersExplained) return undefined;
    void configureConsumerPushNotifications(client).catch((cause) => console.warn('FCM setup failed', cause));
    return undefined;
  }, [client, data.userId, data.status, data.remindersExplained]);

  return { data, status, error, lockedReason, retry: () => { void refresh(); } };
}

export type TodayData = Readonly<{
  date: DateString;
  saved: boolean;
  unlocked: boolean;
  editable: boolean;
}>;

const CARD_LOCK_MESSAGES: Record<string, string> = {
  profile_missing: 'Complete your profile before filling today’s card.',
  account_pending: 'Your account is pending approval by your center.',
  account_suspended: 'Your account is suspended. Please contact your center in-charge.',
  account_blocked: 'Your account is blocked. Please contact your center in-charge.',
  account_expired: 'Your center access window has expired. Ask your center in-charge to extend your access date.',
  no_assignment: 'Your account is not assigned to a center and batch yet.',
  future_date: 'Future dates cannot be filled ahead of time.',
  date_locked: 'Only today and the previous 2 days (IST) are open for editing. Ask your center in-charge to unlock an older date.',
};

export function useToday(selectedDate?: DateString): ReadHook<TodayData> {
  const client = getSupabaseClient();
  const fallbackToday = indiaDate(new Date());
  const [serverToday, setServerToday] = useState<DateString>(fallbackToday);
  const targetDate = selectedDate ?? serverToday;
  const fallbackEditable = isDateEditable(targetDate, new Date());
  const [editable, setEditable] = useState<boolean>(fallbackEditable);
  const [unlocked, setUnlocked] = useState<boolean>(false);
  const [lockedReason, setLockedReason] = useState<string | null>(
    fallbackEditable ? null : CARD_LOCK_MESSAGES.date_locked!,
  );

  const checkLockStatus = useCallback(async () => {
    const localEditable = isDateEditable(targetDate, new Date());
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setEditable(localEditable);
      setUnlocked(false);
      setLockedReason(localEditable ? null : CARD_LOCK_MESSAGES.date_locked!);
      return;
    }

    const sessionRes = await client.auth.getSession();
    if (!sessionRes.data.session?.user) {
      setEditable(localEditable);
      setUnlocked(false);
      setLockedReason(localEditable ? null : CARD_LOCK_MESSAGES.date_locked!);
      return;
    }

    const rpcRes = await client.rpc('get_card_lock_status', { p_card_date: targetDate });
    if (rpcRes.error || !rpcRes.data || typeof rpcRes.data !== 'object') {
      setEditable(localEditable);
      setUnlocked(false);
      setLockedReason(localEditable ? null : CARD_LOCK_MESSAGES.date_locked!);
      return;
    }

    const payload = rpcRes.data as {
      today?: string;
      editable?: boolean;
      unlocked_dates?: string[];
      locked_reason?: string | null;
    };
    if (typeof payload.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.today)) {
      setServerToday(payload.today as DateString);
    }
    const unlockedList = Array.isArray(payload.unlocked_dates) ? payload.unlocked_dates : [];
    const isUnlocked = unlockedList.includes(targetDate);
    const isEditableNow = typeof payload.editable === 'boolean' ? payload.editable : localEditable || isUnlocked;
    const reasonCode = payload.locked_reason ?? null;

    setUnlocked(isUnlocked);
    setEditable(isEditableNow);
    setLockedReason(
      isEditableNow
        ? null
        : (reasonCode && CARD_LOCK_MESSAGES[reasonCode]) || CARD_LOCK_MESSAGES.date_locked!,
    );
  }, [client, targetDate]);

  useEffect(() => {
    void checkLockStatus();
  }, [checkLockStatus]);

  return {
    data: { date: serverToday, saved: false, unlocked, editable },
    status: 'ready',
    error: null,
    lockedReason,
    retry: () => { void checkLockStatus(); },
  };
}

export type CenterScoresData = Readonly<{
  centerId: string;
  centerName: string | null;
  weekStart: DateString;
  eligibleCount: number;
  averagePercentage: number | null;
  filledCount: number;
  computedAt: string | null;
}>;

export function useCenterScores(weekStartDate: DateString): ReadHook<CenterScoresData> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const [data, setData] = useState<CenterScoresData | null>(null);
  const [status, setStatus] = useState<ReadHook<CenterScoresData>['status']>(configurationError ? 'error' : 'loading');
  const [error, setError] = useState<string | null>(configurationError);
  const [lockedReason, setLockedReason] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      setLockedReason(null);
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline');
      setError(null);
      return;
    }
    setStatus('loading');
    setError(null);
    setLockedReason(null);

    const sessionRes = await client.auth.getSession();
    if (sessionRes.error) {
      setStatus(navigator.onLine ? 'error' : 'offline');
      setError(sessionRes.error.message);
      return;
    }
    const userId = sessionRes.data.session?.user.id;
    if (!userId) {
      setData(null);
      setStatus('empty');
      setLockedReason('Sign in to view your center scores.');
      return;
    }

    const rpcRes = await client.rpc('get_center_scores', { p_week_start: weekStartDate });
    if (rpcRes.error) {
      if (rpcRes.error.message.includes('account_not_active')) {
        const profileRes = await client
          .from('profiles')
          .select('status,access_until')
          .eq('user_id', userId)
          .maybeSingle();
        const accountLock = deriveAccountLockedReason(
          (profileRes.data?.status as AccountStatus | undefined) ?? 'pending',
          profileRes.data?.access_until as string | null | undefined,
          indiaDate(new Date()),
        );
        setData(null);
        setStatus('empty');
        setLockedReason(accountLock ?? 'Your account is not active yet.');
        return;
      }
      setStatus(navigator.onLine ? 'error' : 'offline');
      setError(rpcRes.error.message);
      return;
    }

    const rows = Array.isArray(rpcRes.data) ? rpcRes.data : [];
    const stats = rows[0] as {
      center_id?: string;
      center_name?: string | null;
      week_start?: string;
      eligible_count?: number;
      average_percentage?: number | string | null;
      filled_count?: number;
      computed_at?: string | null;
    } | undefined;

    if (!stats || !stats.center_id) {
      setData(null);
      setStatus('empty');
      setLockedReason('Center statistics for this week have not been computed yet.');
      return;
    }

    const eligibleCount = Number(stats.eligible_count ?? 0);
    const averagePercentage = stats.average_percentage === null || stats.average_percentage === undefined
      ? null
      : Number(stats.average_percentage);

    setData({
      centerId: stats.center_id,
      centerName: stats.center_name ?? null,
      weekStart: (stats.week_start as DateString | undefined) ?? weekStartDate,
      eligibleCount,
      averagePercentage,
      filledCount: Number(stats.filled_count ?? 0),
      computedAt: stats.computed_at ?? null,
    });
    setLockedReason(
      eligibleCount < 5
        ? 'Center average is hidden (—) when fewer than 5 eligible devotees are in the center.'
        : averagePercentage === null
          ? 'Official batch score charts are not supplied yet (TEST_ONLY / BLOCKED).'
          : null,
    );
    setStatus('ready');
  }, [client, configurationError, weekStartDate]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { data, status, error, lockedReason, retry: () => { void refresh(); } };
}

type CardRow = Readonly<{
  card_date?: string;
  is_complete?: boolean;
  score?: unknown;
}>;

export type MyProgressData = Readonly<{
  weekStart: DateString;
  weekEnd: DateString;
  cards: readonly CardHistoryRow[];
  completeDays: number;
  percentage: number | null;
  filled: number;
  expected: number;
  streak: number;
  scoringBlocked: boolean;
}>;

export type CardHistoryRow = Readonly<{
  date: DateString;
  complete: boolean;
  percentage: number | null;
  scoreBlocked: boolean;
}>;

function cardHistoryRows(rows: readonly CardRow[]): CardHistoryRow[] {
  return rows.flatMap((row) => {
    if (typeof row.card_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.card_date)) return [];
    const score = row.score && typeof row.score === 'object' ? row.score as Record<string, unknown> : null;
    const rawPercentage = score?.percentage;
    const percentage = typeof rawPercentage === 'number' && Number.isFinite(rawPercentage) ? rawPercentage : null;
    return [{
      date: row.card_date as DateString,
      complete: row.is_complete === true,
      percentage,
      scoreBlocked: score?.blocked === true || score?.test_only === true || percentage === null,
    }];
  });
}

export function useMyProgress(weekStartDate: DateString): ReadHook<MyProgressData> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const [data, setData] = useState<MyProgressData | null>(null);
  const [status, setStatus] = useState<ReadHook<MyProgressData>['status']>(configurationError ? 'error' : 'loading');
  const [error, setError] = useState<string | null>(configurationError);

  const refresh = useCallback(async () => {
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline');
      setError(null);
      return;
    }
    setStatus('loading');
    setError(null);
    const sessionResult = await client.auth.getSession();
    const userId = sessionResult.data.session?.user.id;
    if (sessionResult.error) {
      setStatus('error');
      setError(sessionResult.error.message);
      return;
    }
    if (!userId) {
      setData(null);
      setStatus('empty');
      setError(null);
      return;
    }
    const weekEnd = addDays(weekStartDate, 6);
    const [profileResult, cardsResult, streakResult] = await Promise.all([
      client.from('profiles').select('joined_on').eq('user_id', userId).maybeSingle(),
      client.from('cards').select('card_date,is_complete,score').eq('user_id', userId).gte('card_date', weekStartDate).lte('card_date', weekEnd),
      client.rpc('get_my_streak'),
    ]);
    if (profileResult.error || cardsResult.error || streakResult.error) {
      const firstError = profileResult.error ?? cardsResult.error ?? streakResult.error;
      setStatus('error');
      setError(firstError?.message ?? 'Unable to load progress.');
      return;
    }
    const cards = cardHistoryRows((cardsResult.data ?? []) as CardRow[]);
    const totals = weeklyTotals(cards.map((card) => ({ date: card.date, complete: card.complete, percentage: card.percentage })), weekStartDate);
    const joinedOn = typeof profileResult.data?.joined_on === 'string'
      ? profileResult.data.joined_on as DateString
      : weekStartDate;
    const completedDates = new Set(cards.filter((card) => card.complete).map((card) => card.date));
    const quota = pendingQuota(joinedOn, indiaDate(new Date()), completedDates);
    setData({
      weekStart: weekStartDate,
      weekEnd,
      cards,
      completeDays: totals.completeDays,
      percentage: totals.percentage,
      filled: quota.filled,
      expected: quota.expected,
      streak: Number(streakResult.data ?? streakEndingTodayOrYesterday(completedDates)),
      scoringBlocked: cards.some((card) => card.scoreBlocked),
    });
    setStatus('ready');
  }, [client, configurationError, weekStartDate]);

  useEffect(() => { void refresh(); }, [refresh]);
  return { data, status, error, retry: () => { void refresh(); } };
}

export type MyCalendarData = Readonly<{ cards: readonly CardHistoryRow[] }>;

export function useMyCalendar(monthStart: DateString, monthEnd: DateString): ReadHook<MyCalendarData> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const [data, setData] = useState<MyCalendarData | null>(null);
  const [status, setStatus] = useState<ReadHook<MyCalendarData>['status']>(configurationError ? 'error' : 'loading');
  const [error, setError] = useState<string | null>(configurationError);

  const refresh = useCallback(async () => {
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline');
      setError(null);
      return;
    }
    setStatus('loading');
    const sessionResult = await client.auth.getSession();
    if (sessionResult.error) {
      setStatus('error');
      setError(sessionResult.error.message);
      return;
    }
    const userId = sessionResult.data.session?.user.id;
    if (!userId) {
      setData(null);
      setStatus('empty');
      setError(null);
      return;
    }
    const result = await client.from('cards').select('card_date,is_complete,score').eq('user_id', userId).gte('card_date', monthStart).lte('card_date', monthEnd).order('card_date');
    if (result.error) {
      setStatus('error');
      setError(result.error.message);
      return;
    }
    setData({ cards: cardHistoryRows((result.data ?? []) as CardRow[]) });
    setError(null);
    setStatus('ready');
  }, [client, configurationError, monthEnd, monthStart]);

  useEffect(() => { void refresh(); }, [refresh]);
  return { data, status, error, retry: () => { void refresh(); } };
}

export type ProfileWriteInput = Readonly<{
  fullName: string;
  birthDate: string;
  phone: string;
  phoneSharingConsent: boolean;
}>;

export function useSaveProfile(): WriteHook<ProfileWriteInput, boolean> {
  const [state, setState] = useState<WriteState>('idle');
  const [error, setError] = useState<string | null>(null);
  const client = getSupabaseClient();
  const run = useCallback(async (input: ProfileWriteInput) => {
    setState('saving');
    setError(null);
    if (!navigator.onLine || !client) {
      setState('queued');
      setError(!client ? 'Profile service is not configured.' : 'Saved locally; connect to send profile changes.');
      return false;
    }
    const result = await client.rpc('update_my_profile', {
      p_full_name: input.fullName,
      p_birth_date: input.birthDate,
      p_phone: input.phone.trim() || null,
      p_phone_sharing_consent: input.phoneSharingConsent,
    });
    if (result.error) {
      setState('failed');
      setError(result.error.message);
      return false;
    }
    setState('saved');
    return true;
  }, [client]);
  return { run, state, error };
}

export type ConsentWriteInput = Readonly<{
  kind: 'privacy' | 'terms' | 'reminders';
  version: string;
  granted: boolean;
}>;

export function useSaveConsent(): WriteHook<ConsentWriteInput, boolean> {
  const [state, setState] = useState<WriteState>('idle');
  const [error, setError] = useState<string | null>(null);
  const client = getSupabaseClient();
  const run = useCallback(async (input: ConsentWriteInput) => {
    setState('saving');
    setError(null);
    if (!navigator.onLine || !client) {
      setState('queued');
      setError(!client ? 'Consent service is not configured.' : 'Connect to record consent.');
      return false;
    }
    const result = await client.rpc('record_consent', {
      p_kind: input.kind,
      p_version: input.version,
      p_granted: input.granted,
    });
    if (result.error) {
      setState('failed');
      setError(result.error.message);
      return false;
    }
    setState('saved');
    return true;
  }, [client]);
  return { run, state, error };
}

export type GuardianWriteInput = Readonly<{
  name: string;
  contact: string;
}>;

export function useSubmitGuardian(): WriteHook<GuardianWriteInput, boolean> {
  const [state, setState] = useState<WriteState>('idle');
  const [error, setError] = useState<string | null>(null);
  const client = getSupabaseClient();
  const run = useCallback(async (input: GuardianWriteInput) => {
    setState('saving');
    setError(null);
    if (!navigator.onLine || !client) {
      setState('failed');
      setError(!client ? 'Guardian service is not configured.' : 'Connect to submit guardian details.');
      return false;
    }
    const result = await client.rpc('submit_guardian_request', {
      p_guardian_name: input.name.trim(),
      p_guardian_contact: input.contact.trim(),
    });
    if (result.error) {
      setState('failed');
      setError(result.error.message);
      return false;
    }
    setState('saved');
    return true;
  }, [client]);
  return { run, state, error };
}

export type DailyCardWriteInput = Readonly<{
  cardDate: DateString;
  entry: Record<string, unknown>;
  markComplete: boolean;
  clientVersion: number;
}>;

export type DailyCardWriteResult = Readonly<{
  version?: number | undefined;
  conflict?: boolean | undefined;
  serverEntry?: Record<string, unknown> | undefined;
  serverVersion?: number | undefined;
  error?: string | undefined;
}>;

export function useSaveDailyCard(): WriteHook<DailyCardWriteInput, DailyCardWriteResult | null> {
  const [state, setState] = useState<WriteState>('idle');
  const [error, setError] = useState<string | null>(null);
  const client = getSupabaseClient();
  const run = useCallback(async (input: DailyCardWriteInput): Promise<DailyCardWriteResult | null> => {
    setState('saving');
    setError(null);
    if (!client) {
      setState('failed');
      setError('Card service is not configured.');
      return null;
    }
    const result = await client.functions.invoke('save-entry', {
      body: { cardDate: input.cardDate, payload: input.entry, markComplete: input.markComplete, clientVersion: input.clientVersion },
    });
    if (result.error) {
      let message: string = typeof result.error.message === 'string' && result.error.message ? result.error.message : 'Unable to save card.';
      let serverEntry: Record<string, unknown> | undefined;
      let serverVersion: number | undefined;
      let isConflict = message.toLowerCase().includes('409') || message.toLowerCase().includes('stale');
      const context = (result.error as { context?: Response }).context;
      if (context && typeof context.json === 'function') {
        if (context.status === 409) isConflict = true;
        try {
          const body = await context.json() as {
            error?: string;
            lockedReason?: string;
            conflict?: { server_version?: number; current_version?: number; server_entry?: Record<string, unknown> };
          };
          if (typeof body.lockedReason === 'string' && body.lockedReason) message = body.lockedReason;
          else if (typeof body.error === 'string' && body.error && body.error !== 'conflict') message = body.error;
          if (body.conflict?.server_entry) serverEntry = body.conflict.server_entry;
          const resolvedVersion = body.conflict?.server_version ?? body.conflict?.current_version;
          if (typeof resolvedVersion === 'number') serverVersion = resolvedVersion;
        } catch {
          // Ignore non-JSON error responses.
        }
      }
      setState(isConflict ? 'conflict' : 'failed');
      setError(message);
      return isConflict
        ? {
            conflict: true,
            error: message,
            ...(serverEntry ? { serverEntry } : {}),
            ...(serverVersion !== undefined ? { serverVersion } : {}),
          }
        : null;
    }
    const data = (result.data as { data?: { version?: number } } | null)?.data ?? result.data as { version?: number } | null;
    setState('saved');
    return data ?? {};
  }, [client]);
  return { run, state, error };
}

export type DeleteAccountInput = Readonly<{
  provider: 'email' | 'google';
  password?: string;
  reauthAccessToken?: string;
  confirm: boolean;
}>;

export type DeleteAccountResult = Readonly<{ deleted: boolean }>;

export function useDeleteAccount(): WriteHook<DeleteAccountInput, DeleteAccountResult | null> {
  const [state, setState] = useState<WriteState>('idle');
  const [error, setError] = useState<string | null>(null);
  const client = getSupabaseClient();
  const run = useCallback(async (input: DeleteAccountInput) => {
    setState('saving');
    setError(null);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setState('failed');
      setError('Account deletion requires an active internet connection.');
      return null;
    }
    if (!client) {
      setState('failed');
      setError('Account deletion service is not configured.');
      return null;
    }
    const result = await client.functions.invoke('delete-account', {
      body: {
        provider: input.provider,
        password: input.password,
        reauthAccessToken: input.reauthAccessToken,
        confirm: input.confirm,
      },
    });
    if (result.error) {
      setState('failed');
      setError(result.error.message || 'Unable to delete account.');
      return null;
    }
    const payload = result.data as { deleted?: boolean; error?: string } | null;
    if (!payload?.deleted) {
      setState('failed');
      setError(payload?.error || 'Unable to delete account.');
      return null;
    }
    try {
      localStorage.removeItem('sadhana.session-established');
      await client.auth.signOut({ scope: 'local' });
    } catch {
      // Account is already deleted on server; ignore local cleanup errors.
    }
    setState('saved');
    return { deleted: true };
  }, [client]);
  return { run, state, error };
}
