import {
  CURRENT_CARD_SCHEMA_VERSION,
  type CachedPost,
  type DateString,
} from '@sadhana/shared';
import { PersistentOfflineQueue, type QueueItem, type QueueStorage } from '../data/offlineQueue';

export type DayRestMode = 'blank' | 'none' | 'minutes';

export type DailyCardForm = {
  sleep: string;
  wake: string;
  day_rest_mode: DayRestMode;
  day_rest_minutes: number | null;
  chanting: number | null;
  reading: number | null;
  sp_lecture: number | null;
  sm_lecture: number | null;
  gs_ns_class: number | null;
  brahmachari_class: number | null;
  seva: number | null;
  preaching: number | null;
  sloka: number | null;
  mangal_aarti: boolean;
  narasimha_aarti: boolean;
  tulasi_aarti: boolean;
  guru_puja: boolean;
  morning_class: boolean;
  seva_note: string;
  mark_complete: boolean;
};

export type YesterdayRestSnapshot = Readonly<{
  sleep?: string | null;
  wake?: string | null;
  day_rest?: number | null;
}>;

export type QueuedCardPayload = {
  cardDate: DateString;
  entry: Record<string, unknown>;
  markComplete: boolean;
  clientVersion: number;
  savedAtIso: string;
};

export type SyncDraftStorage = Readonly<{
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}>;

export type StoredCardDraft = Readonly<{
  form: DailyCardForm;
  savedAtIso: string;
  migratedFromLegacy: boolean;
}>;

export const emptyDailyCardForm: DailyCardForm = {
  sleep: '',
  wake: '',
  day_rest_mode: 'blank',
  day_rest_minutes: null,
  chanting: null,
  reading: null,
  sp_lecture: null,
  sm_lecture: null,
  gs_ns_class: null,
  brahmachari_class: null,
  seva: null,
  preaching: null,
  sloka: null,
  mangal_aarti: false,
  narasimha_aarti: false,
  tulasi_aarti: false,
  guru_puja: false,
  morning_class: false,
  seva_note: '',
  mark_complete: false,
};

function wholeIntOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

/**
 * Serializes the mobile card form into the strict Release 1 payload accepted
 * by `save_sadhana_entry` (`schema_version = 2` and only `ALLOWED_CARD_KEYS`).
 */
export function toServerEntryPayload(form: DailyCardForm): Record<string, unknown> {
  const entry: Record<string, unknown> = {
    schema_version: CURRENT_CARD_SCHEMA_VERSION,
  };
  if (form.sleep) entry.sleep = form.sleep;
  if (form.wake) entry.wake = form.wake;
  if (form.day_rest_mode === 'none') {
    entry.day_rest = 0;
  } else if (form.day_rest_mode === 'minutes' && form.day_rest_minutes !== null) {
    entry.day_rest = form.day_rest_minutes;
  }
  if (form.chanting !== null) entry.chanting = form.chanting;
  if (form.reading !== null) entry.reading = form.reading;
  if (form.sp_lecture !== null) entry.sp_lecture = form.sp_lecture;
  if (form.sm_lecture !== null) entry.sm_lecture = form.sm_lecture;
  if (form.gs_ns_class !== null) entry.gs_ns_class = form.gs_ns_class;
  if (form.brahmachari_class !== null) entry.brahmachari_class = form.brahmachari_class;
  if (form.seva !== null) entry.seva = form.seva;
  if (form.preaching !== null) entry.preaching = form.preaching;
  if (form.sloka !== null) entry.sloka = form.sloka;
  if (form.mangal_aarti) entry.mangal_aarti = true;
  if (form.narasimha_aarti) entry.narasimha_aarti = true;
  if (form.tulasi_aarti) entry.tulasi_aarti = true;
  if (form.guru_puja) entry.guru_puja = true;
  if (form.morning_class) entry.morning_class = true;
  if (form.seva_note.trim()) entry.seva_note = form.seva_note.trim();
  return entry;
}

/**
 * Hydrates a Release 1 `DailyCardForm` from either a v2 server/queued entry
 * or a legacy v1 card (`hearing`, `morning_program`, `'done'`/`'not_yet'` sloka).
 */
export function fromServerEntryPayload(entry: Record<string, unknown>, markComplete = false): DailyCardForm {
  const dayRestRaw = wholeIntOrNull(entry.day_rest);
  let day_rest_mode: DayRestMode =
    entry.day_rest_mode === 'none' || entry.day_rest_mode === 'minutes' ? entry.day_rest_mode : 'blank';
  let day_rest_minutes: number | null = wholeIntOrNull(entry.day_rest_minutes);
  if (dayRestRaw === 0) {
    day_rest_mode = 'none';
    day_rest_minutes = 0;
  } else if (dayRestRaw !== null && dayRestRaw > 0) {
    day_rest_mode = 'minutes';
    day_rest_minutes = dayRestRaw;
  }

  const spLectureRaw = wholeIntOrNull(entry.sp_lecture);
  const legacyHearingRaw = wholeIntOrNull(entry.hearing);
  const sp_lecture = spLectureRaw !== null ? spLectureRaw : legacyHearingRaw;

  let sloka: number | null = wholeIntOrNull(entry.sloka);
  if (sloka === null && typeof entry.sloka === 'string') {
    if (entry.sloka === 'done') sloka = 1;
    else if (entry.sloka === 'not_yet') sloka = 0;
  }

  const hasExplicitMorningBool =
    typeof entry.mangal_aarti === 'boolean' ||
    typeof entry.narasimha_aarti === 'boolean' ||
    typeof entry.tulasi_aarti === 'boolean' ||
    typeof entry.guru_puja === 'boolean' ||
    typeof entry.morning_class === 'boolean';
  const legacyAttended = !hasExplicitMorningBool && entry.morning_program === 'attended';

  return {
    sleep: typeof entry.sleep === 'string' ? entry.sleep : '',
    wake: typeof entry.wake === 'string' ? entry.wake : '',
    day_rest_mode,
    day_rest_minutes,
    chanting: wholeIntOrNull(entry.chanting),
    reading: wholeIntOrNull(entry.reading),
    sp_lecture,
    sm_lecture: wholeIntOrNull(entry.sm_lecture),
    gs_ns_class: wholeIntOrNull(entry.gs_ns_class),
    brahmachari_class: wholeIntOrNull(entry.brahmachari_class),
    seva: wholeIntOrNull(entry.seva),
    preaching: wholeIntOrNull(entry.preaching),
    sloka,
    mangal_aarti: typeof entry.mangal_aarti === 'boolean' ? entry.mangal_aarti : legacyAttended,
    narasimha_aarti: typeof entry.narasimha_aarti === 'boolean' ? entry.narasimha_aarti : legacyAttended,
    tulasi_aarti: typeof entry.tulasi_aarti === 'boolean' ? entry.tulasi_aarti : legacyAttended,
    guru_puja: typeof entry.guru_puja === 'boolean' ? entry.guru_puja : legacyAttended,
    morning_class: typeof entry.morning_class === 'boolean' ? entry.morning_class : legacyAttended,
    seva_note: typeof entry.seva_note === 'string' ? entry.seva_note : '',
    mark_complete: typeof entry.mark_complete === 'boolean' ? entry.mark_complete : markComplete,
  };
}

/** Upgrades a legacy queued payload into a schema_version-2 entry without dropping fields. */
export function migrateQueuedEntryPayload(entry: Record<string, unknown>): Record<string, unknown> {
  return toServerEntryPayload(fromServerEntryPayload(entry));
}

/**
 * Copies ONLY sleep, wake, and day_rest from yesterday's rest snapshot so
 * other practice counts are never overwritten accidentally.
 */
export function copyYesterdayRestFields(
  prev: DailyCardForm,
  yesterdayRest: YesterdayRestSnapshot | null | undefined,
): DailyCardForm {
  if (!yesterdayRest) return prev;
  let day_rest_mode: DayRestMode = prev.day_rest_mode;
  let day_rest_minutes: number | null = prev.day_rest_minutes;
  if (yesterdayRest.day_rest === 0) {
    day_rest_mode = 'none';
    day_rest_minutes = 0;
  } else if (typeof yesterdayRest.day_rest === 'number' && Number.isInteger(yesterdayRest.day_rest) && yesterdayRest.day_rest > 0) {
    day_rest_mode = 'minutes';
    day_rest_minutes = yesterdayRest.day_rest;
  }
  return {
    ...prev,
    sleep: typeof yesterdayRest.sleep === 'string' && yesterdayRest.sleep ? yesterdayRest.sleep : prev.sleep,
    wake: typeof yesterdayRest.wake === 'string' && yesterdayRest.wake ? yesterdayRest.wake : prev.wake,
    day_rest_mode,
    day_rest_minutes,
  };
}

export const copyYesterdayRest = copyYesterdayRestFields;

const DEFAULT_DRAFT_STORAGE: SyncDraftStorage = {
  getItem: (key) => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {
      // Ignore quota errors cleanly.
    }
  },
};

function draftStorageKey(userId: string): string {
  return `sadhana.drafts.v1.${userId}`;
}

type PersistedDraftMap = {
  version: number;
  dates: Record<string, { savedAtIso?: string; schemaVersion?: number; form: Record<string, unknown> }>;
};

function readDraftMap(userId: string, storage: SyncDraftStorage): PersistedDraftMap {
  try {
    const raw = storage.getItem(draftStorageKey(userId));
    if (!raw) return { version: CURRENT_CARD_SCHEMA_VERSION, dates: {} };
    const parsed = JSON.parse(raw) as Partial<PersistedDraftMap>;
    if (!parsed || typeof parsed !== 'object' || !parsed.dates || typeof parsed.dates !== 'object') {
      return { version: CURRENT_CARD_SCHEMA_VERSION, dates: {} };
    }
    return { version: typeof parsed.version === 'number' ? parsed.version : 1, dates: parsed.dates };
  } catch {
    return { version: CURRENT_CARD_SCHEMA_VERSION, dates: {} };
  }
}

/** Auto-saves the user's local card draft per date on every edit. */
export function saveCardDraft(
  userId: string | null,
  cardDate: DateString,
  form: DailyCardForm,
  storage: SyncDraftStorage = DEFAULT_DRAFT_STORAGE,
): void {
  if (!userId) return;
  const map = readDraftMap(userId, storage);
  map.version = CURRENT_CARD_SCHEMA_VERSION;
  map.dates[cardDate] = {
    savedAtIso: new Date().toISOString(),
    schemaVersion: CURRENT_CARD_SCHEMA_VERSION,
    form: form as unknown as Record<string, unknown>,
  };
  storage.setItem(draftStorageKey(userId), JSON.stringify(map));
}

/** Reads a persisted per-user draft, safely migrating pre-Release-1 fields. */
export function readCardDraft(
  userId: string | null,
  cardDate: DateString,
  storage: SyncDraftStorage = DEFAULT_DRAFT_STORAGE,
): StoredCardDraft | null {
  if (!userId) return null;
  const map = readDraftMap(userId, storage);
  const record = map.dates[cardDate];
  if (!record || !record.form || typeof record.form !== 'object') return null;
  const migratedFromLegacy =
    (record.schemaVersion ?? map.version) < CURRENT_CARD_SCHEMA_VERSION ||
    'hearing' in record.form ||
    'morning_program' in record.form ||
    typeof record.form.sloka === 'string';
  return {
    form: fromServerEntryPayload(record.form),
    savedAtIso: typeof record.savedAtIso === 'string' ? record.savedAtIso : new Date().toISOString(),
    migratedFromLegacy,
  };
}

/** Removes a date's local draft after confirmed server save. */
export function clearCardDraft(
  userId: string | null,
  cardDate: DateString,
  storage: SyncDraftStorage = DEFAULT_DRAFT_STORAGE,
): void {
  if (!userId) return;
  const map = readDraftMap(userId, storage);
  if (!(cardDate in map.dates)) return;
  delete map.dates[cardDate];
  storage.setItem(draftStorageKey(userId), JSON.stringify(map));
}

const localQueueStorage: QueueStorage = {
  read: async (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  write: async (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Ignore quota errors cleanly.
    }
  },
};

export function cardOfflineQueue() {
  return new PersistentOfflineQueue<QueuedCardPayload>(localQueueStorage);
}

export async function readQueuedCardsForUser(userId: string | null): Promise<readonly QueueItem<QueuedCardPayload>[]> {
  if (!userId) return [];
  return cardOfflineQueue().forUser(userId);
}

export function readCachedAnnouncements(): readonly CachedPost[] {
  try {
    const raw = localStorage.getItem('sadhana.updates.v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { posts?: CachedPost[] };
    return Array.isArray(parsed.posts) ? parsed.posts : [];
  } catch {
    return [];
  }
}

export function formatEntrySummary(entry: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof entry.sleep === 'string' && entry.sleep) parts.push(`Sleep ${entry.sleep}`);
  if (typeof entry.wake === 'string' && entry.wake) parts.push(`Wake ${entry.wake}`);
  if (typeof entry.chanting === 'number') parts.push(`${entry.chanting} rounds`);
  if (typeof entry.reading === 'number') parts.push(`Read ${entry.reading}m`);
  const sp = typeof entry.sp_lecture === 'number' ? entry.sp_lecture : typeof entry.hearing === 'number' ? entry.hearing : 0;
  const sm = typeof entry.sm_lecture === 'number' ? entry.sm_lecture : 0;
  const gsns = typeof entry.gs_ns_class === 'number' ? entry.gs_ns_class : 0;
  const bc = typeof entry.brahmachari_class === 'number' ? entry.brahmachari_class : 0;
  const hearTotal = sp + sm + gsns + bc;
  if (hearTotal > 0) parts.push(`Hear ${hearTotal}m`);
  const morningCount = [
    entry.mangal_aarti,
    entry.narasimha_aarti,
    entry.tulasi_aarti,
    entry.guru_puja,
    entry.morning_class,
  ].filter((v) => v === true).length;
  if (morningCount > 0) parts.push(`Morning ${morningCount}/5`);
  else if (typeof entry.morning_program === 'string' && entry.morning_program) parts.push(`MP: ${entry.morning_program}`);
  if (typeof entry.sloka === 'number') parts.push(`Sloka ${entry.sloka}`);
  else if (typeof entry.sloka === 'string' && entry.sloka) parts.push(`Sloka: ${entry.sloka.replace('_', ' ')}`);
  if (typeof entry.day_rest === 'number') parts.push(entry.day_rest === 0 ? 'Day rest: none' : `Day rest ${entry.day_rest}m`);
  if (typeof entry.seva === 'number') parts.push(`Seva ${entry.seva}m`);
  if (typeof entry.preaching === 'number' && entry.preaching > 0) parts.push(`Preach ${entry.preaching}m`);
  return parts.length ? parts.join(' · ') : 'No fields filled yet';
}
