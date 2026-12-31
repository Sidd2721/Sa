import assert from 'node:assert/strict';
import test from 'node:test';
import { CURRENT_CARD_SCHEMA_VERSION, validateCardEntryPayload, getOfficialBatchSpec } from '@sadhana/shared';
import {
  clearCardDraft,
  copyYesterdayRestFields,
  emptyDailyCardForm,
  formatEntrySummary,
  fromServerEntryPayload,
  migrateQueuedEntryPayload,
  readCardDraft,
  saveCardDraft,
  toServerEntryPayload,
  type SyncDraftStorage,
} from './cardModel.js';

function memoryDraftStorage(): SyncDraftStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
  };
}

test('toServerEntryPayload emits schema_version and all 17 official fields cleanly', () => {
  const payload = toServerEntryPayload({
    ...emptyDailyCardForm,
    sleep: '21:45',
    wake: '04:15',
    day_rest_mode: 'none',
    day_rest_minutes: 0,
    chanting: 16,
    reading: 30,
    sp_lecture: 45,
    sm_lecture: 20,
    gs_ns_class: 15,
    brahmachari_class: 10,
    seva: 60,
    preaching: 30,
    sloka: 2,
    mangal_aarti: true,
    narasimha_aarti: true,
    tulasi_aarti: false,
    guru_puja: true,
    morning_class: false,
    seva_note: 'Book distribution',
  });

  assert.equal(payload.schema_version, CURRENT_CARD_SCHEMA_VERSION);
  assert.equal(payload.sleep, '21:45');
  assert.equal(payload.wake, '04:15');
  assert.equal(payload.day_rest, 0);
  assert.equal(payload.chanting, 16);
  assert.equal(payload.reading, 30);
  assert.equal(payload.sp_lecture, 45);
  assert.equal(payload.sm_lecture, 20);
  assert.equal(payload.gs_ns_class, 15);
  assert.equal(payload.brahmachari_class, 10);
  assert.equal(payload.seva, 60);
  assert.equal(payload.preaching, 30);
  assert.equal(payload.sloka, 2);
  assert.equal(payload.mangal_aarti, true);
  assert.equal(payload.narasimha_aarti, true);
  assert.equal(payload.guru_puja, true);
  assert.equal(payload.seva_note, 'Book distribution');
  assert.equal('hearing' in payload, false);
  assert.equal('morning_program' in payload, false);

  const validation = validateCardEntryPayload(payload, getOfficialBatchSpec('Arjuna'), true);
  assert.equal(validation.valid, true, JSON.stringify(validation.issues));
});

test('fromServerEntryPayload and migrateQueuedEntryPayload safely preserve legacy v1 entries', () => {
  const legacyEntry = {
    sleep: '22:00',
    wake: '04:30',
    chanting: 16,
    reading: 25,
    hearing: 40,
    morning_program: 'attended',
    sloka: 'done',
    day_rest: 45,
    seva: 30,
  };
  const form = fromServerEntryPayload(legacyEntry, true);
  assert.equal(form.sp_lecture, 40);
  assert.equal(form.sloka, 1);
  assert.equal(form.mangal_aarti, true);
  assert.equal(form.morning_class, true);
  assert.equal(form.day_rest_mode, 'minutes');
  assert.equal(form.day_rest_minutes, 45);
  assert.equal(form.mark_complete, true);

  const migrated = migrateQueuedEntryPayload(legacyEntry);
  assert.equal(migrated.schema_version, CURRENT_CARD_SCHEMA_VERSION);
  assert.equal(migrated.sp_lecture, 40);
  assert.equal(migrated.sloka, 1);
  assert.equal('hearing' in migrated, false);
});

test('copyYesterdayRestFields copies ONLY sleep, wake, and day_rest', () => {
  const current = {
    ...emptyDailyCardForm,
    sleep: '',
    wake: '',
    day_rest_mode: 'blank' as const,
    chanting: 16,
    reading: 45,
    sp_lecture: 60,
    sloka: 3,
    mangal_aarti: true,
    seva_note: 'Keep this note',
  };
  const next = copyYesterdayRestFields(current, {
    sleep: '21:30',
    wake: '03:45',
    day_rest: 0,
  });
  assert.equal(next.sleep, '21:30');
  assert.equal(next.wake, '03:45');
  assert.equal(next.day_rest_mode, 'none');
  assert.equal(next.day_rest_minutes, 0);
  assert.equal(next.chanting, 16);
  assert.equal(next.reading, 45);
  assert.equal(next.sp_lecture, 60);
  assert.equal(next.sloka, 3);
  assert.equal(next.mangal_aarti, true);
  assert.equal(next.seva_note, 'Keep this note');
});

test('draft auto-save isolates users/dates, preserves legacy drafts on read, and clears cleanly', () => {
  const storage = memoryDraftStorage();
  saveCardDraft('user-1', '2026-12-30', { ...emptyDailyCardForm, chanting: 16, sp_lecture: 30 }, storage);
  assert.equal(readCardDraft('user-2', '2026-12-30', storage), null);
  assert.equal(readCardDraft('user-1', '2026-12-29', storage), null);

  const loaded = readCardDraft('user-1', '2026-12-30', storage);
  assert.equal(loaded?.form.chanting, 16);
  assert.equal(loaded?.form.sp_lecture, 30);
  assert.equal(loaded?.migratedFromLegacy, false);

  // Simulate pre-Release-1 stored draft in storage
  storage.setItem(
    'sadhana.drafts.v1.user-legacy',
    JSON.stringify({
      version: 1,
      dates: {
        '2026-12-30': {
          savedAtIso: '2026-12-30T10:00:00.000Z',
          form: { sleep: '22:15', chanting: 12, hearing: 25, sloka: 'not_yet', day_rest_mode: 'none', day_rest_minutes: 0 },
        },
      },
    }),
  );
  const migratedDraft = readCardDraft('user-legacy', '2026-12-30', storage);
  assert.equal(migratedDraft?.form.sleep, '22:15');
  assert.equal(migratedDraft?.form.sp_lecture, 25);
  assert.equal(migratedDraft?.form.sloka, 0);
  assert.equal(migratedDraft?.migratedFromLegacy, true);

  clearCardDraft('user-1', '2026-12-30', storage);
  assert.equal(readCardDraft('user-1', '2026-12-30', storage), null);

  const summary = formatEntrySummary({ sleep: '21:30', wake: '04:00', chanting: 16, sp_lecture: 60, sloka: 2, mangal_aarti: true });
  assert.match(summary, /Sleep 21:30/);
  assert.match(summary, /16 rounds/);
  assert.match(summary, /Sloka 2/);
});
