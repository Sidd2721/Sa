import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addDays,
  CARD_SCHEMA_VERSION,
  computedAge,
  computeWeeklySummary,
  formatSupportCode,
  getOfficialBatchSpec,
  indiaDate,
  isDateEditable,
  isVersionUpdateRequired,
  pendingQuota,
  streakEndingTodayOrYesterday,
  weeklyTotals,
  type AccountStatus,
  type CachedPost,
  type ChantingBand,
  type DateString,
  type OfficialBatchSpec,
  type OfficialRulesOverride,
  type SessionSnapshot,
  type TargetKey,
  type WakeBand,
  type WeeklySummaryResult,
} from '@sadhana/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { authConfigurationError, ensureSessionStorageMigrated, getSupabaseClient, mapAuthError } from '../auth/client';
import { APP_ANDROID_CODE, APP_VERSION } from '../config';
import { refreshLocalReminders } from '../notifications/localReminders';
import { registerStartupPushListeners } from '../notifications/pushRegistration';
import type { ReadHook, WriteHook, WriteState } from './contract';
import {
  drainOfflineQueue,
  isNetworkSaveError,
  normalizeTodayCardRow,
  PersistentOfflineQueue,
  type DrainSaveResult,
  type DrainSummary,
  type HydratedTodayCard,
  type QueueItem,
  type QueueStorage,
} from './offlineQueue';
import {
  browserUpdatesStorage,
  readUserCachedPosts,
  readUserUpdatesCache,
  syncUserCachedPosts,
  upsertUserCachedPost,
} from './updatesCache';

export { drainOfflineQueue, formatSupportCode, normalizeTodayCardRow };

export const QUEUE_UPDATED_EVENT = 'sadhana:queue-updated';

const initialSession: SessionSnapshot = {
  userId: null,
  status: null,
  isOffline: false,
  sessionWasPreviouslyEstablished: false,
  mustChangePassword: false,
  legalConsentVersion: null,
  requiredLegalConsentVersion: 'v1',
  hasProfile: false,
  age: null,
  guardianConfirmed: false,
  remindersExplained: false,
  remindersEnabled: false,
  announcementsEnabled: false,
  announcementsExplained: false,
  centerId: null,
  batchId: null,
  supportCode: null,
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

export type QueuedCardPayload = {
  cardDate: DateString;
  entry: Record<string, unknown>;
  markComplete: boolean;
  clientVersion: number;
  savedAtIso: string;
};

const browserQueueStorage: QueueStorage = {
  read: async (key) => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  write: async (key, value) => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota errors cleanly.
    }
  },
};

function createCardQueue(): PersistentOfflineQueue<QueuedCardPayload> {
  return new PersistentOfflineQueue<QueuedCardPayload>(browserQueueStorage);
}

const CARD_LOCK_MESSAGES: Record<string, string> = {
  profile_missing: 'Complete your profile before filling today’s card.',
  account_pending: 'Your account is pending approval by your center.',
  account_suspended: 'Your account is suspended. Please contact your center in-charge.',
  account_blocked: 'Your account is blocked. Please contact your center in-charge.',
  account_expired: 'Your center access window has expired. Ask your center in-charge to extend your access date.',
  no_assignment: 'Your account is not assigned to a center and batch yet.',
  future_date: 'Future dates cannot be filled ahead of time.',
  historical_date_read_only: 'Cards before 28 December 2026 are archived and read-only.',
  date_locked: 'Only today and the previous 2 days are open for editing. Ask your center in-charge to unlock an older date.',
};

async function invokeSaveEntry(
  client: SupabaseClient,
  input: DailyCardWriteInput,
): Promise<{
  ok: boolean;
  result: DailyCardWriteResult | null;
  error: string | null;
  isConflict: boolean;
  lockedReason: string | null;
  nonRetryable: boolean;
  updateRequired: boolean;
  field?: string | undefined;
}> {
  const payloadWithSchema = {
    schema_version: CARD_SCHEMA_VERSION,
    ...input.entry,
  };
  const result = await client.functions.invoke('save-entry', {
    body: {
      cardDate: input.cardDate,
      payload: payloadWithSchema,
      markComplete: input.markComplete,
      clientVersion: input.clientVersion,
    },
  });

  if (!result.error) {
    const raw = ((result.data as { data?: Record<string, unknown> } | null)?.data ??
      (result.data as Record<string, unknown> | null) ??
      {}) as Record<string, unknown>;
    return {
      ok: true,
      result: {
        ...(typeof raw.id === 'string' ? { id: raw.id } : {}),
        ...(typeof raw.version === 'number' ? { version: raw.version } : {}),
        ...(typeof raw.is_complete === 'boolean' ? { isComplete: raw.is_complete } : {}),
        ...(raw.score && typeof raw.score === 'object' ? { score: raw.score as Record<string, unknown> } : {}),
        ...(typeof raw.rule_version === 'string' ? { ruleVersion: raw.rule_version } : {}),
      },
      error: null,
      isConflict: false,
      lockedReason: null,
      nonRetryable: false,
      updateRequired: false,
    };
  }

  let message: string = typeof result.error.message === 'string' && result.error.message ? result.error.message : 'Unable to save card.';
  let serverEntry: Record<string, unknown> | undefined;
  let serverVersion: number | undefined;
  let lockedReason: string | null = null;
  let field: string | undefined;
  let updateRequired = false;
  let validationError = false;
  let statusCode = 0;
  let isConflict = message.toLowerCase().includes('409') || message.toLowerCase().includes('stale');

  const context = (result.error as { context?: Response }).context;
  if (context && typeof context.json === 'function') {
    statusCode = context.status ?? 0;
    if (statusCode === 409) isConflict = true;
    if (statusCode === 426) updateRequired = true;
    if (statusCode === 422 || statusCode === 400) validationError = true;
    try {
      const body = await context.json() as {
        error?: string;
        code?: string;
        updateRequired?: boolean;
        field?: string;
        validationError?: boolean;
        lockedReason?: string;
        conflict?: { server_version?: number; current_version?: number; server_entry?: Record<string, unknown> };
      };
      if (body.updateRequired || body.code === 'app_update_required') updateRequired = true;
      if (body.validationError) validationError = true;
      if (typeof body.field === 'string' && body.field) field = body.field;
      if (typeof body.lockedReason === 'string' && body.lockedReason) {
        lockedReason = body.lockedReason;
        message = body.lockedReason;
      } else if (typeof body.error === 'string' && body.error && body.error !== 'conflict') {
        message = body.error;
      }
      if (body.conflict?.server_entry) serverEntry = body.conflict.server_entry;
      const resolvedVersion = body.conflict?.server_version ?? body.conflict?.current_version;
      if (typeof resolvedVersion === 'number') serverVersion = resolvedVersion;
    } catch {
      // Ignore non-JSON error responses.
    }
  }

  const lower = message.toLowerCase();
  if (lower.includes('app_update_required') || lower.includes('please update the app')) {
    updateRequired = true;
    message = 'Please update the app to save your card.';
  }

  if (!lockedReason) {
    if (lower.includes('historical_date_read_only') || lower.includes('28 december 2026')) {
      lockedReason = CARD_LOCK_MESSAGES.historical_date_read_only!;
      message = lockedReason;
    } else if (lower.includes('date_locked') || lower.includes('outside') || lower.includes('edit window')) {
      lockedReason = CARD_LOCK_MESSAGES.date_locked!;
      message = lockedReason;
    } else if (lower.includes('account_suspended')) {
      lockedReason = CARD_LOCK_MESSAGES.account_suspended!;
    } else if (lower.includes('account_blocked')) {
      lockedReason = CARD_LOCK_MESSAGES.account_blocked!;
    } else if (lower.includes('account_expired')) {
      lockedReason = CARD_LOCK_MESSAGES.account_expired!;
    }
  }

  const nonRetryable =
    updateRequired ||
    validationError ||
    statusCode === 401 ||
    statusCode === 403 ||
    statusCode === 400 ||
    statusCode === 422 ||
    statusCode === 426 ||
    !isNetworkSaveError(message);

  return {
    ok: false,
    result: isConflict
      ? {
          conflict: true,
          error: message,
          ...(serverEntry ? { serverEntry } : {}),
          ...(serverVersion !== undefined ? { serverVersion } : {}),
        }
      : {
          error: message,
          ...(lockedReason ? { lockedReason } : {}),
          ...(field ? { field } : {}),
          nonRetryable,
          updateRequired,
        },
    error: message,
    isConflict,
    lockedReason,
    nonRetryable,
    updateRequired,
    field,
  };
}

export const CARD_SAVED_EVENT = 'sadhana:card-saved';

let activeDrainPromise: Promise<DrainSummary> | null = null;

export async function drainUserCardQueue(
  userId: string,
  client: SupabaseClient | null = getSupabaseClient(),
  respectBackoff = true,
): Promise<DrainSummary> {
  if (!userId || !client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { attempted: 0, synced: 0, conflicted: 0, locked: 0, failed: 0, remaining: 0 };
  }
  if (activeDrainPromise) return activeDrainPromise;

  const queue = createCardQueue();
  activeDrainPromise = drainOfflineQueue<QueuedCardPayload>({
    userId,
    queue,
    respectBackoff,
    saveCard: async (payload): Promise<DrainSaveResult> => {
      const outcome = await invokeSaveEntry(client, {
        cardDate: payload.cardDate,
        entry: payload.entry,
        markComplete: payload.markComplete,
        clientVersion: payload.clientVersion,
      });
      if (outcome.ok) {
        return { ok: true, version: outcome.result?.version };
      }
      if (outcome.isConflict) {
        return {
          ok: false,
          conflict: true,
          serverVersion: outcome.result?.serverVersion,
          serverEntry: outcome.result?.serverEntry,
          error: outcome.error ?? 'A newer version of this card was saved elsewhere.',
        };
      }
      if (outcome.lockedReason) {
        return {
          ok: false,
          lockedReason: outcome.lockedReason,
          nonRetryable: outcome.nonRetryable,
          updateRequired: outcome.updateRequired,
          error: outcome.error ?? outcome.lockedReason,
        };
      }
      return {
        ok: false,
        nonRetryable: outcome.nonRetryable,
        updateRequired: outcome.updateRequired,
        error: outcome.error ?? 'Unable to sync card.',
      };
    },
  })
    .then((summary) => {
      if (typeof window !== 'undefined' && summary.attempted > 0) {
        window.dispatchEvent(new CustomEvent(QUEUE_UPDATED_EVENT, { detail: summary }));
        if (summary.synced > 0) {
          window.dispatchEvent(new CustomEvent(CARD_SAVED_EVENT));
        }
      }
      return summary;
    })
    .finally(() => {
      activeDrainPromise = null;
    });

  return activeDrainPromise;
}

export function useQueuedCards(): ReadHook<readonly QueueItem<QueuedCardPayload>[]> & {
  drainNow: () => Promise<DrainSummary>;
} {
  const session = useSession();
  const userId = session.data?.userId ?? null;
  const [data, setData] = useState<readonly QueueItem<QueuedCardPayload>[]>([]);
  const [status, setStatus] = useState<ReadHook<readonly QueueItem<QueuedCardPayload>[]>['status']>('loading');

  const refresh = useCallback(async () => {
    if (!userId) {
      setData([]);
      setStatus('empty');
      return;
    }
    const items = await createCardQueue().forUser(userId);
    setData(items);
    setStatus(items.length ? 'ready' : 'empty');
  }, [userId]);

  useEffect(() => {
    void refresh();
    if (typeof window === 'undefined') return undefined;
    const onUpdate = () => { void refresh(); };
    window.addEventListener(QUEUE_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(QUEUE_UPDATED_EVENT, onUpdate);
  }, [refresh]);

  const drainNow = useCallback(async () => {
    if (!userId) return { attempted: 0, synced: 0, conflicted: 0, locked: 0, failed: 0, remaining: 0 };
    const summary = await drainUserCardQueue(userId, getSupabaseClient(), false);
    await refresh();
    return summary;
  }, [refresh, userId]);

  return { data, status, error: null, retry: () => { void refresh(); }, drainNow };
}

export type SessionAuthEventDeps = Readonly<{
  refresh: () => void;
  resetSignedOut: () => void;
  updateOfflineUser: (userId: string | null) => void;
  drainQueue: (userId: string) => void;
  isOnline: () => boolean;
}>;

const sessionRefreshListeners = new Set<() => void>();

export function subscribeSessionRefresh(listener: () => void): () => void {
  sessionRefreshListeners.add(listener);
  return () => {
    sessionRefreshListeners.delete(listener);
  };
}

export function broadcastSessionRefresh(): void {
  for (const listener of [...sessionRefreshListeners]) {
    listener();
  }
}

export function handleSessionAuthEvent(
  event: string,
  userId: string | null,
  deps: SessionAuthEventDeps,
): void {
  if (!deps.isOnline()) {
    deps.updateOfflineUser(userId);
    return;
  }
  if (event === 'SIGNED_OUT') {
    deps.resetSignedOut();
    return;
  }
  if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
    if (userId) deps.refresh();
    else deps.resetSignedOut();
    return;
  }
  if (event === 'TOKEN_REFRESHED' && userId) {
    deps.drainQueue(userId);
  }
}

export function useSession(): ReadHook<SessionSnapshot> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const [data, setData] = useState(initialSession);
  const [status, setStatus] = useState<ReadHook<SessionSnapshot>['status']>(configurationError ? 'error' : 'loading');
  const [error, setError] = useState<string | null>(configurationError);
  const [lockedReason, setLockedReason] = useState<string | null>(null);
  const refreshGenRef = useRef(0);
  const accountStatusRef = useRef<AccountStatus | null>(null);
  accountStatusRef.current = data.status;

  const refresh = useCallback(async () => {
    const gen = ++refreshGenRef.current;
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      setLockedReason(null);
      return;
    }
    setStatus('loading');
    await ensureSessionStorageMigrated();
    void registerStartupPushListeners(client);

    const result = await client.auth.getSession();
    if (gen !== refreshGenRef.current) return;
    if (result.error) {
      setStatus(navigator.onLine ? 'error' : 'offline');
      setError(result.error.message);
      return;
    }
    const session = result.data.session;
    const userId = session?.user.id ?? null;
    if (!session?.user) {
      const marker = typeof localStorage !== 'undefined' && localStorage.getItem('sadhana.session-established') === '1';
      setData((current) => ({
        ...current,
        userId: null,
        supportCode: null,
        sessionWasPreviouslyEstablished: marker,
        isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
      }));
      setStatus(typeof navigator !== 'undefined' && !navigator.onLine && marker ? 'offline' : 'ready');
      setError(null);
      setLockedReason(null);
      return;
    }
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem('sadhana.session-established', '1');
    } catch {
      // Ignore storage errors cleanly.
    }
    // Linking is idempotent and server-controlled. In TEST it auto-assigns an
    // uninvited user to the seeded devotee center; in normal environments it
    // only applies a real invitation. Run it before loading the profile so a
    // newly authenticated tester does not get stranded on the pending screen.
    await client.rpc('link_verified_account', { p_user_id: userId });
    void client.rpc('record_app_open');
    try {
      const loginKey = `sadhana.login-recorded.${userId}`;
      if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(loginKey)) {
        sessionStorage.setItem(loginKey, '1');
        const provider = typeof session.user.app_metadata?.provider === 'string'
          ? session.user.app_metadata.provider
          : 'email';
        void client.rpc('record_login_event', { p_provider: provider });
      }
    } catch {
      // Ignore storage errors cleanly.
    }

    const profileResult = await client
      .from('profiles')
      .select('status,birth_date,access_until,center_id,batch_id,reminders_enabled,announcements_enabled,must_change_password')
      .eq('user_id', userId)
      .maybeSingle();
    if (gen !== refreshGenRef.current) return;
    if (profileResult.error) {
      setStatus(navigator.onLine ? 'error' : 'offline');
      setError(profileResult.error.message);
      return;
    }
    const profile = profileResult.data;
    const age = profile?.birth_date ? Math.max(0, computedAge(profile.birth_date)) : null;
    const [privacy, guardian, reminders, announcements, todayCard] = await Promise.all([
      client.from('consents').select('version').eq('user_id', userId).eq('kind', 'privacy').order('created_at', { ascending: false }).limit(1).maybeSingle(),
      client.from('consents').select('confirmed_at').eq('user_id', userId).eq('kind', 'guardian').not('confirmed_at', 'is', null).limit(1).maybeSingle(),
      client.from('consents').select('granted').eq('user_id', userId).eq('kind', 'reminders').limit(1).maybeSingle(),
      client.from('consents').select('granted').eq('user_id', userId).eq('kind', 'announcements').limit(1).maybeSingle(),
      client.from('cards').select('is_complete').eq('user_id', userId).eq('card_date', indiaDate(new Date())).maybeSingle(),
    ]);
    if (gen !== refreshGenRef.current) return;
    const accountStatus = (profile?.status as AccountStatus | undefined) ?? 'pending';
    const todayIst = indiaDate(new Date());
    setLockedReason(deriveAccountLockedReason(accountStatus, profile?.access_until as string | null | undefined, todayIst));
    const remindersEnabled = Boolean(profile?.reminders_enabled ?? reminders.data?.granted);
    const announcementsEnabled = Boolean(profile?.announcements_enabled ?? announcements.data?.granted);

    setData((current) => ({
      ...current,
      userId,
      status: accountStatus,
      isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false,
      sessionWasPreviouslyEstablished: true,
      mustChangePassword: Boolean(profile?.must_change_password),
      legalConsentVersion: privacy.data?.version ?? null,
      hasProfile: Boolean(profile?.birth_date),
      age,
      guardianConfirmed: Boolean(guardian.data?.confirmed_at),
      remindersExplained: Boolean(reminders.data),
      remindersEnabled,
      announcementsEnabled,
      announcementsExplained: Boolean(announcements.data),
      centerId: (profile?.center_id as string | null | undefined) ?? null,
      batchId: (profile?.batch_id as string | null | undefined) ?? null,
      supportCode: formatSupportCode(userId),
    }));
    setStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'ready');
    setError(null);

    if (accountStatus === 'active') {
      void refreshLocalReminders(remindersEnabled, Boolean(todayCard.data?.is_complete)).catch(() => undefined);
    } else {
      void refreshLocalReminders(false, false).catch(() => undefined);
    }

    if (accountStatus === 'active' && typeof navigator !== 'undefined' && navigator.onLine) {
      void drainUserCardQueue(userId!, client, true);
    }
  }, [client, configurationError]);

  useEffect(() => {
    void refresh();
    if (!client) return undefined;
    const { data: authListener } = client.auth.onAuthStateChange((event, session) => {
      const userId = session?.user.id ?? null;
      handleSessionAuthEvent(event, userId, {
        refresh: () => {
          void refresh();
        },
        resetSignedOut: () => {
          refreshGenRef.current += 1;
          try {
            if (typeof localStorage !== 'undefined') localStorage.removeItem('sadhana.session-established');
          } catch {
            // Ignore storage errors cleanly.
          }
          void refreshLocalReminders(false, false).catch(() => undefined);
          setData(initialSession);
          setLockedReason(null);
          setStatus('ready');
          setError(null);
        },
        updateOfflineUser: (offlineUserId) => {
          setData((current) => ({
            ...current,
            userId: offlineUserId ?? current.userId,
            supportCode: formatSupportCode(offlineUserId ?? current.userId),
            isOffline: true,
            sessionWasPreviouslyEstablished: current.sessionWasPreviouslyEstablished || Boolean(offlineUserId),
          }));
          setStatus('offline');
          setError(null);
        },
        drainQueue: (activeUserId) => {
          if (accountStatusRef.current === 'active') {
            void drainUserCardQueue(activeUserId, client, true);
          }
        },
        isOnline: () => (typeof navigator === 'undefined' ? true : navigator.onLine),
      });
    });
    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [client, refresh]);

  const triggerRefresh = useCallback(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => subscribeSessionRefresh(triggerRefresh), [triggerRefresh]);

  useEffect(() => {
    if (!client || !data.userId || data.status !== 'active') return undefined;
    const triggerDrain = () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      void drainUserCardQueue(data.userId!, client, true);
    };
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') triggerDrain();
    };
    if (typeof window !== 'undefined') window.addEventListener('online', triggerDrain);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
    let appListenerRemove: (() => Promise<void>) | undefined;
    if (Capacitor.isNativePlatform()) {
      void App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) triggerDrain();
      }).then((handle) => { appListenerRemove = () => handle.remove(); });
    }
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('online', triggerDrain);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
      if (appListenerRemove) void appListenerRemove();
    };
  }, [client, data.userId, data.status]);

  return { data, status, error, lockedReason, retry: () => { broadcastSessionRefresh(); } };
}

export type AppRuntimeConfig = Readonly<{
  minAndroidVersion: string;
  minAndroidCode: number;
  apkDownloadUrl: string;
  maintenanceMessage: string;
  pauseReminders: boolean;
  pauseAnnouncements: boolean;
  pauseSignup: boolean;
  updateRequired: boolean;
}>;

export function useAppRuntimeConfig(): ReadHook<AppRuntimeConfig> {
  const client = getSupabaseClient();
  const [data, setData] = useState<AppRuntimeConfig | null>(null);
  const [status, setStatus] = useState<ReadHook<AppRuntimeConfig>['status']>('loading');
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!client) {
      setStatus('empty');
      setError(null);
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline');
      setError(null);
      return;
    }
    setStatus('loading');
    const res = await client.rpc('get_app_runtime_config');
    if (res.error || !res.data || typeof res.data !== 'object') {
      setStatus('error');
      setError(res.error?.message ?? 'Unable to load app runtime configuration.');
      return;
    }
    const raw = res.data as {
      min_android_version?: string;
      min_android_code?: number;
      apk_download_url?: string;
      maintenance_message?: string;
      pause_reminders?: boolean;
      pause_announcements?: boolean;
      pause_signup?: boolean;
    };
    let currentCode = APP_ANDROID_CODE;
    let currentVersion = APP_VERSION;
    if (Capacitor.isNativePlatform()) {
      try {
        const info = await App.getInfo();
        const parsedBuild = Number.parseInt(info.build, 10);
        if (Number.isFinite(parsedBuild) && parsedBuild > 0) currentCode = parsedBuild;
        if (info.version) currentVersion = info.version;
      } catch {
        // Fallback to compiled constants.
      }
    }
    const minAndroidCode = Number(raw.min_android_code ?? 1);
    const minAndroidVersion = typeof raw.min_android_version === 'string' && raw.min_android_version ? raw.min_android_version : '1.0.0';
    const updateRequired = Capacitor.getPlatform() === 'android' && isVersionUpdateRequired({
      currentCode,
      currentVersion,
      minCode: minAndroidCode,
      minVersion: minAndroidVersion,
    });

    setData({
      minAndroidVersion,
      minAndroidCode,
      apkDownloadUrl: typeof raw.apk_download_url === 'string' ? raw.apk_download_url : '',
      maintenanceMessage: typeof raw.maintenance_message === 'string' ? raw.maintenance_message : '',
      pauseReminders: Boolean(raw.pause_reminders),
      pauseAnnouncements: Boolean(raw.pause_announcements),
      pauseSignup: Boolean(raw.pause_signup),
      updateRequired,
    });
    setError(null);
    setStatus('ready');
  }, [client]);

  useEffect(() => { void refresh(); }, [refresh]);

  return { data, status, error, retry: () => { void refresh(); } };
}

export type TodayData = Readonly<{
  date: DateString;
  saved: boolean;
  unlocked: boolean;
  editable: boolean;
  entry: Record<string, unknown> | null;
  score: Record<string, unknown> | null;
  isComplete: boolean;
  clientVersion: number;
}>;

const emptyHydratedCard: HydratedTodayCard = {
  saved: false,
  entry: null,
  isComplete: false,
  clientVersion: 0,
};

export type HomeTargetProgress = Readonly<{
  key: TargetKey;
  done: number;
  target: number | null;
  percentage: number | null;
  remaining: number | null;
  dailyPaceNeeded: number | null;
}>;

export type HomeWeekDay = Readonly<{
  cardDate: DateString;
  filled: boolean;
  isComplete: boolean;
  scorePercentage: number | null;
}>;

export type HomeWeekSummary = Readonly<{
  weekStart: DateString;
  weekEnd: DateString;
  asOfDate: DateString;
  pastDays: number;
  remainingDays: number;
  batchId: string | null;
  batchName: string | null;
  excludeFromAverages: boolean;
  rulesMissing: boolean;
  targets: Readonly<Record<TargetKey, HomeTargetProgress>>;
  body: Readonly<{
    rawEarned: number;
    flooredEarned: number;
    maximum: number;
    percentage: number | null;
  }>;
  morning: Readonly<{
    enabled: boolean;
    earned: number;
    maximum: number;
    percentage: number | null;
  }>;
  dimensions: ScoreDimensions;
  overallPercentage: number | null;
  filledDays: number;
  days: readonly HomeWeekDay[];
}>;

export type HomeSnapshotData = Readonly<{
  today: DateString;
  cardDate: DateString;
  weekStart: DateString;
  schemaVersion: number;
  editable: boolean;
  historicalReadOnly: boolean;
  lockCode: string | null;
  lockMessage: string | null;
  rulesMissing: boolean;
  profile: Readonly<{
    userId: string;
    fullName: string | null;
    status: AccountStatus | null;
    centerId: string | null;
    centerName: string | null;
    batchId: string | null;
    batchName: string | null;
    excludeFromAverages: boolean;
    joinedOn: DateString | null;
    accessUntil: DateString | null;
    mustChangePassword: boolean;
    remindersEnabled: boolean;
    announcementsEnabled: boolean;
    supportCode: string | null;
  }>;
  batchSpec: OfficialBatchSpec | null;
  batchRules: Record<string, unknown> | null;
  card: Readonly<{
    saved: boolean;
    id: string | null;
    cardDate: DateString;
    entry: Record<string, unknown> | null;
    score: Record<string, unknown> | null;
    ruleVersion: string | null;
    isComplete: boolean;
    clientVersion: number;
    lastSavedAt: string | null;
  }>;
  yesterdayRest: Readonly<{
    cardDate: DateString;
    sleep: string | null;
    wake: string | null;
    dayRest: number | null;
  }> | null;
  weekSummary: HomeWeekSummary | null;
  centerAverage: Readonly<{
    centerId: string | null;
    weekStart: DateString;
    eligibleCount: number;
    averagePercentage: number | null;
    minMembersRequired: number;
    computedAt: string | null;
  }> | null;
  unreadUpdatesCount: number;
}>;

const TARGET_KEYS: readonly TargetKey[] = [
  'reading',
  'sp_lecture',
  'sm_lecture',
  'gs_ns_class',
  'brahmachari_class',
  'seva',
  'preaching',
  'sloka',
];

function asNumOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function asStrOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

export function extractRulesOverride(rawRules: unknown): OfficialRulesOverride | undefined {
  if (!rawRules || typeof rawRules !== 'object' || Array.isArray(rawRules)) return undefined;
  const r = rawRules as Record<string, unknown>;
  const wakeBands = Array.isArray(r.wake_bands) ? (r.wake_bands as WakeBand[]) : null;
  const chantingBands = Array.isArray(r.chanting_bands) ? (r.chanting_bands as ChantingBand[]) : null;
  const chantingTarget = asNumOrNull(r.chanting_target) ?? 16;
  return {
    wakeBands,
    chantingBands,
    chantingTarget,
  };
}

export function normalizeHomeSnapshot(raw: unknown, fallbackDate: DateString = indiaDate(new Date())): HomeSnapshotData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const today = (asStrOrNull(r.today) as DateString | null) ?? fallbackDate;
  const cardDate = (asStrOrNull(r.card_date) as DateString | null) ?? today;
  const weekStartStr = (asStrOrNull(r.week_start) as DateString | null) ?? addDays(cardDate, 0);
  const lockCode = asStrOrNull(r.lock_reason);
  const lockMessage = lockCode ? (CARD_LOCK_MESSAGES[lockCode] ?? null) : null;

  const pRaw = (r.profile && typeof r.profile === 'object' ? r.profile : {}) as Record<string, unknown>;
  const batchName = asStrOrNull(pRaw.batch_name);
  const batchSpec = getOfficialBatchSpec(batchName);

  const cRaw = r.card && typeof r.card === 'object' ? (r.card as Record<string, unknown>) : null;
  const card = {
    saved: Boolean(cRaw),
    id: cRaw ? asStrOrNull(cRaw.id) : null,
    cardDate: (cRaw ? (asStrOrNull(cRaw.card_date) as DateString | null) : null) ?? cardDate,
    entry: cRaw?.entry && typeof cRaw.entry === 'object' && !Array.isArray(cRaw.entry)
      ? (cRaw.entry as Record<string, unknown>)
      : null,
    score: cRaw?.score && typeof cRaw.score === 'object' && !Array.isArray(cRaw.score)
      ? (cRaw.score as Record<string, unknown>)
      : null,
    ruleVersion: cRaw ? asStrOrNull(cRaw.rule_version) : null,
    isComplete: cRaw?.is_complete === true,
    clientVersion: asNumOrNull(cRaw?.client_version) ?? 0,
    lastSavedAt: cRaw ? asStrOrNull(cRaw.last_saved_at) : null,
  };

  const yRaw = r.yesterday_rest && typeof r.yesterday_rest === 'object'
    ? (r.yesterday_rest as Record<string, unknown>)
    : null;
  const yesterdayRest = yRaw && asStrOrNull(yRaw.card_date)
    ? {
        cardDate: asStrOrNull(yRaw.card_date) as DateString,
        sleep: asStrOrNull(yRaw.sleep),
        wake: asStrOrNull(yRaw.wake),
        dayRest: asNumOrNull(yRaw.day_rest),
      }
    : null;

  let weekSummary: HomeWeekSummary | null = null;
  if (r.week_summary && typeof r.week_summary === 'object') {
    const w = r.week_summary as Record<string, unknown>;
    const remainingDays = asNumOrNull(w.remaining_days) ?? 0;
    const pastDays = asNumOrNull(w.past_days) ?? 0;
    const rawTargets = (w.targets && typeof w.targets === 'object' ? w.targets : {}) as Record<string, unknown>;
    const targets = {} as Record<TargetKey, HomeTargetProgress>;
    const bodyRaw = (w.body && typeof w.body === 'object' ? w.body : {}) as Record<string, unknown>;
    const morningRaw = (w.morning && typeof w.morning === 'object' ? w.morning : {}) as Record<string, unknown>;
    const dimsRaw = (w.dimensions && typeof w.dimensions === 'object' ? w.dimensions : {}) as Record<string, unknown>;
    const daysRaw = Array.isArray(w.days) ? w.days : [];
    const days: HomeWeekDay[] = daysRaw.flatMap((d) => {
      if (!d || typeof d !== 'object') return [];
      const dr = d as Record<string, unknown>;
      const dt = asStrOrNull(dr.card_date);
      if (!dt || !/^\d{4}-\d{2}-\d{2}$/.test(dt)) return [];
      return [{
        cardDate: dt as DateString,
        filled: dr.filled === true,
        isComplete: dr.is_complete === true,
        scorePercentage: asNumOrNull(dr.score_percentage),
      }];
    });

    const hasTodayCard = days.some((d) => d.cardDate === today && d.filled);
    const denomDays = Math.max(1, remainingDays + (hasTodayCard ? 0 : 1));
    for (const key of TARGET_KEYS) {
      const tRaw = (rawTargets[key] && typeof rawTargets[key] === 'object' ? rawTargets[key] : {}) as Record<string, unknown>;
      const done = asNumOrNull(tRaw.done) ?? 0;
      const target = asNumOrNull(tRaw.target);
      const percentage = asNumOrNull(tRaw.percentage);
      const remaining = target !== null && target > 0 ? Math.max(0, target - done) : null;
      const dailyPaceNeeded = remaining !== null ? (remaining > 0 ? Math.ceil(remaining / denomDays) : 0) : null;
      targets[key] = { key, done, target, percentage, remaining, dailyPaceNeeded };
    }

    weekSummary = {
      weekStart: (asStrOrNull(w.week_start) as DateString | null) ?? weekStartStr,
      weekEnd: (asStrOrNull(w.week_end) as DateString | null) ?? addDays(weekStartStr, 6),
      asOfDate: (asStrOrNull(w.as_of_date) as DateString | null) ?? today,
      pastDays,
      remainingDays,
      batchId: asStrOrNull(w.batch_id),
      batchName: asStrOrNull(w.batch_name) ?? batchName,
      excludeFromAverages: w.exclude_from_averages === true,
      rulesMissing: w.rules_missing === true,
      targets,
      body: {
        rawEarned: asNumOrNull(bodyRaw.raw_earned) ?? 0,
        flooredEarned: asNumOrNull(bodyRaw.floored_earned) ?? 0,
        maximum: asNumOrNull(bodyRaw.maximum) ?? 0,
        percentage: asNumOrNull(bodyRaw.percentage),
      },
      morning: {
        enabled: morningRaw.enabled === true,
        earned: asNumOrNull(morningRaw.earned) ?? 0,
        maximum: asNumOrNull(morningRaw.maximum) ?? 0,
        percentage: asNumOrNull(morningRaw.percentage),
      },
      dimensions: {
        soul: asNumOrNull(dimsRaw.soul),
        body: asNumOrNull(dimsRaw.body),
        seva: asNumOrNull(dimsRaw.seva),
        reading: asNumOrNull(dimsRaw.reading),
        hearing: asNumOrNull(dimsRaw.hearing),
      },
      overallPercentage: asNumOrNull(w.overall_percentage),
      filledDays: asNumOrNull(w.filled_days) ?? 0,
      days,
    };
  }

  const caRaw = r.center_average && typeof r.center_average === 'object'
    ? (r.center_average as Record<string, unknown>)
    : null;
  const centerAverage = caRaw
    ? {
        centerId: asStrOrNull(caRaw.center_id),
        weekStart: (asStrOrNull(caRaw.week_start) as DateString | null) ?? weekStartStr,
        eligibleCount: asNumOrNull(caRaw.eligible_count) ?? 0,
        averagePercentage: asNumOrNull(caRaw.average_percentage),
        minMembersRequired: asNumOrNull(caRaw.min_members_required) ?? 5,
        computedAt: asStrOrNull(caRaw.computed_at),
      }
    : null;

  return {
    today,
    cardDate,
    weekStart: weekStartStr,
    schemaVersion: asNumOrNull(r.schema_version) ?? CARD_SCHEMA_VERSION,
    editable: r.editable === true,
    historicalReadOnly: r.historical_read_only === true,
    lockCode,
    lockMessage,
    rulesMissing: r.rules_missing === true,
    profile: {
      userId: asStrOrNull(pRaw.user_id) ?? '',
      fullName: asStrOrNull(pRaw.full_name),
      status: (asStrOrNull(pRaw.status) as AccountStatus | null) ?? null,
      centerId: asStrOrNull(pRaw.center_id),
      centerName: asStrOrNull(pRaw.center_name),
      batchId: asStrOrNull(pRaw.batch_id),
      batchName,
      excludeFromAverages: pRaw.exclude_from_averages === true,
      joinedOn: asStrOrNull(pRaw.joined_on) as DateString | null,
      accessUntil: asStrOrNull(pRaw.access_until) as DateString | null,
      mustChangePassword: pRaw.must_change_password === true,
      remindersEnabled: pRaw.reminders_enabled === true,
      announcementsEnabled: pRaw.announcements_enabled === true,
      supportCode: asStrOrNull(pRaw.support_code),
    },
    batchSpec,
    batchRules: r.batch_rules && typeof r.batch_rules === 'object' && !Array.isArray(r.batch_rules)
      ? (r.batch_rules as Record<string, unknown>)
      : null,
    card,
    yesterdayRest,
    weekSummary,
    centerAverage,
    unreadUpdatesCount: asNumOrNull(r.unread_updates_count) ?? 0,
  };
}

function readCachedHomeSnapshot(userId: string, cardDate?: DateString): HomeSnapshotData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const key = cardDate
      ? `sadhana.home-snapshot.v1.${userId}.${cardDate}`
      : `sadhana.home-snapshot.v1.${userId}`;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as HomeSnapshotData;
  } catch {
    return null;
  }
}

function writeCachedHomeSnapshot(userId: string, snapshot: HomeSnapshotData, cardDate?: DateString): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const key = cardDate
      ? `sadhana.home-snapshot.v1.${userId}.${cardDate}`
      : `sadhana.home-snapshot.v1.${userId}`;
    localStorage.setItem(key, JSON.stringify(snapshot));
    if (!cardDate || cardDate === snapshot.today) {
      localStorage.setItem(`sadhana.home-snapshot.v1.${userId}`, JSON.stringify(snapshot));
    }
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function useHomeSnapshot(cardDate?: DateString): ReadHook<HomeSnapshotData> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const [data, setData] = useState<HomeSnapshotData | null>(null);
  const [status, setStatus] = useState<ReadHook<HomeSnapshotData>['status']>(
    configurationError ? 'error' : 'loading',
  );
  const [error, setError] = useState<string | null>(configurationError);
  const [lockedReason, setLockedReason] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      return;
    }

    const sessionRes = await client.auth.getSession();
    const userId = sessionRes.data.session?.user.id ?? null;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const cached = userId ? readCachedHomeSnapshot(userId, cardDate) : null;
      setData(cached);
      setStatus('offline');
      setError(null);
      setLockedReason(cached?.lockMessage ?? null);
      return;
    }

    if (sessionRes.error) {
      setStatus('error');
      setError(sessionRes.error.message);
      return;
    }

    if (!userId) {
      setData(null);
      setStatus('empty');
      setError(null);
      return;
    }

    setStatus((prev) => (prev === 'ready' && data ? 'ready' : 'loading'));
    setError(null);

    const rpcRes = await client.rpc('get_my_home_snapshot', {
      p_card_date: cardDate ?? null,
    });

    if (rpcRes.error || !rpcRes.data) {
      const msg = rpcRes.error?.message ?? 'Unable to load your sadhana card right now.';
      if (isNetworkSaveError(msg) && typeof navigator !== 'undefined' && !navigator.onLine) {
        const cached = readCachedHomeSnapshot(userId, cardDate);
        setData(cached);
        setStatus('offline');
        setError(null);
        return;
      }
      setStatus('error');
      setError(msg);
      return;
    }

    const normalized = normalizeHomeSnapshot(rpcRes.data, cardDate ?? indiaDate(new Date()));
    if (!normalized) {
      setStatus('error');
      setError('Unable to read your sadhana card right now.');
      return;
    }

    writeCachedHomeSnapshot(userId, normalized, cardDate);
    setData(normalized);
    setLockedReason(normalized.lockMessage);
    setError(null);
    setStatus('ready');
  }, [cardDate, client, configurationError]);

  useEffect(() => {
    void refresh();
    if (typeof window === 'undefined') return undefined;
    const onSaved = () => { void refresh(); };
    window.addEventListener(CARD_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(CARD_SAVED_EVENT, onSaved);
  }, [refresh]);

  return {
    data,
    status,
    error,
    lockedReason,
    retry: () => { void refresh(); },
  };
}

export function useToday(selectedDate?: DateString): ReadHook<TodayData> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const fallbackToday = indiaDate(new Date());
  const [serverToday, setServerToday] = useState<DateString>(fallbackToday);
  const targetDate = selectedDate ?? serverToday;
  const fallbackEditable = isDateEditable(targetDate, new Date());
  const [editable, setEditable] = useState<boolean>(fallbackEditable);
  const [unlocked, setUnlocked] = useState<boolean>(false);
  const [cardState, setCardState] = useState<HydratedTodayCard>(emptyHydratedCard);
  const [cardScore, setCardScore] = useState<Record<string, unknown> | null>(null);
  const [status, setStatus] = useState<ReadHook<TodayData>['status']>(
    configurationError ? 'error' : 'loading',
  );
  const [error, setError] = useState<string | null>(configurationError);
  const [lockedReason, setLockedReason] = useState<string | null>(
    fallbackEditable ? null : CARD_LOCK_MESSAGES.date_locked!,
  );

  const checkLockStatus = useCallback(async () => {
    const localEditable = isDateEditable(targetDate, new Date());
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setEditable(localEditable);
      setUnlocked(false);
      setCardState(emptyHydratedCard);
      setCardScore(null);
      setLockedReason(localEditable ? null : CARD_LOCK_MESSAGES.date_locked!);
      setError(null);
      setStatus('offline');
      return;
    }

    setStatus('loading');
    setError(null);

    const sessionRes = await client.auth.getSession();
    if (sessionRes.error) {
      setStatus('error');
      setError(sessionRes.error.message);
      return;
    }
    const userId = sessionRes.data.session?.user.id;
    if (!userId) {
      setEditable(localEditable);
      setUnlocked(false);
      setCardState(emptyHydratedCard);
      setCardScore(null);
      setLockedReason(localEditable ? null : CARD_LOCK_MESSAGES.date_locked!);
      setStatus('empty');
      return;
    }

    const [rpcRes, cardRes] = await Promise.all([
      client.rpc('get_card_lock_status', { p_card_date: targetDate }),
      client
        .from('cards')
        .select('entry,is_complete,client_version,score,last_saved_at')
        .eq('user_id', userId)
        .eq('card_date', targetDate)
        .maybeSingle(),
    ]);

    if (cardRes.error || rpcRes.error) {
      const msg = cardRes.error?.message ?? rpcRes.error?.message ?? 'Could not load today’s card.';
      setStatus('error');
      setError(msg);
      return;
    }

    setCardState(normalizeTodayCardRow(cardRes.data));
    const rawScore = (cardRes.data as { score?: unknown } | null)?.score;
    setCardScore(rawScore && typeof rawScore === 'object' ? (rawScore as Record<string, unknown>) : null);

    if (!rpcRes.data || typeof rpcRes.data !== 'object') {
      setEditable(localEditable);
      setUnlocked(false);
      setLockedReason(localEditable ? null : CARD_LOCK_MESSAGES.date_locked!);
      setStatus('ready');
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
    setStatus('ready');
  }, [client, configurationError, targetDate]);

  useEffect(() => {
    void checkLockStatus();
    if (typeof window === 'undefined') return undefined;
    const onSaved = () => { void checkLockStatus(); };
    window.addEventListener(CARD_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(CARD_SAVED_EVENT, onSaved);
  }, [checkLockStatus]);

  return {
    data: {
      date: serverToday,
      saved: cardState.saved,
      unlocked,
      editable,
      entry: cardState.entry,
      score: cardScore,
      isComplete: cardState.isComplete,
      clientVersion: cardState.clientVersion,
    },
    status,
    error,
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
        ? 'Center average needs at least 5 active members.'
        : averagePercentage === null
          ? 'Weekly center scores are updating.'
          : null,
    );
    setStatus('ready');
  }, [client, configurationError, weekStartDate]);

  useEffect(() => {
    void refresh();
    if (typeof window === 'undefined') return undefined;
    const onSaved = () => { void refresh(); };
    window.addEventListener(CARD_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(CARD_SAVED_EVENT, onSaved);
  }, [refresh]);

  return { data, status, error, lockedReason, retry: () => { void refresh(); } };
}

export type ScoreDimensions = Readonly<Record<'soul' | 'body' | 'seva' | 'reading' | 'hearing', number | null>>;

export type ScoreBreakdownItem = Readonly<{
  earned: number;
  max: number;
}>;

export type WeeklyTrendPoint = Readonly<{
  weekStart: DateString;
  percentage: number | null;
  completeDays: number;
  filled: number;
}>;

type CardRow = Readonly<{
  card_date?: string;
  is_complete?: boolean;
  score?: unknown;
  entry?: unknown;
  last_saved_at?: string | null;
}>;

export type MyProgressData = Readonly<{
  weekStart: DateString;
  weekEnd: DateString;
  cards: readonly CardHistoryRow[];
  completeDays: number;
  percentage: number | null;
  earned: number | null;
  maximum: number | null;
  dimensions: ScoreDimensions;
  weeklyTrend: readonly WeeklyTrendPoint[];
  filled: number;
  expected: number;
  streak: number;
  scoringBlocked: boolean;
  provisional: boolean;
  batchName: string | null;
  excludeFromAverages: boolean;
  summary: WeeklySummaryResult | null;
}>;

export type CardHistoryRow = Readonly<{
  date: DateString;
  complete: boolean;
  percentage: number | null;
  earned: number | null;
  maximum: number | null;
  dimensions: ScoreDimensions;
  breakdown: Readonly<Record<string, ScoreBreakdownItem>> | null;
  entry: Readonly<Record<string, unknown>> | null;
  lastSavedAt: string | null;
  scoreBlocked: boolean;
  provisional: boolean;
}>;

function readScoreNumber(obj: Record<string, unknown> | null, key: string): number | null {
  if (!obj) return null;
  const val = obj[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function cardHistoryRows(rows: readonly CardRow[]): CardHistoryRow[] {
  return rows.flatMap((row) => {
    if (typeof row.card_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.card_date)) return [];
    const score = row.score && typeof row.score === 'object' ? row.score as Record<string, unknown> : null;
    const rawPercentage = score?.percentage;
    const percentage = typeof rawPercentage === 'number' && Number.isFinite(rawPercentage) ? rawPercentage : null;
    const dimsObj = score?.dimensions && typeof score.dimensions === 'object'
      ? (score.dimensions as Record<string, unknown>)
      : score;
    const dimensions: ScoreDimensions = {
      soul: readScoreNumber(dimsObj, 'soul') ?? readScoreNumber(score, 'soul'),
      body: readScoreNumber(dimsObj, 'body') ?? readScoreNumber(score, 'body'),
      seva: readScoreNumber(dimsObj, 'seva') ?? readScoreNumber(score, 'seva'),
      reading: readScoreNumber(dimsObj, 'reading') ?? readScoreNumber(score, 'reading'),
      hearing: readScoreNumber(dimsObj, 'hearing') ?? readScoreNumber(score, 'hearing'),
    };
    const rawBreakdown = score?.breakdown && typeof score.breakdown === 'object'
      ? (score.breakdown as Record<string, unknown>)
      : null;
    let breakdown: Record<string, ScoreBreakdownItem> | null = null;
    if (rawBreakdown) {
      breakdown = {};
      for (const [k, v] of Object.entries(rawBreakdown)) {
        if (v && typeof v === 'object') {
          const item = v as Record<string, unknown>;
          const e = readScoreNumber(item, 'earned');
          const m = readScoreNumber(item, 'max');
          if (e !== null && m !== null) breakdown[k] = { earned: e, max: m };
        }
      }
    }
    const entry = row.entry && typeof row.entry === 'object' && !Array.isArray(row.entry)
      ? (row.entry as Record<string, unknown>)
      : null;
    return [{
      date: row.card_date as DateString,
      complete: row.is_complete === true,
      percentage,
      earned: readScoreNumber(score, 'earned'),
      maximum: readScoreNumber(score, 'maximum'),
      dimensions,
      breakdown,
      entry,
      lastSavedAt: typeof row.last_saved_at === 'string' ? row.last_saved_at : null,
      scoreBlocked: score?.blocked === true || percentage === null,
      provisional: score?.test_only === true || score?.provisional === true,
    }];
  });
}

function averageDimension(cards: readonly CardHistoryRow[], key: keyof ScoreDimensions): number | null {
  const vals = cards.map((c) => c.dimensions[key]).filter((v): v is number => v !== null && Number.isFinite(v));
  if (vals.length === 0) return null;
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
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
    const trendStart = addDays(weekStartDate, -49);
    const [profileResult, cardsResult, streakResult] = await Promise.all([
      client.from('profiles').select('joined_on,batch_id,batches(name,exclude_from_averages)').eq('user_id', userId).maybeSingle(),
      client.from('cards').select('card_date,is_complete,score,entry,last_saved_at').eq('user_id', userId).gte('card_date', trendStart).lte('card_date', weekEnd).order('card_date'),
      client.rpc('get_my_streak'),
    ]);
    if (profileResult.error || cardsResult.error || streakResult.error) {
      const firstError = profileResult.error ?? cardsResult.error ?? streakResult.error;
      setStatus('error');
      setError(firstError?.message ?? 'Unable to load progress.');
      return;
    }
    const batchJoined = (profileResult.data as { batches?: { name?: string | null; exclude_from_averages?: boolean } | null } | null)?.batches;
    const batchName = typeof batchJoined?.name === 'string' ? batchJoined.name : null;
    const excludeFromAverages = batchJoined?.exclude_from_averages === true;
    const batchSpec = getOfficialBatchSpec(batchName);

    const allCards = cardHistoryRows((cardsResult.data ?? []) as CardRow[]);
    const cards = allCards.filter((card) => card.date >= weekStartDate && card.date <= weekEnd);
    const totals = weeklyTotals(cards.map((card) => ({ date: card.date, complete: card.complete, percentage: card.percentage })), weekStartDate);
    const joinedOn = typeof profileResult.data?.joined_on === 'string'
      ? profileResult.data.joined_on as DateString
      : weekStartDate;
    const todayStr = indiaDate(new Date());
    const completedDates = new Set(cards.filter((card) => card.complete).map((card) => card.date));
    const quota = pendingQuota(joinedOn, todayStr, completedDates);

    const officialSummary =
      batchSpec && weekEnd >= '2026-12-28'
        ? computeWeeklySummary({
            batch: batchSpec,
            weekStartDate,
            asOfDate: todayStr,
            joinedOn,
            cards: cards.map((card) => ({
              cardDate: card.date,
              entry: card.entry ?? {},
            })),
          })
        : null;

    const scoredCards = cards.filter((c) => c.percentage !== null);
    const avgPct = officialSummary
      ? officialSummary.overallPercentage
      : scoredCards.length > 0
        ? Math.round((scoredCards.reduce((sum, c) => sum + (c.percentage ?? 0), 0) / scoredCards.length) * 10) / 10
        : totals.percentage;
    const earnedSum = officialSummary
      ? officialSummary.body.flooredEarned + officialSummary.morning.earned
      : scoredCards.some((c) => c.earned !== null)
        ? Math.round(scoredCards.reduce((sum, c) => sum + (c.earned ?? 0), 0) * 10) / 10
        : null;
    const maxSum = officialSummary
      ? officialSummary.body.maximum + officialSummary.morning.maximum
      : scoredCards.some((c) => c.maximum !== null)
        ? Math.round(scoredCards.reduce((sum, c) => sum + (c.maximum ?? 0), 0) * 10) / 10
        : null;
    const weeklyTrend: WeeklyTrendPoint[] = Array.from({ length: 8 }, (_, idx) => {
      const wStart = addDays(weekStartDate, (idx - 7) * 7);
      const wEnd = addDays(wStart, 6);
      const wCards = allCards.filter((c) => c.date >= wStart && c.date <= wEnd);
      if (batchSpec && wEnd >= '2026-12-28' && wStart <= todayStr) {
        const trendSummary = computeWeeklySummary({
          batch: batchSpec,
          weekStartDate: wStart,
          asOfDate: todayStr,
          joinedOn,
          cards: wCards.map((c) => ({ cardDate: c.date, entry: c.entry ?? {} })),
        });
        return {
          weekStart: wStart,
          percentage: trendSummary.overallPercentage,
          completeDays: wCards.filter((c) => c.complete).length,
          filled: wCards.length,
        };
      }
      const wScored = wCards.filter((c) => c.percentage !== null);
      const wPct = wScored.length > 0
        ? Math.round((wScored.reduce((sum, c) => sum + (c.percentage ?? 0), 0) / wScored.length) * 10) / 10
        : null;
      return {
        weekStart: wStart,
        percentage: wPct,
        completeDays: wCards.filter((c) => c.complete).length,
        filled: wCards.length,
      };
    });
    setData({
      weekStart: weekStartDate,
      weekEnd,
      cards,
      completeDays: totals.completeDays,
      percentage: avgPct,
      earned: earnedSum,
      maximum: maxSum,
      dimensions: officialSummary
        ? {
            soul: officialSummary.dimensions.soul,
            body: officialSummary.dimensions.body,
            seva: officialSummary.dimensions.seva,
            reading: officialSummary.dimensions.reading,
            hearing: officialSummary.dimensions.hearing,
          }
        : {
            soul: averageDimension(cards, 'soul'),
            body: averageDimension(cards, 'body'),
            seva: averageDimension(cards, 'seva'),
            reading: averageDimension(cards, 'reading'),
            hearing: averageDimension(cards, 'hearing'),
          },
      weeklyTrend,
      filled: quota.filled,
      expected: quota.expected,
      streak: Number(streakResult.data ?? streakEndingTodayOrYesterday(completedDates)),
      scoringBlocked: !officialSummary && cards.length > 0 && cards.every((card) => card.scoreBlocked),
      provisional: !officialSummary && (cards.length === 0 || cards.some((card) => card.provisional)),
      batchName,
      excludeFromAverages,
      summary: officialSummary,
    });
    setStatus('ready');
  }, [client, configurationError, weekStartDate]);

  useEffect(() => {
    void refresh();
    if (typeof window === 'undefined') return undefined;
    const onSaved = () => { void refresh(); };
    window.addEventListener(CARD_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(CARD_SAVED_EVENT, onSaved);
  }, [refresh]);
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
    const result = await client.from('cards').select('card_date,is_complete,score,entry,last_saved_at').eq('user_id', userId).gte('card_date', monthStart).lte('card_date', monthEnd).order('card_date');
    if (result.error) {
      setStatus('error');
      setError(result.error.message);
      return;
    }
    setData({ cards: cardHistoryRows((result.data ?? []) as CardRow[]) });
    setError(null);
    setStatus('ready');
  }, [client, configurationError, monthEnd, monthStart]);

  useEffect(() => {
    void refresh();
    if (typeof window === 'undefined') return undefined;
    const onSaved = () => { void refresh(); };
    window.addEventListener(CARD_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(CARD_SAVED_EVENT, onSaved);
  }, [refresh]);
  return { data, status, error, retry: () => { void refresh(); } };
}

type RpcPostRow = Readonly<{
  id: string;
  channel_id?: string | null;
  title?: string | null;
  body?: string | null;
  link_url?: string | null;
  publish_at?: string | null;
  updated_at?: string | null;
  deleted_at?: string | null;
  acked?: boolean | null;
}>;

function mapPostRow(row: RpcPostRow, ackedIds?: ReadonlySet<string>): CachedPost {
  const deleted = Boolean(row.deleted_at);
  return {
    id: row.id,
    channelId: row.channel_id ?? null,
    title: deleted ? '[deleted]' : (row.title ?? ''),
    body: deleted ? '' : (row.body ?? ''),
    linkUrl: deleted ? null : (row.link_url ?? null),
    publishAt: row.publish_at ?? new Date().toISOString(),
    updatedAt: row.updated_at ?? row.publish_at ?? new Date().toISOString(),
    deleted,
    acked: typeof row.acked === 'boolean' ? row.acked : ackedIds?.has(row.id) ?? false,
  };
}

export function useAnnouncement(postId: string | null): ReadHook<CachedPost> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const [data, setData] = useState<CachedPost | null>(null);
  const [status, setStatus] = useState<ReadHook<CachedPost>['status']>(postId ? (configurationError ? 'error' : 'loading') : 'empty');
  const [error, setError] = useState<string | null>(configurationError);
  const [lockedReason, setLockedReason] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!postId) {
      setData(null);
      setStatus('empty');
      setError(null);
      setLockedReason(null);
      return;
    }
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      return;
    }
    setStatus('loading');
    setError(null);
    setLockedReason(null);

    const sessionRes = await client.auth.getSession();
    const userId = sessionRes.data.session?.user.id ?? null;
    if (!userId) {
      setData(null);
      setStatus('empty');
      setLockedReason('Sign in to view this announcement.');
      return;
    }

    const cached = (await readUserCachedPosts(browserUpdatesStorage, userId)).find((p) => p.id === postId) ?? null;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (cached) {
        setData(cached);
        setStatus('offline');
      } else {
        setData(null);
        setStatus('offline');
        setLockedReason('Connect to the internet to load this announcement.');
      }
      return;
    }

    const rpcRes = await client.rpc('get_post_by_id', { p_post_id: postId });
    if (rpcRes.error) {
      if (cached) {
        setData(cached);
        setStatus('ready');
        return;
      }
      setStatus('error');
      setError(rpcRes.error.message);
      return;
    }

    const rawRow = Array.isArray(rpcRes.data) ? rpcRes.data[0] : rpcRes.data;
    if (!rawRow || typeof rawRow !== 'object' || !('id' in rawRow)) {
      if (cached && !cached.deleted) {
        await upsertUserCachedPost(browserUpdatesStorage, userId, { ...cached, title: '[deleted]', body: '', linkUrl: null, deleted: true });
      }
      setData(null);
      setStatus('empty');
      setLockedReason('This announcement was removed or is not accessible to your account.');
      return;
    }

    const post = mapPostRow(rawRow as RpcPostRow);
    await upsertUserCachedPost(browserUpdatesStorage, userId, post);
    if (post.channelId) {
      void client.rpc('mark_channel_read', { p_channel_id: post.channelId });
    }
    setData(post);
    setStatus('ready');
  }, [client, configurationError, postId]);

  useEffect(() => { void refresh(); }, [refresh]);

  return { data, status, error, lockedReason, retry: () => { void refresh(); } };
}

export function useAnnouncements(): ReadHook<readonly CachedPost[]> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const [data, setData] = useState<readonly CachedPost[] | null>(null);
  const [status, setStatus] = useState<ReadHook<readonly CachedPost[]>['status']>(configurationError ? 'error' : 'loading');
  const [error, setError] = useState<string | null>(configurationError);

  const refresh = useCallback(async () => {
    if (!client) {
      setStatus('error');
      setError(configurationError ?? 'AUTH_NOT_CONFIGURED');
      return;
    }
    setStatus('loading');
    setError(null);

    const sessionRes = await client.auth.getSession();
    if (sessionRes.error) {
      setStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
      setError(sessionRes.error.message);
      return;
    }
    const userId = sessionRes.data.session?.user.id ?? null;
    if (!userId) {
      setData([]);
      setStatus('empty');
      return;
    }

    const existing = await readUserUpdatesCache(browserUpdatesStorage, userId);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setData(existing.posts);
      setStatus('offline');
      return;
    }

    const [profileRes, postsRes, acksRes] = await Promise.all([
      client.from('profiles').select('center_id,batch_id').eq('user_id', userId).maybeSingle(),
      client.rpc('sync_posts', { p_cursor: existing.cursor }),
      client.from('post_ack').select('post_id').eq('user_id', userId),
    ]);

    if (postsRes.error) {
      if (existing.posts.length > 0) {
        setData(existing.posts);
        setStatus('ready');
        return;
      }
      setStatus('error');
      setError(postsRes.error.message);
      return;
    }

    const ackedIds = new Set<string>(
      ((acksRes.data ?? []) as Array<{ post_id?: string }>).map((r) => r.post_id).filter((id): id is string => Boolean(id)),
    );
    const incoming = ((postsRes.data ?? []) as RpcPostRow[]).map((row) => mapPostRow(row, ackedIds));
    const synced = await syncUserCachedPosts(browserUpdatesStorage, userId, incoming, {
      centerId: (profileRes.data?.center_id as string | null | undefined) ?? null,
      batchId: (profileRes.data?.batch_id as string | null | undefined) ?? null,
    });

    const channelIds = [...new Set(synced.posts.filter((p) => !p.deleted && p.channelId).map((p) => p.channelId!))];
    for (const channelId of channelIds) {
      void client.rpc('mark_channel_read', { p_channel_id: channelId });
    }

    setData(synced.posts);
    setStatus(synced.posts.length > 0 ? 'ready' : 'empty');
  }, [client, configurationError]);

  useEffect(() => { void refresh(); }, [refresh]);

  return { data, status, error, retry: () => { void refresh(); } };
}

export function useAcknowledgePost(): WriteHook<{ postId: string }, boolean> {
  const [state, setState] = useState<WriteState>('idle');
  const [error, setError] = useState<string | null>(null);
  const client = getSupabaseClient();

  const run = useCallback(async ({ postId }: { postId: string }) => {
    setState('saving');
    setError(null);
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setState('failed');
      setError(!client ? 'Updates service is not configured.' : 'Connect to the internet to acknowledge this update.');
      return false;
    }
    const res = await client.rpc('acknowledge_post', { p_post_id: postId });
    if (res.error) {
      setState('failed');
      setError(res.error.message);
      return false;
    }
    const sessionRes = await client.auth.getSession();
    const userId = sessionRes.data.session?.user.id;
    if (userId) {
      const cached = (await readUserCachedPosts(browserUpdatesStorage, userId)).find((p) => p.id === postId);
      if (cached) {
        await upsertUserCachedPost(browserUpdatesStorage, userId, { ...cached, acked: true });
      }
    }
    setState('saved');
    return true;
  }, [client]);

  return { run, state, error };
}

export type LoginHistoryEntry = Readonly<{
  id: number;
  provider: string;
  createdAt: string;
}>;

export function useLoginHistory(limit = 50): ReadHook<readonly LoginHistoryEntry[]> {
  const client = getSupabaseClient();
  const configurationError = authConfigurationError();
  const [data, setData] = useState<readonly LoginHistoryEntry[] | null>(null);
  const [status, setStatus] = useState<ReadHook<readonly LoginHistoryEntry[]>['status']>(configurationError ? 'error' : 'loading');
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

    const sessionRes = await client.auth.getSession();
    if (!sessionRes.data.session?.user) {
      setData([]);
      setStatus('empty');
      return;
    }

    const res = await client.rpc('get_my_login_history', { p_limit: limit });
    if (res.error) {
      setStatus('error');
      setError(res.error.message);
      return;
    }
    const rows = ((res.data ?? []) as Array<{ id: number; provider: string; created_at: string }>).map((row) => ({
      id: Number(row.id),
      provider: row.provider,
      createdAt: row.created_at,
    }));
    setData(rows);
    setStatus(rows.length > 0 ? 'ready' : 'empty');
  }, [client, configurationError, limit]);

  useEffect(() => { void refresh(); }, [refresh]);

  return { data, status, error, retry: () => { void refresh(); } };
}

export type CompletePasswordChangeInput = Readonly<{
  newPassword: string;
}>;

export function useCompletePasswordChange(): WriteHook<CompletePasswordChangeInput, boolean> {
  const [state, setState] = useState<WriteState>('idle');
  const [error, setError] = useState<string | null>(null);
  const client = getSupabaseClient();

  const run = useCallback(async (input: CompletePasswordChangeInput) => {
    setState('saving');
    setError(null);
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setState('failed');
      setError(!client ? 'Account service is not configured.' : 'Connect to the internet to update your password.');
      return false;
    }

    const { error: updateError } = await client.auth.updateUser({ password: input.newPassword });
    if (updateError) {
      setState('failed');
      setError(mapAuthError(updateError));
      return false;
    }

    const rpcRes = await client.rpc('complete_required_password_change');
    if (rpcRes.error) {
      setState('failed');
      setError(mapAuthError(rpcRes.error));
      return false;
    }

    setState('saved');
    return true;
  }, [client]);

  return { run, state, error };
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
      setState('failed');
      setError(!client ? 'Profile service is not configured.' : 'Profile updates require an internet connection.');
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
  kind: 'privacy' | 'terms' | 'reminders' | 'announcements';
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
      setState('failed');
      setError(!client ? 'Consent service is not configured.' : 'Recording consent requires an internet connection.');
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

export type NotificationPrefsInput = Readonly<{
  remindersEnabled?: boolean | undefined;
  announcementsEnabled?: boolean | undefined;
}>;

export type NotificationPrefsResult = Readonly<{
  remindersEnabled: boolean;
  announcementsEnabled: boolean;
}>;

export function useSaveNotificationPrefs(): WriteHook<NotificationPrefsInput, NotificationPrefsResult | null> {
  const [state, setState] = useState<WriteState>('idle');
  const [error, setError] = useState<string | null>(null);
  const client = getSupabaseClient();

  const run = useCallback(async (input: NotificationPrefsInput) => {
    setState('saving');
    setError(null);
    if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      setState('failed');
      setError(!client ? 'Preferences service is not configured.' : 'Connect to the internet to update notification preferences.');
      return null;
    }
    const res = await client.rpc('update_my_notification_prefs', {
      p_reminders_enabled: input.remindersEnabled ?? null,
      p_announcements_enabled: input.announcementsEnabled ?? null,
    });
    if (res.error) {
      setState('failed');
      setError(res.error.message);
      return null;
    }
    const payload = (res.data ?? {}) as { reminders_enabled?: boolean; announcements_enabled?: boolean };
    setState('saved');
    return {
      remindersEnabled: Boolean(payload.reminders_enabled),
      announcementsEnabled: Boolean(payload.announcements_enabled),
    };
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
  id?: string | undefined;
  version?: number | undefined;
  isComplete?: boolean | undefined;
  score?: Record<string, unknown> | null | undefined;
  ruleVersion?: string | null | undefined;
  conflict?: boolean | undefined;
  serverEntry?: Record<string, unknown> | undefined;
  serverVersion?: number | undefined;
  lockedReason?: string | undefined;
  nonRetryable?: boolean | undefined;
  updateRequired?: boolean | undefined;
  field?: string | undefined;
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
      return { error: 'Card service is not configured.', nonRetryable: false };
    }
    const outcome = await invokeSaveEntry(client, input);
    if (outcome.ok) {
      setState('saved');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(CARD_SAVED_EVENT, { detail: { cardDate: input.cardDate } }));
      }
      return outcome.result;
    }
    setState(outcome.isConflict ? 'conflict' : 'failed');
    setError(outcome.error);
    return outcome.result ?? {
      error: outcome.error ?? 'Unable to save card.',
      nonRetryable: outcome.nonRetryable,
      updateRequired: outcome.updateRequired,
      ...(outcome.field ? { field: outcome.field } : {}),
      ...(outcome.lockedReason ? { lockedReason: outcome.lockedReason } : {}),
    };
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
      if (typeof localStorage !== 'undefined') localStorage.removeItem('sadhana.session-established');
      await client.auth.signOut({ scope: 'local' });
    } catch {
      // Account is already deleted on server; ignore local cleanup errors.
    }
    setState('saved');
    return { deleted: true };
  }, [client]);
  return { run, state, error };
}
