import type { CachedPost, DateString } from '@sadhana/shared';
import { PersistentOfflineQueue, type QueueItem, type QueueStorage } from '../data/offlineQueue';

export type MorningProgramChoice = '' | 'attended' | 'partial' | 'missed';
export type SlokaChoice = '' | 'done' | 'not_yet';
export type DayRestMode = 'blank' | 'none' | 'minutes';

export type DailyCardForm = {
  sleep: string;
  wake: string;
  chanting: number | null;
  reading: number | null;
  hearing: number | null;
  morning_program: MorningProgramChoice;
  sloka: SlokaChoice;
  day_rest_mode: DayRestMode;
  day_rest_minutes: number | null;
  seva: number | null;
  seva_note: string;
  mark_complete: boolean;
};

export type QueuedCardPayload = {
  cardDate: DateString;
  entry: Record<string, unknown>;
  markComplete: boolean;
  clientVersion: number;
  savedAtIso: string;
};

export const emptyDailyCardForm: DailyCardForm = {
  sleep: '',
  wake: '',
  chanting: null,
  reading: null,
  hearing: null,
  morning_program: '',
  sloka: '',
  day_rest_mode: 'blank',
  day_rest_minutes: null,
  seva: null,
  seva_note: '',
  mark_complete: false,
};

export function toServerEntryPayload(form: DailyCardForm): Record<string, unknown> {
  const entry: Record<string, unknown> = {};
  if (form.sleep) entry.sleep = form.sleep;
  if (form.wake) entry.wake = form.wake;
  if (form.chanting !== null) entry.chanting = form.chanting;
  if (form.reading !== null) entry.reading = form.reading;
  if (form.hearing !== null) entry.hearing = form.hearing;
  if (form.morning_program) entry.morning_program = form.morning_program;
  if (form.sloka) entry.sloka = form.sloka;
  if (form.day_rest_mode === 'none') {
    entry.day_rest = 0;
  } else if (form.day_rest_mode === 'minutes' && form.day_rest_minutes !== null) {
    entry.day_rest = form.day_rest_minutes;
  }
  if (form.seva !== null) entry.seva = form.seva;
  if (form.seva_note.trim()) entry.seva_note = form.seva_note.trim();
  return entry;
}

export function fromServerEntryPayload(entry: Record<string, unknown>, markComplete = false): DailyCardForm {
  const dayRestRaw = typeof entry.day_rest === 'number' ? entry.day_rest : null;
  let day_rest_mode: DayRestMode = 'blank';
  let day_rest_minutes: number | null = null;
  if (dayRestRaw === 0) {
    day_rest_mode = 'none';
    day_rest_minutes = 0;
  } else if (dayRestRaw !== null && dayRestRaw > 0) {
    day_rest_mode = 'minutes';
    day_rest_minutes = dayRestRaw;
  }

  const morningRaw = typeof entry.morning_program === 'string' ? entry.morning_program : '';
  const morning_program: MorningProgramChoice =
    morningRaw === 'attended' || morningRaw === 'partial' || morningRaw === 'missed' ? morningRaw : '';

  const slokaRaw = typeof entry.sloka === 'string' ? entry.sloka : '';
  const sloka: SlokaChoice = slokaRaw === 'done' || slokaRaw === 'not_yet' ? slokaRaw : '';

  return {
    sleep: typeof entry.sleep === 'string' ? entry.sleep : '',
    wake: typeof entry.wake === 'string' ? entry.wake : '',
    chanting: typeof entry.chanting === 'number' ? entry.chanting : null,
    reading: typeof entry.reading === 'number' ? entry.reading : null,
    hearing: typeof entry.hearing === 'number' ? entry.hearing : null,
    morning_program,
    sloka,
    day_rest_mode,
    day_rest_minutes,
    seva: typeof entry.seva === 'number' ? entry.seva : null,
    seva_note: typeof entry.seva_note === 'string' ? entry.seva_note : '',
    mark_complete: markComplete,
  };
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
  if (typeof entry.hearing === 'number') parts.push(`Hear ${entry.hearing}m`);
  if (typeof entry.morning_program === 'string' && entry.morning_program) parts.push(`MP: ${entry.morning_program}`);
  if (typeof entry.sloka === 'string' && entry.sloka) parts.push(`Sloka: ${entry.sloka.replace('_', ' ')}`);
  if (typeof entry.day_rest === 'number') parts.push(entry.day_rest === 0 ? 'Day rest: none' : `Day rest ${entry.day_rest}m`);
  if (typeof entry.seva === 'number') parts.push(`Seva ${entry.seva}m`);
  return parts.length ? parts.join(' · ') : 'No fields filled yet';
}
