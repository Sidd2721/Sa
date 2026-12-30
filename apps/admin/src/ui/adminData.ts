import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  INDIA_TIME_ZONE,
  addDays,
  computedAge,
  indiaDate,
  weekStart,
  type AccountStatus,
  type DashboardDevotee,
  type DateString,
  type HookState,
  type WriteHook,
  type WriteState,
} from '@sadhana/shared';

export type ReadStatus = HookState<unknown>['status'];
import { useDashboardSummary, type DashboardSummary } from '../data/hooks';
import { useCenterScore, useInactiveDevotees } from '../data/dashboardHooks';
import { getSupabaseClient } from '../auth/client';

export type AdminSection =
  | 'overview'
  | 'center-scores'
  | 'devotees'
  | 'devotee-profile'
  | 'inactive'
  | 'access'
  | 'scoring'
  | 'audit'
  | 'updates'
  | 'compose'
  | 'syllabus';

export type AdminCenter = Readonly<{ id: string; name: string }>;
export type AdminBatch = Readonly<{ id: string; centerId: string; name: string; excludeFromAverages: boolean }>;

export type AdminDevoteeRow = DashboardDevotee &
  Readonly<{
    email: string;
    batchId: string;
    batchName: string;
    centerName: string;
    status: AccountStatus;
    accessUntil: DateString | null;
    isUnder18: boolean;
    guardianConfirmed: boolean;
    lastSeenAt: string | null;
    lastEntryDate: DateString | null;
  }>;

export type DevoteeCardRecord = Readonly<{
  id: string;
  cardDate: DateString;
  complete: boolean;
  scoreBlocked: boolean;
  testOnly: boolean;
  percentage: number | null;
  dimensions: Readonly<Record<'soul' | 'body' | 'seva' | 'reading' | 'hearing', number | null>>;
  unlocked: boolean;
}>;

export type DevoteeSyllabusRecord = Readonly<{
  itemId: string;
  kind: 'camp' | 'vani';
  title: string;
  completedAt: string | null;
  testOnly: boolean;
}>;

export type DevoteeUpdateRecord = Readonly<{
  id: string;
  title: string;
  publishAt: string;
  acknowledged: boolean;
}>;

export type LoginEventRecord = Readonly<{
  id: string;
  provider: string;
  createdAt: string;
}>;

export type DevoteeProfileDetail = Readonly<{
  devotee: AdminDevoteeRow;
  cards: readonly DevoteeCardRecord[];
  syllabus: readonly DevoteeSyllabusRecord[];
  updates: readonly DevoteeUpdateRecord[];
  loginHistory: readonly LoginEventRecord[];
}>;

export type StaffMemberRow = Readonly<{
  userId: string;
  fullName: string;
  email: string;
  role: 'in_charge' | 'admin';
  centerId: string | null;
  centerName: string;
  totpEnrolled: boolean;
  status: 'active' | 'suspended' | 'expired';
  accessUntil: DateString | null;
}>;

export type ScoringRuleRow = Readonly<{
  id: string;
  batchId: string;
  batchName: string;
  effectiveFrom: DateString;
  requiredFields: readonly string[];
  isTestOnly: boolean;
  blockedReason: string;
}>;

export type AuditLogRow = Readonly<{
  id: string;
  createdAt: string;
  actorLabel: string;
  action: string;
  targetLabel: string;
  detailSummary: string;
}>;

export type DeliveryStats = Readonly<{
  sent: number;
  reached: number;
  failed: number;
  seen: number;
  acknowledged: number;
}>;

export type AdminAnnouncementRow = Readonly<{
  id: string;
  audienceLabel: string;
  centerId: string | null;
  batchId: string | null;
  title: string;
  body: string;
  publishAt: string;
  deletedAt: string | null;
  stats: DeliveryStats;
}>;

export type SyllabusItemRow = Readonly<{
  id: string;
  kind: 'camp' | 'vani';
  title: string;
  centerId: string | null;
  centerName: string;
  isTestOnly: boolean;
  completedCount: number;
  totalCount: number;
}>;

export type AdminDataset = {
  centers: AdminCenter[];
  batches: AdminBatch[];
  devotees: AdminDevoteeRow[];
  cardsByUser: Record<string, DevoteeCardRecord[]>;
  loginEventsByUser: Record<string, LoginEventRecord[]>;
  staff: StaffMemberRow[];
  scoringRules: ScoringRuleRow[];
  auditLog: AuditLogRow[];
  announcements: AdminAnnouncementRow[];
  syllabusItems: SyllabusItemRow[];
};

export type WriteHookResult<T> = WriteHook<T, boolean> & {
  reset: () => void;
};

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return `${new Intl.DateTimeFormat('en-IN', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(parsed)} IST`;
}

export function currentIstDateTimeLocal(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

export function istDateTimeLocalToIso(localValue: string): string {
  if (!localValue) return new Date().toISOString();
  const normalized = localValue.length === 16 ? `${localValue}:00+05:30` : `${localValue}+05:30`;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

export function isTestOnlyPreviewAllowed(): boolean {
  const env = (import.meta as ImportMeta & { env?: { PROD?: boolean; VITE_SADHANA_ENV?: string } }).env;
  if (env?.PROD || env?.VITE_SADHANA_ENV === 'live') return false;
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('test_only_preview') === '1';
}

export function buildTestOnlyDataset(today: DateString): AdminDataset {
  const c1: AdminCenter = { id: '10000000-0000-0000-0000-000000000001', name: 'TEST_ONLY Mumbai Center' };
  const c2: AdminCenter = { id: '10000000-0000-0000-0000-000000000002', name: 'TEST_ONLY Pune Center' };
  const b1: AdminBatch = { id: '20000000-0000-0000-0000-000000000001', centerId: c1.id, name: 'TEST_ONLY Batch A', excludeFromAverages: false };
  const b2: AdminBatch = { id: '20000000-0000-0000-0000-000000000002', centerId: c1.id, name: 'TEST_ONLY Sahadev', excludeFromAverages: true };
  const b3: AdminBatch = { id: '20000000-0000-0000-0000-000000000003', centerId: c2.id, name: 'TEST_ONLY Batch B', excludeFromAverages: false };

  const currentWeek = weekStart(today);
  const yesterday = addDays(today, -1);
  const tenDaysAgo = addDays(today, -10);
  const thirtyDaysAgo = addDays(today, -30);

  const devotees: AdminDevoteeRow[] = [
    {
      userId: '30000000-0000-0000-0000-000000000001',
      displayName: 'TEST_ONLY Devotee One',
      email: 'devotee@test.invalid',
      centerId: c1.id,
      centerName: c1.name,
      batchId: b1.id,
      batchName: b1.name,
      joinedOn: thirtyDaysAgo,
      excludedFromAverages: false,
      percentage: null,
      filledDates: [currentWeek, yesterday, today],
      lastActivityDate: today,
      status: 'active',
      accessUntil: null,
      isUnder18: false,
      guardianConfirmed: false,
      lastSeenAt: `${today}T14:20:00+05:30`,
      lastEntryDate: today,
    },
    {
      userId: '30000000-0000-0000-0000-000000000010',
      displayName: 'TEST_ONLY Devotee Quiet',
      email: 'quiet@test.invalid',
      centerId: c1.id,
      centerName: c1.name,
      batchId: b1.id,
      batchName: b1.name,
      joinedOn: thirtyDaysAgo,
      excludedFromAverages: false,
      percentage: null,
      filledDates: [],
      lastActivityDate: tenDaysAgo,
      status: 'active',
      accessUntil: null,
      isUnder18: false,
      guardianConfirmed: false,
      lastSeenAt: `${tenDaysAgo}T20:05:00+05:30`,
      lastEntryDate: tenDaysAgo,
    },
    {
      userId: '30000000-0000-0000-0000-000000000011',
      displayName: 'TEST_ONLY Sahadev Member',
      email: 'sahadev@test.invalid',
      centerId: c1.id,
      centerName: c1.name,
      batchId: b2.id,
      batchName: b2.name,
      joinedOn: thirtyDaysAgo,
      excludedFromAverages: true,
      percentage: null,
      filledDates: [today],
      lastActivityDate: today,
      status: 'active',
      accessUntil: null,
      isUnder18: false,
      guardianConfirmed: false,
      lastSeenAt: `${today}T07:30:00+05:30`,
      lastEntryDate: today,
    },
    {
      userId: '30000000-0000-0000-0000-000000000005',
      displayName: 'TEST_ONLY Under Eighteen',
      email: 'minor@test.invalid',
      centerId: c2.id,
      centerName: c2.name,
      batchId: b3.id,
      batchName: b3.name,
      joinedOn: today,
      excludedFromAverages: false,
      percentage: null,
      filledDates: [],
      lastActivityDate: null,
      status: 'pending',
      accessUntil: null,
      isUnder18: true,
      guardianConfirmed: false,
      lastSeenAt: null,
      lastEntryDate: null,
    },
    {
      userId: '30000000-0000-0000-0000-000000000002',
      displayName: 'TEST_ONLY Pending Adult',
      email: 'pending@test.invalid',
      centerId: c2.id,
      centerName: c2.name,
      batchId: b3.id,
      batchName: b3.name,
      joinedOn: today,
      excludedFromAverages: false,
      percentage: null,
      filledDates: [],
      lastActivityDate: null,
      status: 'pending',
      accessUntil: null,
      isUnder18: false,
      guardianConfirmed: false,
      lastSeenAt: null,
      lastEntryDate: null,
    },
  ];

  const cardsByUser: Record<string, DevoteeCardRecord[]> = {
    '30000000-0000-0000-0000-000000000001': [
      {
        id: 'card-1',
        cardDate: today,
        complete: true,
        scoreBlocked: true,
        testOnly: true,
        percentage: null,
        dimensions: { soul: null, body: null, seva: null, reading: null, hearing: null },
        unlocked: false,
      },
      {
        id: 'card-2',
        cardDate: yesterday,
        complete: true,
        scoreBlocked: true,
        testOnly: true,
        percentage: null,
        dimensions: { soul: null, body: null, seva: null, reading: null, hearing: null },
        unlocked: false,
      },
    ],
  };

  const loginEventsByUser: Record<string, LoginEventRecord[]> = {
    '30000000-0000-0000-0000-000000000001': [
      { id: 'le-1', provider: 'email', createdAt: `${today}T06:45:00+05:30` },
      { id: 'le-2', provider: 'email', createdAt: `${yesterday}T21:10:00+05:30` },
    ],
  };

  const staff: StaffMemberRow[] = [
    {
      userId: '30000000-0000-0000-0000-000000000008',
      fullName: 'TEST_ONLY Admin One',
      email: 'admin1@test.invalid',
      role: 'admin',
      centerId: null,
      centerName: 'All centers',
      totpEnrolled: true,
      status: 'active',
      accessUntil: null,
    },
    {
      userId: '30000000-0000-0000-0000-000000000006',
      fullName: 'TEST_ONLY In Charge One',
      email: 'inchargetest1@test.invalid',
      role: 'in_charge',
      centerId: c1.id,
      centerName: c1.name,
      totpEnrolled: true,
      status: 'active',
      accessUntil: null,
    },
  ];

  const scoringRules: ScoringRuleRow[] = [
    {
      id: 'rule-1',
      batchId: b1.id,
      batchName: b1.name,
      effectiveFrom: '2026-01-01',
      requiredFields: ['sleep', 'wake'],
      isTestOnly: true,
      blockedReason: 'Official score chart missing in docs/inputs/',
    },
    {
      id: 'rule-2',
      batchId: b3.id,
      batchName: b3.name,
      effectiveFrom: '2026-01-01',
      requiredFields: ['sleep', 'wake'],
      isTestOnly: true,
      blockedReason: 'Official score chart missing in docs/inputs/',
    },
  ];

  const auditLog: AuditLogRow[] = [
    {
      id: 'audit-1',
      createdAt: `${today}T09:15:00+05:30`,
      actorLabel: 'admin1@test.invalid',
      action: 'create_announcement',
      targetLabel: 'All centers',
      detailSummary: 'TEST_ONLY preview audit entry',
    },
    {
      id: 'audit-2',
      createdAt: `${yesterday}T18:40:00+05:30`,
      actorLabel: 'inchargetest1@test.invalid',
      action: 'unlock_date',
      targetLabel: 'devotee@test.invalid',
      detailSummary: `card_date=${yesterday}`,
    },
  ];

  const announcements: AdminAnnouncementRow[] = [
    {
      id: 'post-1',
      audienceLabel: 'All active devotees',
      centerId: null,
      batchId: null,
      title: 'TEST_ONLY Evening Sangha Schedule',
      body: 'Join the weekly reading session at 7:30 PM IST.',
      publishAt: `${today}T10:00:00+05:30`,
      deletedAt: null,
      stats: { sent: 3, reached: 2, failed: 0, seen: 2, acknowledged: 1 },
    },
  ];

  // Never invent syllabus items — keep empty until official docs/inputs/ lists exist
  const syllabusItems: SyllabusItemRow[] = [];

  return {
    centers: [c1, c2],
    batches: [b1, b2, b3],
    devotees,
    cardsByUser,
    loginEventsByUser,
    staff,
    scoringRules,
    auditLog,
    announcements,
    syllabusItems,
  };
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);
  return online;
}

export type AdminWorkspaceData = {
  previewMode: boolean;
  today: DateString;
  selectedWeekStart: DateString;
  setSelectedWeekStart: (week: DateString) => void;
  simulatedState: ReadStatus | null;
  setSimulatedState: (status: ReadStatus | null) => void;
  readStatus: ReadStatus;
  readError: string | null;
  lockedReason?: string | null | undefined;
  retry: () => void;
  summary: HookState<DashboardSummary>;
  centerScore: ReturnType<typeof useCenterScore>;
  inactive: ReturnType<typeof useInactiveDevotees>;
  dataset: AdminDataset;
  mutateDataset: (updater: (current: AdminDataset) => AdminDataset) => void;
};

const EMPTY_DATASET: AdminDataset = {
  centers: [],
  batches: [],
  devotees: [],
  cardsByUser: {},
  loginEventsByUser: {},
  staff: [],
  scoringRules: [],
  auditLog: [],
  announcements: [],
  syllabusItems: [],
};

export function useAdminWorkspaceData(): AdminWorkspaceData {
  const today = useMemo(() => indiaDate(new Date()) as DateString, []);
  const [selectedWeekStart, setSelectedWeekStart] = useState<DateString>(() => weekStart(indiaDate(new Date()) as DateString));
  const previewMode = useMemo(() => isTestOnlyPreviewAllowed(), []);
  const online = useOnlineStatus();
  const [simulatedState, setSimulatedState] = useState<ReadStatus | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);
  const [liveError, setLiveError] = useState<string | null>(null);

  const summary = useDashboardSummary();

  const [dataset, setDataset] = useState<AdminDataset>(() =>
    previewMode ? buildTestOnlyDataset(today) : EMPTY_DATASET,
  );

  useEffect(() => {
    if (previewMode || !online) return undefined;
    const client = getSupabaseClient();
    if (!client) return undefined;
    let active = true;
    void (async () => {
      const [centersResult, batchesResult, profilesResult, cardsResult, staffResult] = await Promise.all([
        client.from('centers').select('id,name').order('name'),
        client.from('batches').select('id,center_id,name,exclude_from_averages').order('name'),
        client.from('profiles').select('user_id,email,full_name,status,birth_date,center_id,batch_id,joined_on,access_until,last_seen_at,last_entry_date').order('full_name'),
        client.from('cards').select('id,user_id,card_date,is_complete,score,center_id,batch_id').order('card_date', { ascending: false }).limit(5000),
        client.from('staff_members').select('user_id'),
      ]);
      const queryError = centersResult.error ?? batchesResult.error ?? profilesResult.error ?? cardsResult.error ?? staffResult.error;
      if (!active) return;
      if (queryError) {
        setLiveError(queryError.message);
        return;
      }
      const centers = (centersResult.data ?? []) as Array<{ id: string; name: string }>;
      const batches = (batchesResult.data ?? []) as Array<{ id: string; center_id: string; name: string; exclude_from_averages: boolean }>;
      const staffIds = new Set(((staffResult.data ?? []) as Array<{ user_id: string }>).map((row) => row.user_id));
      const centerMap = new Map(centers.map((center) => [center.id, center.name]));
      const batchMap = new Map(batches.map((batch) => [batch.id, batch]));
      const cardRows = (cardsResult.data ?? []) as Array<{ id: string; user_id: string; card_date: string; is_complete: boolean; score: unknown }>;
      const cardsByUser: Record<string, DevoteeCardRecord[]> = {};
      const datesByUser = new Map<string, DateString[]>();
      for (const card of cardRows) {
        const score = card.score && typeof card.score === 'object' ? card.score as Record<string, unknown> : {};
        const rawPercentage = score.percentage;
        const percentage = typeof rawPercentage === 'number' && Number.isFinite(rawPercentage) ? rawPercentage : null;
        const record: DevoteeCardRecord = {
          id: card.id,
          cardDate: card.card_date as DateString,
          complete: card.is_complete === true,
          scoreBlocked: score.blocked === true || percentage === null,
          testOnly: score.test_only === true,
          percentage,
          dimensions: {
            soul: typeof score.soul === 'number' ? score.soul : null,
            body: typeof score.body === 'number' ? score.body : null,
            seva: typeof score.seva === 'number' ? score.seva : null,
            reading: typeof score.reading === 'number' ? score.reading : null,
            hearing: typeof score.hearing === 'number' ? score.hearing : null,
          },
          unlocked: false,
        };
        (cardsByUser[card.user_id] ??= []).push(record);
        if (card.is_complete) (datesByUser.get(card.user_id) ?? datesByUser.set(card.user_id, []).get(card.user_id)!).push(card.card_date as DateString);
      }
      const devotees: AdminDevoteeRow[] = ((profilesResult.data ?? []) as Array<{
        user_id: string; email: string; full_name: string; status: AccountStatus; birth_date: string | null; center_id: string | null; batch_id: string | null;
        joined_on: string | null; access_until: string | null; last_seen_at: string | null; last_entry_date: string | null;
      }>).filter((profile) => !staffIds.has(profile.user_id) && profile.center_id && profile.batch_id).map((profile) => {
        const batch = batchMap.get(profile.batch_id!);
        const userCards = cardsByUser[profile.user_id] ?? [];
        const percentages = userCards.filter((card) => card.complete && card.percentage !== null).map((card) => card.percentage!);
        return {
          userId: profile.user_id,
          displayName: profile.full_name,
          centerId: profile.center_id!,
          joinedOn: (profile.joined_on ?? today) as DateString,
          excludedFromAverages: batch?.exclude_from_averages === true,
          percentage: percentages.length ? percentages.reduce((sum, value) => sum + value, 0) / percentages.length : null,
          filledDates: datesByUser.get(profile.user_id) ?? [],
          lastActivityDate: (profile.last_entry_date ?? (profile.last_seen_at?.slice(0, 10) ?? null)) as DateString | null,
          email: profile.email,
          batchId: profile.batch_id!,
          batchName: batch?.name ?? profile.batch_id!,
          centerName: centerMap.get(profile.center_id!) ?? profile.center_id!,
          status: profile.status,
          accessUntil: profile.access_until as DateString | null,
          isUnder18: profile.birth_date ? computedAge(profile.birth_date) < 18 : false,
          guardianConfirmed: false,
          lastSeenAt: profile.last_seen_at,
          lastEntryDate: profile.last_entry_date as DateString | null,
        };
      });
      if (!active) return;
      setDataset((current) => ({
        ...current,
        centers: centers.map((center) => ({ id: center.id, name: center.name })),
        batches: batches.map((batch) => ({ id: batch.id, centerId: batch.center_id, name: batch.name, excludeFromAverages: batch.exclude_from_averages })),
        devotees,
        cardsByUser,
      }));
      setLiveError(null);
    })();
    return () => { active = false; };
  }, [online, previewMode, retryCounter, today]);

  const centerScore = useCenterScore(dataset.devotees, selectedWeekStart);
  const inactive = useInactiveDevotees(dataset.devotees, today);

  const baseStatus: ReadStatus = useMemo(() => {
    if (!online) return 'offline';
    if (previewMode && simulatedState) return simulatedState;
    if (previewMode) return 'ready';
    return summary.status;
  }, [online, previewMode, simulatedState, summary.status]);

  const readError = baseStatus === 'error'
    ? summary.error ?? liveError ?? (previewMode ? 'Simulated read error in TEST_ONLY preview.' : 'Unable to load dashboard data.')
    : null;

  const lockedReason = previewMode ? undefined : summary.lockedReason;

  const retry = useCallback(() => {
    setRetryCounter((c) => c + 1);
    summary.retry();
    if (previewMode && simulatedState === 'error') {
      setSimulatedState('ready');
    }
  }, [previewMode, simulatedState, summary]);

  void retryCounter;

  const mutateDataset = useCallback((updater: (current: AdminDataset) => AdminDataset) => {
    setDataset((current) => updater(current));
  }, []);

  return {
    previewMode,
    today,
    selectedWeekStart,
    setSelectedWeekStart,
    simulatedState,
    setSimulatedState,
    readStatus: baseStatus,
    readError,
    lockedReason,
    retry,
    summary,
    centerScore,
    inactive,
    dataset,
    mutateDataset,
  };
}

export type AnnouncementPublishInput = {
  title: string;
  body: string;
  centerId: string | null;
  batchId: string | null;
  publishIso: string;
};

export type AnnouncementPublishResult = {
  postId: string;
  stats: DeliveryStats;
  pushNote: string;
};

export async function publishAnnouncementRpc(input: AnnouncementPublishInput): Promise<AnnouncementPublishResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const created = await client.rpc('create_announcement', {
    p_title: input.title.trim(),
    p_body: input.body.trim(),
    p_center_id: input.centerId,
    p_batch_id: input.batchId,
    p_publish_at: input.publishIso,
  });
  if (created.error || typeof created.data !== 'string') {
    throw new Error(created.error?.message ?? 'announcement_create_failed');
  }
  const postId = created.data;
  const push = await client.functions.invoke('send-push', { body: { postId } });
  const pushNote = push.error
    ? `Announcement created, but push processing is not confirmed: ${push.error.message}.`
    : 'Announcement created and push worker accepted the request; delivery remains evidence-based.';
  const statsResult = await client.rpc('notification_stats', { p_post_id: postId });
  const rawStats = statsResult.data && typeof statsResult.data === 'object' ? (statsResult.data as Record<string, unknown>) : {};
  const stats: DeliveryStats = {
    sent: Number(rawStats.sent ?? 0),
    reached: Number(rawStats.reached ?? 0),
    failed: Number(rawStats.failed ?? 0),
    seen: Number(rawStats.seen ?? 0),
    acknowledged: Number(rawStats.acknowledged ?? 0),
  };
  return { postId, stats, pushNote };
}

export function useAdminWriteAction<T>(
  previewMode: boolean,
  online: boolean,
  onApplyPreview: (input: T) => void,
  onApplyLive?: (input: T) => Promise<boolean>,
): WriteHookResult<T> {
  const [state, setState] = useState<WriteState>('idle');
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (input: T) => {
      setState('saving');
      setError(null);
      if (!online) {
        setState('queued');
        setError('Offline: change queued locally and not yet sent.');
        return false;
      }
      if (!previewMode && !onApplyLive) {
        setState('failed');
        setError('BLOCKED: this staff action is not wired to Supabase yet.');
        return false;
      }
      if (previewMode) {
        onApplyPreview(input);
      } else {
        try {
          const saved = await onApplyLive!(input);
          if (!saved) {
            setState('failed');
            setError('The server did not confirm this staff action.');
            return false;
          }
        } catch (cause) {
          setState('failed');
          setError(cause instanceof Error ? cause.message : 'Unable to complete staff action.');
          return false;
        }
      }
      setState('saved');
      return true;
    },
    [online, previewMode, onApplyLive, onApplyPreview],
  );

  const reset = useCallback(() => {
    setState('idle');
    setError(null);
  }, []);

  return { run, state, error, reset };
}
