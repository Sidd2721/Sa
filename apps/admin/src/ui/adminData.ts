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
import { getSupabaseClient } from '../auth/client';
import { useCenterScore, useInactiveDevotees } from '../data/dashboardHooks';
import { useDashboardSummary, type DashboardSummary } from '../data/hooks';

export type ReadStatus = HookState<unknown>['status'];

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
  | 'settings';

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
    supportCode: string | null;
    remindersEnabled?: boolean;
    announcementsEnabled?: boolean;
  }>;

export type DevoteeCardRecord = Readonly<{
  id: string;
  cardDate: DateString;
  complete: boolean;
  scoreBlocked: boolean;
  testOnly: boolean;
  provisional?: boolean;
  percentage: number | null;
  earned?: number | null;
  maximum?: number | null;
  dimensions: Readonly<Record<'soul' | 'body' | 'seva' | 'reading' | 'hearing', number | null>>;
  entry?: Readonly<Record<string, unknown>> | null;
  lastSavedAt?: string | null;
  unlocked: boolean;
}>;

export type DevoteeAssignmentRecord = Readonly<{
  id: string;
  fromDate: DateString;
  toDate: DateString | null;
  centerId: string;
  centerName: string;
  batchId: string;
  batchName: string;
}>;

export type DevoteeConsentRecord = Readonly<{
  kind: string;
  version: string;
  granted: boolean;
  confirmedAt: string | null;
  createdAt: string;
}>;

export type LoginEventRecord = Readonly<{
  id: string;
  provider: string;
  createdAt: string;
}>;

export type DevoteeDetailPayload = Readonly<{
  devotee: AdminDevoteeRow;
  assignments: readonly DevoteeAssignmentRecord[];
  consents: readonly DevoteeConsentRecord[];
  cards: readonly DevoteeCardRecord[];
  unlockedDates: readonly { cardDate: DateString; reason: string; createdAt: string }[];
  loginEvents: readonly LoginEventRecord[];
}>;

export type StaffMemberRow = Readonly<{
  userId: string;
  fullName: string;
  email: string;
  role: 'in_charge' | 'admin';
  centerId: string | null;
  centerName: string;
  totpEnrolled: boolean;
  status: AccountStatus;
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
  linkUrl: string | null;
  publishAt: string;
  deletedAt: string | null;
  stats: DeliveryStats;
}>;

export type CenterStatRow = Readonly<{
  centerId: string;
  centerName: string;
  weekStart: DateString;
  eligibleCount: number;
  averagePercentage: number | null;
  filledCount: number;
  computedAt: string | null;
}>;

export type InactiveDevoteeRow = Readonly<{
  userId: string;
  displayName: string;
  email: string;
  centerId: string | null;
  centerName: string;
  batchId: string | null;
  batchName: string;
  joinedOn: DateString;
  lastEntryDate: DateString | null;
  lastSeenAt: string | null;
}>;

export type AppRuntimeConfig = Readonly<{
  minAndroidVersion: string;
  minAndroidCode: number;
  apkDownloadUrl: string;
  maintenanceMessage: string;
  pauseReminders: boolean;
  pauseAnnouncements: boolean;
  pauseSignup: boolean;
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
  centerStats: CenterStatRow[];
  inactiveRows: InactiveDevoteeRow[];
  todayFilledUserIds: string[];
  runtimeConfig: AppRuntimeConfig;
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

export function validateHttpsLink(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Link must be a valid https:// URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only secure https:// links are allowed.');
  }
  return parsed.toString();
}

export function findDisallowedBodyLinks(body: string): string | null {
  if (/<[a-z!/][^>]*>/i.test(body)) {
    return 'HTML markup is not allowed in announcements; use plain text and https:// links only.';
  }
  const matches = body.match(/(?:https?|javascript|data|vbscript):[^\s<>"']+/gi) ?? [];
  for (const match of matches) {
    if (!/^https:\/\//i.test(match)) {
      return `Only https:// links are allowed (found "${match}").`;
    }
  }
  return null;
}

export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

export function parseBulkInviteCsv(
  rawText: string,
  centers: readonly AdminCenter[],
  batches: readonly AdminBatch[],
): Array<{ line: number; email: string; centerInput: string; batchInput: string; centerId: string | null; batchId: string | null }> {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const parsedRows: Array<{ line: number; email: string; centerInput: string; batchInput: string; centerId: string | null; batchId: string | null }> = [];
  lines.forEach((line, idx) => {
    const [rawEmail = '', rawCenter = '', rawBatch = ''] = parseCsvLine(line);
    if (idx === 0 && rawEmail.toLowerCase() === 'email' && rawCenter.toLowerCase().includes('center')) {
      return;
    }
    const email = rawEmail.trim().toLowerCase();
    const center = centers.find((c) => c.id === rawCenter || c.name.toLowerCase() === rawCenter.toLowerCase());
    const batch = batches.find(
      (b) => (!center || b.centerId === center.id) && (b.id === rawBatch || b.name.toLowerCase() === rawBatch.toLowerCase()),
    );
    parsedRows.push({
      line: idx + 1,
      email,
      centerInput: rawCenter,
      batchInput: rawBatch,
      centerId: center?.id ?? null,
      batchId: batch?.id ?? null,
    });
  });
  return parsedRows;
}

export function formatStaffError(cause: unknown, fallback: string): string {
  const raw = cause instanceof Error ? cause.message : typeof cause === 'string' ? cause : fallback;
  if (/guardian_confirmation_required/i.test(raw)) {
    return 'Cannot approve an under-18 devotee until guardian consent is confirmed.';
  }
  if (/account_already_active_or_assigned/i.test(raw)) {
    return 'This account is already active, suspended, or assigned to a center.';
  }
  if (/staff_aal2_required/i.test(raw)) {
    return 'Two-factor authenticator verification (TOTP) is required.';
  }
  if (/cross_center_denied|invite_scope_denied|center_scope_denied/i.test(raw)) {
    return 'Your role only allows managing devotees and announcements in your own center.';
  }
  if (/admin_required|admin_aal2_required/i.test(raw)) {
    return 'This action is restricted to administrators.';
  }
  if (/cannot_suspend_self/i.test(raw)) {
    return 'You cannot suspend your own account.';
  }
  if (/batch_center_mismatch/i.test(raw)) {
    return 'The selected batch does not belong to the selected center.';
  }
  if (/invalid_email/i.test(raw)) {
    return 'Enter a valid email address.';
  }
  if (/personal_push_content_forbidden/i.test(raw)) {
    return 'Announcements cannot include scores, marks, percentages, names, emails, phones, or birth dates.';
  }
  if (/invalid_name/i.test(raw)) {
    return 'Name must be between 2 and 80 characters.';
  }
  if (/center_not_found/i.test(raw)) {
    return 'The selected center was not found.';
  }
  if (/batch_not_found/i.test(raw)) {
    return 'The selected batch was not found.';
  }
  if (/target_not_found/i.test(raw)) {
    return 'The selected devotee account was not found.';
  }
  if (/not_approvable/i.test(raw)) {
    return 'Only pending accounts assigned to a center and batch can be approved.';
  }
  if (/already_exists|already been registered|duplicate.*user|email_exists|account_exists/i.test(raw)) {
    return 'An account with this email already exists.';
  }
  if (/cannot_reset_own_password/i.test(raw)) {
    return 'Use your own security settings instead of resetting your own password here.';
  }
  if (/weak_password/i.test(raw)) {
    return 'Password does not meet security requirements.';
  }
  if (/birth_date_required/i.test(raw)) {
    return 'The devotee must complete their birth date before approval.';
  }
  if (/duplicate_email/i.test(raw)) {
    return 'Duplicate email address in CSV.';
  }
  if (/invalid_invite_role/i.test(raw)) {
    return 'Select a valid role for this invite.';
  }
  if (/bulk_invite_limit_exceeded/i.test(raw)) {
    return 'Too many rows in a single bulk invite batch.';
  }
  if (/no_assignment/i.test(raw)) {
    return 'Assign a center and batch before activating this account.';
  }
  if (/invalid_date_range/i.test(raw)) {
    return 'The end date cannot be earlier than the start date.';
  }
  if (/rescore_run_not_found/i.test(raw)) {
    return 'Re-score run ID was not found.';
  }
  if (/rescore_already_rolled_back/i.test(raw)) {
    return 'This re-score run was already rolled back.';
  }
  if (/invalid_min_android_version/i.test(raw)) {
    return 'Enter a valid version like 1.0.0.';
  }
  if (/invalid_min_android_code/i.test(raw)) {
    return 'Enter a positive integer Android version code.';
  }
  if (/invalid_apk_url/i.test(raw)) {
    return 'APK download link must be a valid https:// URL.';
  }
  if (/invalid_maintenance_message/i.test(raw)) {
    return 'Maintenance message must be 500 characters or fewer.';
  }
  if (/post_not_found/i.test(raw)) {
    return 'That announcement could not be found.';
  }
  if (/rate_limit_exceeded/i.test(raw)) {
    return 'Too many requests in a short time. Please wait a moment and try again.';
  }
  if (/AUTH_NOT_CONFIGURED/i.test(raw)) {
    return 'Dashboard connection settings are missing for this environment.';
  }
  return raw || fallback;
}

declare const __ADMIN_BUILD_PROD__: boolean | undefined;

export function isTestOnlyPreviewAllowed(): boolean {
  if (typeof __ADMIN_BUILD_PROD__ !== 'undefined' && __ADMIN_BUILD_PROD__) return false;
  const env = (import.meta as ImportMeta & { env?: { PROD?: boolean; VITE_SADHANA_ENV?: string } }).env;
  if (env?.PROD || env?.VITE_SADHANA_ENV === 'live') return false;
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('test_only_preview') === '1';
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

const EMPTY_RUNTIME_CONFIG: AppRuntimeConfig = {
  minAndroidVersion: '1.0.0',
  minAndroidCode: 1,
  apkDownloadUrl: '',
  maintenanceMessage: '',
  pauseReminders: false,
  pauseAnnouncements: false,
  pauseSignup: false,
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
  centerStats: [],
  inactiveRows: [],
  todayFilledUserIds: [],
  runtimeConfig: EMPTY_RUNTIME_CONFIG,
};

function mapDevoteeRow(raw: Record<string, unknown>, today: DateString): AdminDevoteeRow {
  const userId = String(raw.user_id ?? '');
  const joinedOn = (typeof raw.joined_on === 'string' && raw.joined_on ? raw.joined_on : today) as DateString;
  const lastEntryDate = (typeof raw.last_entry_date === 'string' && raw.last_entry_date ? raw.last_entry_date : null) as DateString | null;
  const lastSeenAt = typeof raw.last_seen_at === 'string' ? raw.last_seen_at : null;
  const birthDate = typeof raw.birth_date === 'string' ? raw.birth_date : null;
  const isUnder18 = typeof raw.is_under_18 === 'boolean'
    ? raw.is_under_18
    : birthDate
      ? computedAge(birthDate) < 18
      : false;
  return {
    userId,
    displayName: String(raw.full_name ?? ''),
    email: String(raw.email ?? ''),
    centerId: typeof raw.center_id === 'string' ? raw.center_id : '',
    centerName: typeof raw.center_name === 'string' ? raw.center_name : '',
    batchId: typeof raw.batch_id === 'string' ? raw.batch_id : '',
    batchName: typeof raw.batch_name === 'string' ? raw.batch_name : '',
    joinedOn,
    excludedFromAverages: raw.excluded_from_averages === true,
    percentage: typeof raw.percentage === 'number' ? raw.percentage : null,
    filledDates: Array.isArray(raw.filled_dates) ? (raw.filled_dates as DateString[]) : lastEntryDate ? [lastEntryDate] : [],
    lastActivityDate: (lastEntryDate ?? (lastSeenAt ? lastSeenAt.slice(0, 10) : null)) as DateString | null,
    status: (raw.status as AccountStatus) ?? 'pending',
    accessUntil: (typeof raw.access_until === 'string' && raw.access_until ? raw.access_until : null) as DateString | null,
    isUnder18,
    guardianConfirmed: raw.guardian_confirmed === true,
    lastSeenAt,
    lastEntryDate,
    supportCode: typeof raw.support_code === 'string' ? raw.support_code : userId.replace(/-/g, '').slice(0, 8).toUpperCase(),
    remindersEnabled: raw.reminders_enabled === true,
    announcementsEnabled: raw.announcements_enabled === true,
  };
}

function mapRuntimeConfig(raw: Record<string, unknown> | null | undefined): AppRuntimeConfig {
  if (!raw) return EMPTY_RUNTIME_CONFIG;
  return {
    minAndroidVersion: typeof raw.min_android_version === 'string' && raw.min_android_version ? raw.min_android_version : '1.0.0',
    minAndroidCode: typeof raw.min_android_code === 'number' ? raw.min_android_code : Number(raw.min_android_code ?? 1),
    apkDownloadUrl: typeof raw.apk_download_url === 'string' ? raw.apk_download_url : '',
    maintenanceMessage: typeof raw.maintenance_message === 'string' ? raw.maintenance_message : '',
    pauseReminders: raw.pause_reminders === true,
    pauseAnnouncements: raw.pause_announcements === true,
    pauseSignup: raw.pause_signup === true,
  };
}

export function useAdminWorkspaceData(): AdminWorkspaceData {
  const today = useMemo(() => indiaDate(new Date()) as DateString, []);
  const [selectedWeekStart, setSelectedWeekStart] = useState<DateString>(() => weekStart(indiaDate(new Date()) as DateString));
  const previewMode = useMemo(() => isTestOnlyPreviewAllowed(), []);
  const online = useOnlineStatus();
  const [simulatedState, setSimulatedState] = useState<ReadStatus | null>(null);
  const [retryCounter, setRetryCounter] = useState(0);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveLoading, setLiveLoading] = useState<boolean>(!previewMode);

  const summary = useDashboardSummary(!previewMode);
  const [dataset, setDataset] = useState<AdminDataset>(EMPTY_DATASET);

  useEffect(() => {
    if (typeof __ADMIN_BUILD_PROD__ !== 'undefined' && __ADMIN_BUILD_PROD__) return undefined;
    if (!previewMode) return undefined;
    let active = true;
    void import('./testOnlyPreview').then((mod) => {
      if (active) setDataset(mod.buildTestOnlyDataset(today));
    });
    return () => { active = false; };
  }, [previewMode, today]);

  useEffect(() => {
    if (previewMode || !online) return undefined;
    const client = getSupabaseClient();
    if (!client) return undefined;
    let active = true;
    setLiveLoading(true);

    void (async () => {
      try {
        const weekEnd = addDays(selectedWeekStart, 6);
        const [
          centersResult,
          batchesResult,
          devoteesRpc,
          staffMembersResult,
          staffProfilesResult,
          rulesResult,
          cardsResult,
          inactiveRpc,
          auditRpc,
          announcementsRpc,
          centerScoresRpc,
          runtimeConfigRpc,
          todayCardsResult,
        ] = await Promise.all([
          client.from('centers').select('id,name').order('name'),
          client.from('batches').select('id,center_id,name,exclude_from_averages').order('name'),
          client.rpc('get_staff_devotees', { p_search: null, p_status: null, p_center_id: null, p_batch_id: null, p_limit: 50, p_offset: 0 }),
          client.from('staff_members').select('user_id,role,center_id,totp_enrolled_at'),
          client.from('profiles').select('user_id,full_name,email,status,access_until'),
          client.from('score_rules').select('id,batch_id,effective_from,rules').order('effective_from', { ascending: false }),
          client.from('cards').select('id,user_id,card_date,is_complete,score,entry,last_saved_at').gte('card_date', selectedWeekStart).lte('card_date', weekEnd).limit(5000),
          client.rpc('get_staff_inactive_devotees', { p_center_id: null, p_limit: 200, p_offset: 0 }),
          client.rpc('get_staff_audit_log', { p_limit: 100, p_offset: 0 }),
          client.rpc('get_staff_announcements', { p_limit: 50, p_offset: 0 }),
          client.rpc('get_center_scores', { p_week_start: selectedWeekStart }),
          client.rpc('get_app_runtime_config'),
          client.from('cards').select('user_id').eq('card_date', today).limit(5000),
        ]);

        if (!active) return;

        const fatalError = centersResult.error ?? batchesResult.error ?? devoteesRpc.error;
        if (fatalError) {
          setLiveError(formatStaffError(fatalError.message, 'Unable to load dashboard data.'));
          setLiveLoading(false);
          return;
        }

        const centers = ((centersResult.data ?? []) as Array<{ id: string; name: string }>).map((c) => ({ id: c.id, name: c.name }));
        const batches = ((batchesResult.data ?? []) as Array<{ id: string; center_id: string; name: string; exclude_from_averages: boolean }>).map((b) => ({
          id: b.id,
          centerId: b.center_id,
          name: b.name,
          excludeFromAverages: b.exclude_from_averages === true,
        }));
        const centerMap = new Map(centers.map((c) => [c.id, c.name]));
        const batchMap = new Map(batches.map((b) => [b.id, b]));

        const cardsByUser: Record<string, DevoteeCardRecord[]> = {};
        const datesByUser = new Map<string, DateString[]>();
        const pctsByUser = new Map<string, number[]>();
        for (const card of (cardsResult.data ?? []) as Array<{ id: string; user_id: string; card_date: string; is_complete: boolean; score: unknown; entry?: unknown; last_saved_at?: string | null }>) {
          const score = card.score && typeof card.score === 'object' ? (card.score as Record<string, unknown>) : {};
          const dims = score.dimensions && typeof score.dimensions === 'object' ? (score.dimensions as Record<string, unknown>) : score;
          const rawPct = score.percentage;
          const percentage = typeof rawPct === 'number' && Number.isFinite(rawPct) ? rawPct : null;
          const readDim = (k: string) =>
            typeof dims[k] === 'number' && Number.isFinite(dims[k] as number)
              ? (dims[k] as number)
              : typeof score[k] === 'number' && Number.isFinite(score[k] as number)
                ? (score[k] as number)
                : null;
          const record: DevoteeCardRecord = {
            id: card.id,
            cardDate: card.card_date as DateString,
            complete: card.is_complete === true,
            scoreBlocked: score.blocked === true || percentage === null,
            testOnly: score.test_only === true,
            provisional: score.test_only === true || score.provisional === true,
            percentage,
            earned: typeof score.earned === 'number' && Number.isFinite(score.earned) ? score.earned : null,
            maximum: typeof score.maximum === 'number' && Number.isFinite(score.maximum) ? score.maximum : null,
            dimensions: {
              soul: readDim('soul'),
              body: readDim('body'),
              seva: readDim('seva'),
              reading: readDim('reading'),
              hearing: readDim('hearing'),
            },
            entry: card.entry && typeof card.entry === 'object' && !Array.isArray(card.entry) ? (card.entry as Record<string, unknown>) : null,
            lastSavedAt: typeof card.last_saved_at === 'string' ? card.last_saved_at : null,
            unlocked: false,
          };
          (cardsByUser[card.user_id] ??= []).push(record);
          const dateList = datesByUser.get(card.user_id) ?? [];
          dateList.push(card.card_date as DateString);
          datesByUser.set(card.user_id, dateList);
          if (card.is_complete && percentage !== null) {
            const pctList = pctsByUser.get(card.user_id) ?? [];
            pctList.push(percentage);
            pctsByUser.set(card.user_id, pctList);
          }
        }

        const devoteesPayload = (devoteesRpc.data && typeof devoteesRpc.data === 'object' ? devoteesRpc.data : {}) as {
          rows?: Array<Record<string, unknown>>;
        };
        const devotees: AdminDevoteeRow[] = (devoteesPayload.rows ?? []).map((raw) => {
          const mapped = mapDevoteeRow(raw, today);
          const weekDates = datesByUser.get(mapped.userId);
          const userPcts = pctsByUser.get(mapped.userId);
          const avgPct = userPcts && userPcts.length ? userPcts.reduce((s, v) => s + v, 0) / userPcts.length : mapped.percentage;
          return {
            ...mapped,
            filledDates: weekDates ?? mapped.filledDates,
            percentage: avgPct,
          };
        });

        const profileMap = new Map(
          ((staffProfilesResult.data ?? []) as Array<{ user_id: string; full_name: string; email: string; status: AccountStatus; access_until: string | null }>).map((p) => [
            p.user_id,
            p,
          ]),
        );
        const staff: StaffMemberRow[] = ((staffMembersResult.data ?? []) as Array<{
          user_id: string;
          role: 'in_charge' | 'admin';
          center_id: string | null;
          totp_enrolled_at: string | null;
        }>).map((s) => {
          const p = profileMap.get(s.user_id);
          return {
            userId: s.user_id,
            fullName: p?.full_name ?? 'Staff member',
            email: p?.email ?? '—',
            role: s.role,
            centerId: s.center_id,
            centerName: s.center_id ? (centerMap.get(s.center_id) ?? s.center_id) : 'All centers',
            totpEnrolled: Boolean(s.totp_enrolled_at),
            status: p?.status ?? 'active',
            accessUntil: (p?.access_until ?? null) as DateString | null,
          };
        });

        const scoringRules: ScoringRuleRow[] = ((rulesResult.data ?? []) as Array<{
          id: string;
          batch_id: string;
          effective_from: string;
          rules: Record<string, unknown> | null;
        }>).map((r) => {
          const batch = batchMap.get(r.batch_id);
          const req = Array.isArray(r.rules?.required_fields) ? (r.rules?.required_fields as string[]) : [];
          const isTestOnly = r.rules?.test_only === true;
          return {
            id: r.id,
            batchId: r.batch_id,
            batchName: batch?.name ?? r.batch_id,
            effectiveFrom: r.effective_from as DateString,
            requiredFields: req,
            isTestOnly,
            blockedReason: isTestOnly ? 'Provisional scores: official chart pending' : 'Active chart',
          };
        });

        const inactivePayload = (inactiveRpc.data && typeof inactiveRpc.data === 'object' ? inactiveRpc.data : {}) as {
          rows?: Array<Record<string, unknown>>;
        };
        const inactiveRows: InactiveDevoteeRow[] = (inactivePayload.rows ?? []).map((row) => ({
          userId: String(row.user_id ?? ''),
          displayName: String(row.full_name ?? ''),
          email: String(row.email ?? ''),
          centerId: typeof row.center_id === 'string' ? row.center_id : null,
          centerName: typeof row.center_name === 'string' ? row.center_name : '—',
          batchId: typeof row.batch_id === 'string' ? row.batch_id : null,
          batchName: typeof row.batch_name === 'string' ? row.batch_name : '—',
          joinedOn: (typeof row.joined_on === 'string' && row.joined_on ? row.joined_on : today) as DateString,
          lastEntryDate: (typeof row.last_entry_date === 'string' && row.last_entry_date ? row.last_entry_date : null) as DateString | null,
          lastSeenAt: typeof row.last_seen_at === 'string' ? row.last_seen_at : null,
        }));

        const auditPayload = (auditRpc.data && typeof auditRpc.data === 'object' ? auditRpc.data : {}) as {
          rows?: Array<Record<string, unknown>>;
        };
        const auditLog: AuditLogRow[] = (auditPayload.rows ?? []).map((row) => ({
          id: String(row.id ?? ''),
          createdAt: String(row.created_at ?? ''),
          actorLabel: typeof row.actor_email === 'string' && row.actor_email ? row.actor_email : String(row.actor_id ?? 'system'),
          action: String(row.action ?? ''),
          targetLabel: typeof row.target_email === 'string' && row.target_email ? row.target_email : String(row.target_user_id ?? '—'),
          detailSummary: row.detail && typeof row.detail === 'object' ? JSON.stringify(row.detail) : String(row.detail ?? ''),
        }));

        const annPayload = (announcementsRpc.data && typeof announcementsRpc.data === 'object' ? announcementsRpc.data : {}) as {
          rows?: Array<Record<string, unknown>>;
        };
        const announcements: AdminAnnouncementRow[] = (annPayload.rows ?? []).map((row) => {
          const cid = typeof row.center_id === 'string' ? row.center_id : null;
          const bid = typeof row.batch_id === 'string' ? row.batch_id : null;
          const cName = cid ? (centerMap.get(cid) ?? cid) : null;
          const bName = bid ? (batchMap.get(bid)?.name ?? bid) : null;
          const audienceLabel = bName ? `Batch: ${bName}` : cName ? `Center: ${cName}` : 'All active devotees';
          return {
            id: String(row.id ?? ''),
            audienceLabel,
            centerId: cid,
            batchId: bid,
            title: String(row.title ?? ''),
            body: String(row.body ?? ''),
            linkUrl: typeof row.link_url === 'string' && row.link_url ? row.link_url : null,
            publishAt: String(row.publish_at ?? ''),
            deletedAt: typeof row.deleted_at === 'string' ? row.deleted_at : null,
            stats: {
              sent: Number(row.sent_count ?? row.sent ?? 0),
              reached: Number(row.reached_count ?? row.reached ?? 0),
              failed: Number(row.failed_count ?? row.failed ?? 0),
              seen: Number(row.seen_count ?? row.seen ?? 0),
              acknowledged: Number(row.acked_count ?? row.acknowledged_count ?? row.acknowledged ?? 0),
            },
          };
        });

        const centerStats: CenterStatRow[] = ((centerScoresRpc.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
          centerId: String(row.center_id ?? ''),
          centerName: String(row.center_name ?? ''),
          weekStart: String(row.week_start ?? selectedWeekStart) as DateString,
          eligibleCount: Number(row.eligible_count ?? 0),
          averagePercentage: row.average_percentage === null || row.average_percentage === undefined ? null : Number(row.average_percentage),
          filledCount: Number(row.filled_count ?? 0),
          computedAt: typeof row.computed_at === 'string' ? row.computed_at : null,
        }));

        const runtimeConfig = mapRuntimeConfig(
          runtimeConfigRpc.data && typeof runtimeConfigRpc.data === 'object' ? (runtimeConfigRpc.data as Record<string, unknown>) : null,
        );
        const todayFilledUserIds = Array.from(
          new Set(
            ((todayCardsResult.data ?? []) as Array<{ user_id?: unknown }>)
              .map((row) => (typeof row.user_id === 'string' ? row.user_id : ''))
              .filter(Boolean),
          ),
        );

        setDataset((current) => ({
          ...current,
          centers,
          batches,
          devotees,
          cardsByUser,
          staff,
          scoringRules,
          auditLog,
          announcements,
          centerStats,
          inactiveRows,
          todayFilledUserIds,
          runtimeConfig,
        }));
        setLiveError(null);
      } catch (cause) {
        if (active) setLiveError(formatStaffError(cause, 'Unable to load dashboard data.'));
      } finally {
        if (active) setLiveLoading(false);
      }
    })();

    return () => { active = false; };
  }, [online, previewMode, retryCounter, selectedWeekStart, today]);

  const centerScore = useCenterScore(dataset.devotees, selectedWeekStart);
  const inactive = useInactiveDevotees(dataset.devotees, today);

  const baseStatus: ReadStatus = useMemo(() => {
    if (!online) return 'offline';
    if (previewMode && simulatedState) return simulatedState;
    if (previewMode) return 'ready';
    if (liveError) return 'error';
    if (summary.status === 'error' || summary.status === 'offline' || summary.status === 'empty') return summary.status;
    if (liveLoading || summary.status === 'loading') return 'loading';
    return 'ready';
  }, [online, previewMode, simulatedState, liveError, summary.status, liveLoading]);

  const readError = baseStatus === 'error'
    ? liveError ?? summary.error ?? (previewMode ? 'Simulated read error in preview.' : 'Unable to load dashboard data.')
    : null;

  const lockedReason = previewMode ? undefined : summary.lockedReason;

  const retry = useCallback(() => {
    setRetryCounter((c) => c + 1);
    summary.retry();
    if (previewMode && simulatedState === 'error') {
      setSimulatedState('ready');
    }
  }, [previewMode, simulatedState, summary]);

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

// ============================================================================
// Live Staff RPC helpers (called via hooks/actions, never directly from UI)
// ============================================================================

export async function fetchStaffDevoteesPageRpc(params: {
  search?: string;
  status?: string;
  centerId?: string;
  batchId?: string;
  limit?: number;
  offset?: number;
  today: DateString;
}): Promise<{ total: number; rows: AdminDevoteeRow[] }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('get_staff_devotees', {
    p_search: params.search?.trim() || null,
    p_status: params.status && params.status !== 'all' ? params.status : null,
    p_center_id: params.centerId && params.centerId !== 'all' ? params.centerId : null,
    p_batch_id: params.batchId && params.batchId !== 'all' ? params.batchId : null,
    p_limit: params.limit ?? 50,
    p_offset: params.offset ?? 0,
  });
  if (res.error) throw new Error(formatStaffError(res.error.message, 'Unable to load devotees.'));
  const payload = (res.data && typeof res.data === 'object' ? res.data : {}) as {
    total?: number;
    rows?: Array<Record<string, unknown>>;
  };
  return {
    total: Number(payload.total ?? 0),
    rows: (payload.rows ?? []).map((r) => mapDevoteeRow(r, params.today)),
  };
}

export async function fetchDevoteeDetailRpc(userId: string, today: DateString): Promise<DevoteeDetailPayload> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('get_staff_devotee_detail', { p_user_id: userId });
  if (res.error || !res.data || typeof res.data !== 'object') {
    throw new Error(formatStaffError(res.error?.message ?? 'Unable to load devotee profile.', 'Unable to load devotee profile.'));
  }
  const data = res.data as Record<string, unknown>;
  const profileRaw = (data.profile && typeof data.profile === 'object' ? data.profile : {}) as Record<string, unknown>;
  const devotee = mapDevoteeRow(profileRaw, today);

  const assignments: DevoteeAssignmentRecord[] = (Array.isArray(data.assignments) ? data.assignments : []).map((raw: Record<string, unknown>) => ({
    id: String(raw.id ?? ''),
    fromDate: String(raw.from_date ?? '') as DateString,
    toDate: typeof raw.to_date === 'string' && raw.to_date ? (raw.to_date as DateString) : null,
    centerId: String(raw.center_id ?? ''),
    centerName: String(raw.center_name ?? raw.center_id ?? ''),
    batchId: String(raw.batch_id ?? ''),
    batchName: String(raw.batch_name ?? raw.batch_id ?? ''),
  }));

  const consents: DevoteeConsentRecord[] = (Array.isArray(data.consents) ? data.consents : []).map((raw: Record<string, unknown>) => ({
    kind: String(raw.kind ?? ''),
    version: String(raw.version ?? ''),
    granted: raw.granted !== false,
    confirmedAt: typeof raw.confirmed_at === 'string' ? raw.confirmed_at : null,
    createdAt: String(raw.created_at ?? ''),
  }));

  const cards: DevoteeCardRecord[] = (Array.isArray(data.recent_cards) ? data.recent_cards : []).map((raw: Record<string, unknown>) => {
    const score = raw.score && typeof raw.score === 'object' ? (raw.score as Record<string, unknown>) : {};
    const dims = score.dimensions && typeof score.dimensions === 'object' ? (score.dimensions as Record<string, unknown>) : score;
    const pct = typeof score.percentage === 'number' && Number.isFinite(score.percentage) ? score.percentage : null;
    const readDim = (k: string) =>
      typeof dims[k] === 'number' && Number.isFinite(dims[k] as number)
        ? (dims[k] as number)
        : typeof score[k] === 'number' && Number.isFinite(score[k] as number)
          ? (score[k] as number)
          : null;
    return {
      id: String(raw.id ?? ''),
      cardDate: String(raw.card_date ?? '') as DateString,
      complete: raw.is_complete === true,
      scoreBlocked: score.blocked === true || pct === null,
      testOnly: score.test_only === true,
      provisional: score.test_only === true || score.provisional === true,
      percentage: pct,
      earned: typeof score.earned === 'number' && Number.isFinite(score.earned) ? score.earned : null,
      maximum: typeof score.maximum === 'number' && Number.isFinite(score.maximum) ? score.maximum : null,
      dimensions: {
        soul: readDim('soul'),
        body: readDim('body'),
        seva: readDim('seva'),
        reading: readDim('reading'),
        hearing: readDim('hearing'),
      },
      entry: raw.entry && typeof raw.entry === 'object' && !Array.isArray(raw.entry) ? (raw.entry as Record<string, unknown>) : null,
      lastSavedAt: typeof raw.last_saved_at === 'string' ? raw.last_saved_at : null,
      unlocked: raw.unlocked === true,
    };
  });

  const unlockedDates = (Array.isArray(data.unlocked_dates) ? data.unlocked_dates : []).map((raw: Record<string, unknown>) => ({
    cardDate: String(raw.card_date ?? '') as DateString,
    reason: String(raw.reason ?? ''),
    createdAt: String(raw.created_at ?? ''),
  }));

  const loginEvents: LoginEventRecord[] = (Array.isArray(data.login_events) ? data.login_events : []).map((raw: Record<string, unknown>) => ({
    id: String(raw.id ?? ''),
    provider: String(raw.provider ?? 'email'),
    createdAt: String(raw.created_at ?? ''),
  }));

  return { devotee, assignments, consents, cards, unlockedDates, loginEvents };
}

export async function staffInviteRpc(input: {
  email: string;
  centerId: string;
  batchId: string;
  role: 'devotee' | 'in_charge' | 'admin';
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('staff_actions', {
    p_action: 'invite',
    p_target_user_id: null,
    p_payload: {
      email: input.email.trim().toLowerCase(),
      center_id: input.centerId,
      batch_id: input.batchId,
      invite_role: input.role,
    },
  });
  if (res.error) throw new Error(formatStaffError(res.error.message, 'Unable to send invite.'));
}

export type BulkInviteServerRow = Readonly<{
  row: number;
  email: string;
  valid: boolean;
  applied: boolean;
  activated?: boolean;
  error?: string | null;
}>;

export async function staffBulkInviteRpc(
  rows: Array<{ email: string; center_id?: string | null; batch_id?: string | null; center_name?: string; batch_name?: string; invite_role?: string }>,
  dryRun: boolean,
): Promise<{ total: number; validCount: number; invalidCount: number; appliedCount: number; results: BulkInviteServerRow[] }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('staff_bulk_invite', {
    p_rows: rows,
    p_dry_run: dryRun,
  });
  if (res.error || !res.data || typeof res.data !== 'object') {
    throw new Error(formatStaffError(res.error?.message ?? 'Bulk invite failed.', 'Bulk invite failed.'));
  }
  const data = res.data as Record<string, unknown>;
  return {
    total: Number(data.total ?? 0),
    validCount: Number(data.valid_count ?? 0),
    invalidCount: Number(data.invalid_count ?? 0),
    appliedCount: Number(data.applied_count ?? 0),
    results: Array.isArray(data.results) ? (data.results as BulkInviteServerRow[]) : [],
  };
}

export async function staffActionRpc(
  action: 'approve' | 'suspend' | 'access_until' | 'move' | 'unlock_date',
  targetUserId: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('staff_actions', {
    p_action: action,
    p_target_user_id: targetUserId,
    p_payload: payload,
  });
  if (res.error) throw new Error(formatStaffError(res.error.message, `Unable to complete ${action}.`));
}

export async function staffReactivateRpc(userId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('staff_reactivate', { p_user_id: userId });
  if (res.error) throw new Error(formatStaffError(res.error.message, 'Unable to reactivate account.'));
}

export async function confirmGuardianRpc(userId: string, guardianName: string, guardianContact: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('confirm_guardian', {
    p_user_id: userId,
    p_name: guardianName.trim(),
    p_contact: guardianContact.trim(),
  });
  if (res.error) throw new Error(formatStaffError(res.error.message, 'Unable to confirm guardian consent.'));
}

export async function refreshCenterStatsRpc(weekStartDate: DateString): Promise<CenterStatRow[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const refreshRes = await client.rpc('refresh_center_stats', { p_week_start: weekStartDate });
  if (refreshRes.error) throw new Error(formatStaffError(refreshRes.error.message, 'Unable to refresh center stats.'));
  const scoresRes = await client.rpc('get_center_scores', { p_week_start: weekStartDate });
  if (scoresRes.error) throw new Error(formatStaffError(scoresRes.error.message, 'Unable to load center scores.'));
  return ((scoresRes.data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    centerId: String(row.center_id ?? ''),
    centerName: String(row.center_name ?? ''),
    weekStart: String(row.week_start ?? weekStartDate) as DateString,
    eligibleCount: Number(row.eligible_count ?? 0),
    averagePercentage: row.average_percentage === null || row.average_percentage === undefined ? null : Number(row.average_percentage),
    filledCount: Number(row.filled_count ?? 0),
    computedAt: typeof row.computed_at === 'string' ? row.computed_at : null,
  }));
}

export async function adminCreateCenterOrBatchRpc(input: {
  kind: 'center' | 'batch';
  name: string;
  centerId?: string | null;
  excludeFromAverages?: boolean;
}): Promise<{ id: string; centerId: string | null; batchId: string | null; name: string }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('admin_create_center_or_batch', {
    p_kind: input.kind,
    p_name: input.name.trim(),
    p_center_id: input.centerId ?? null,
    p_exclude_from_averages: Boolean(input.excludeFromAverages),
  });
  if (res.error || !res.data || typeof res.data !== 'object') {
    throw new Error(formatStaffError(res.error?.message ?? 'Unable to create center or batch.', 'Unable to create center or batch.'));
  }
  const data = res.data as Record<string, unknown>;
  return {
    id: String(data.id ?? ''),
    centerId: typeof data.center_id === 'string' ? data.center_id : null,
    batchId: typeof data.batch_id === 'string' ? data.batch_id : null,
    name: String(data.name ?? input.name.trim()),
  };
}

export type RpcClientLike = {
  rpc: (fn: string, params?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
};

export function validateOrgRenameName(rawName: string): string {
  const trimmed = rawName.trim();
  if (trimmed.length < 2 || trimmed.length > 80) {
    throw new Error('Name must be between 2 and 80 characters.');
  }
  return trimmed;
}

export async function adminRenameCenterWithClient(
  client: RpcClientLike,
  centerId: string,
  name: string,
): Promise<void> {
  const safeName = validateOrgRenameName(name);
  const res = await client.rpc('admin_rename_center', {
    p_center_id: centerId,
    p_name: safeName,
  });
  if (res.error) throw new Error(formatStaffError(res.error.message, 'Unable to rename center.'));
}

export async function adminRenameBatchWithClient(
  client: RpcClientLike,
  batchId: string,
  name: string,
): Promise<void> {
  const safeName = validateOrgRenameName(name);
  const res = await client.rpc('admin_rename_batch', {
    p_batch_id: batchId,
    p_name: safeName,
  });
  if (res.error) throw new Error(formatStaffError(res.error.message, 'Unable to rename batch.'));
}

export async function adminRenameCenterRpc(centerId: string, name: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  await adminRenameCenterWithClient(client as unknown as RpcClientLike, centerId, name);
}

export async function adminRenameBatchRpc(batchId: string, name: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  await adminRenameBatchWithClient(client as unknown as RpcClientLike, batchId, name);
}

export type EdgeFunctionsClientLike = {
  functions: {
    invoke: (
      fn: string,
      options: { body: Record<string, unknown> },
    ) => Promise<{ data: unknown; error: { message: string } | null }>;
  };
};

export type CreateAccountInput = Readonly<{
  email: string;
  centerId: string;
  batchId: string;
  role?: 'devotee' | 'in_charge' | 'admin';
}>;

export type CreateAccountResult = Readonly<{
  ok: true;
  userId: string;
  email: string;
  temporaryPassword: string;
  mustChangePassword: boolean;
}>;

export type ResetTempPasswordResult = Readonly<{
  ok: true;
  userId: string;
  email: string;
  temporaryPassword: string;
}>;

function extractFunctionPayloadError(data: unknown, error: { message: string } | null, fallback: string): string | null {
  if (data && typeof data === 'object') {
    const rec = data as Record<string, unknown>;
    if (typeof rec.error === 'string' && rec.error.trim()) {
      return formatStaffError(rec.error, fallback);
    }
    if (typeof rec.message === 'string' && rec.ok === false && rec.message.trim()) {
      return formatStaffError(rec.message, fallback);
    }
  }
  if (error) {
    return formatStaffError(error.message, fallback);
  }
  return null;
}

export async function createAccountWithClient(
  client: EdgeFunctionsClientLike,
  input: CreateAccountInput,
): Promise<CreateAccountResult> {
  const email = input.email.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid email address.');
  }
  if (!input.centerId || !input.batchId) {
    throw new Error('Choose both a center and a batch.');
  }
  const role = input.role ?? 'devotee';
  const res = await client.functions.invoke('create-account', {
    body: {
      action: 'create',
      email,
      centerId: input.centerId,
      batchId: input.batchId,
      role,
    },
  });
  const errMsg = extractFunctionPayloadError(res.data, res.error, 'Unable to create devotee account.');
  if (errMsg) throw new Error(errMsg);

  const payload = (res.data && typeof res.data === 'object' ? res.data : {}) as Record<string, unknown>;
  const temporaryPassword = typeof payload.temporaryPassword === 'string' ? payload.temporaryPassword : '';
  if (!temporaryPassword) {
    throw new Error('Account creation did not return a temporary password.');
  }
  return {
    ok: true,
    userId: String(payload.userId ?? ''),
    email: typeof payload.email === 'string' && payload.email ? payload.email : email,
    temporaryPassword,
    mustChangePassword: payload.mustChangePassword !== false,
  };
}

export async function createAccountWithFunction(input: CreateAccountInput): Promise<CreateAccountResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  return createAccountWithClient(client as unknown as EdgeFunctionsClientLike, input);
}

export async function resetTempPasswordWithClient(
  client: EdgeFunctionsClientLike,
  userId: string,
): Promise<ResetTempPasswordResult> {
  const trimmedId = userId.trim();
  if (!trimmedId) {
    throw new Error('Select a devotee account first.');
  }
  const res = await client.functions.invoke('create-account', {
    body: {
      action: 'reset_password',
      userId: trimmedId,
    },
  });
  const errMsg = extractFunctionPayloadError(res.data, res.error, 'Unable to reset temporary password.');
  if (errMsg) throw new Error(errMsg);

  const payload = (res.data && typeof res.data === 'object' ? res.data : {}) as Record<string, unknown>;
  const temporaryPassword = typeof payload.temporaryPassword === 'string' ? payload.temporaryPassword : '';
  if (!temporaryPassword) {
    throw new Error('Password reset did not return a temporary password.');
  }
  return {
    ok: true,
    userId: String(payload.userId ?? trimmedId),
    email: typeof payload.email === 'string' ? payload.email : '',
    temporaryPassword,
  };
}

export async function resetTempPasswordWithFunction(userId: string): Promise<ResetTempPasswordResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  return resetTempPasswordWithClient(client as unknown as EdgeFunctionsClientLike, userId);
}

export async function adminSetAppConfigRpc(input: Partial<AppRuntimeConfig>): Promise<AppRuntimeConfig> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('admin_set_app_config', {
    p_min_android_version: input.minAndroidVersion ?? null,
    p_min_android_code: input.minAndroidCode ?? null,
    p_apk_download_url: input.apkDownloadUrl ?? null,
    p_maintenance_message: input.maintenanceMessage ?? null,
    p_pause_reminders: input.pauseReminders ?? null,
    p_pause_announcements: input.pauseAnnouncements ?? null,
    p_pause_signup: input.pauseSignup ?? null,
  });
  if (res.error) throw new Error(formatStaffError(res.error.message, 'Unable to update app settings.'));
  return mapRuntimeConfig(res.data && typeof res.data === 'object' ? (res.data as Record<string, unknown>) : null);
}

export type RescorePreviewResult = Readonly<{
  batchId: string;
  fromDate: DateString;
  toDate: DateString;
  totalCards: number;
  changedCount: number;
  sample: unknown[];
}>;

export type RescoreApplyResult = Readonly<{
  runId: string;
  batchId: string;
  fromDate: DateString;
  toDate: DateString;
  affectedCount: number;
  status: string;
}>;

export async function previewRescoreRpc(batchId: string, fromDate: DateString, toDate?: DateString | null): Promise<RescorePreviewResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('preview_rescore', {
    p_batch_id: batchId,
    p_from_date: fromDate,
    p_to_date: toDate || null,
  });
  if (res.error || !res.data || typeof res.data !== 'object') {
    throw new Error(formatStaffError(res.error?.message ?? 'Unable to preview re-score.', 'Unable to preview re-score.'));
  }
  const d = res.data as Record<string, unknown>;
  return {
    batchId: String(d.batch_id ?? batchId),
    fromDate: String(d.from_date ?? fromDate) as DateString,
    toDate: String(d.to_date ?? toDate ?? fromDate) as DateString,
    totalCards: Number(d.total_cards ?? 0),
    changedCount: Number(d.changed_count ?? 0),
    sample: Array.isArray(d.sample) ? d.sample : [],
  };
}

export async function applyRescoreRpc(batchId: string, fromDate: DateString, toDate?: DateString | null): Promise<RescoreApplyResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('apply_rescore', {
    p_batch_id: batchId,
    p_from_date: fromDate,
    p_to_date: toDate || null,
  });
  if (res.error || !res.data || typeof res.data !== 'object') {
    throw new Error(formatStaffError(res.error?.message ?? 'Unable to apply re-score.', 'Unable to apply re-score.'));
  }
  const d = res.data as Record<string, unknown>;
  return {
    runId: String(d.run_id ?? ''),
    batchId: String(d.batch_id ?? batchId),
    fromDate: String(d.from_date ?? fromDate) as DateString,
    toDate: String(d.to_date ?? toDate ?? fromDate) as DateString,
    affectedCount: Number(d.affected_count ?? 0),
    status: String(d.status ?? 'applied'),
  };
}

export async function rollbackRescoreRpc(runId: string): Promise<{ runId: string; restoredCount: number; status: string }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('rollback_rescore', { p_run_id: runId });
  if (res.error || !res.data || typeof res.data !== 'object') {
    throw new Error(formatStaffError(res.error?.message ?? 'Unable to roll back re-score.', 'Unable to roll back re-score.'));
  }
  const d = res.data as Record<string, unknown>;
  return {
    runId: String(d.run_id ?? runId),
    restoredCount: Number(d.restored_count ?? 0),
    status: String(d.status ?? 'rolled_back'),
  };
}

export type AnnouncementPublishInput = {
  title: string;
  body: string;
  centerId: string | null;
  batchId: string | null;
  publishIso: string;
  linkUrl?: string | null;
};

export type AnnouncementPublishResult = {
  postId: string;
  stats: DeliveryStats;
  pushNote: string;
};

export async function publishAnnouncementRpc(input: AnnouncementPublishInput): Promise<AnnouncementPublishResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const bodyError = findDisallowedBodyLinks(input.body);
  if (bodyError) throw new Error(bodyError);
  const safeLink = input.linkUrl ? validateHttpsLink(input.linkUrl) : null;

  const created = await client.rpc('create_announcement', {
    p_title: input.title.trim(),
    p_body: input.body.trim(),
    p_center_id: input.centerId,
    p_batch_id: input.batchId,
    p_publish_at: input.publishIso,
    p_link_url: safeLink,
  });
  if (created.error || typeof created.data !== 'string') {
    throw new Error(formatStaffError(created.error?.message ?? 'announcement_create_failed', 'Unable to publish announcement.'));
  }
  const postId = created.data;
  let pushNote = 'Announcement published to feed.';
  try {
    const push = await client.functions.invoke('send-push', { body: { postId } });
    if (!push.error) {
      pushNote = 'Announcement published to feed.';
    }
  } catch {
    // v1 announcements do not require FCM push delivery to succeed.
  }
  const stats: DeliveryStats = {
    sent: 0,
    reached: 0,
    failed: 0,
    seen: 0,
    acknowledged: 0,
  };
  return { postId, stats, pushNote };
}

export async function deleteAnnouncementRpc(postId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('AUTH_NOT_CONFIGURED');
  const res = await client.rpc('staff_delete_announcement', { p_post_id: postId });
  if (res.error) throw new Error(formatStaffError(res.error.message, 'Unable to delete announcement.'));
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
        setError('Offline: change cannot be sent while disconnected.');
        return false;
      }
      if (previewMode) {
        onApplyPreview(input);
        setState('saved');
        return true;
      }
      if (!onApplyLive) {
        setState('failed');
        setError('Action unavailable in this mode.');
        return false;
      }
      try {
        const saved = await onApplyLive(input);
        if (!saved) {
          setState('failed');
          setError('The server did not confirm this action.');
          return false;
        }
      } catch (cause) {
        setState('failed');
        setError(formatStaffError(cause, 'Unable to complete staff action.'));
        return false;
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
