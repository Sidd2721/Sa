import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_CARD_KEYS,
  CARD_SCHEMA_VERSION,
  MIN_ANDROID_CODE_RELEASE_1,
  OFFICIAL_BATCH_SPECS,
  OFFICIAL_SCORING_EFFECTIVE_FROM,
  computeWeeklySummary,
  getOfficialBatchSpec,
  scoreDailyOfficial,
  scoreDayRestMarks,
  scoreSleepMarks,
  validateCardEntryPayload,
} from './officialScoring.js';

describe('Phase 2 Official Scoring — Batches & Rules', () => {
  it('defines all 10 official batches with exact weekly targets and Sahadev average exclusions', () => {
    assert.equal(OFFICIAL_SCORING_EFFECTIVE_FROM, '2026-12-28');
    assert.equal(CARD_SCHEMA_VERSION, 2);
    assert.equal(MIN_ANDROID_CODE_RELEASE_1, 6);
    assert.equal(OFFICIAL_BATCH_SPECS.length, 10);

    const names = OFFICIAL_BATCH_SPECS.map((b) => b.name);
    assert.deepEqual(names, [
      'Sahadev',
      'Sahadev Working',
      'Nakula',
      'Nakula Working',
      'Arjuna',
      'Arjuna Working',
      'Bhima',
      'Bhima Working',
      'Yudhishthira',
      'Brahmacharis',
    ]);

    assert.equal(getOfficialBatchSpec('Sahadev')?.excludeFromAverages, true);
    assert.equal(getOfficialBatchSpec('Sahadev Working')?.excludeFromAverages, true);
    for (const batch of OFFICIAL_BATCH_SPECS.slice(2)) {
      assert.equal(batch.excludeFromAverages, false, `${batch.name} must be included in center averages`);
    }

    const sahadev = getOfficialBatchSpec('Sahadev')!;
    assert.equal(sahadev.restBand, null);
    assert.equal(sahadev.morningEnabled, false);
    assert.equal(sahadev.targets.reading, 60);
    assert.equal(sahadev.targets.sp_lecture, 60);
    assert.equal(sahadev.targets.seva, 60);
    assert.equal(sahadev.targets.sloka, 1);
    assert.equal(sahadev.targets.sm_lecture, null);

    const brahmacharis = getOfficialBatchSpec('Brahmacharis')!;
    assert.equal(brahmacharis.restBand, 'B');
    assert.equal(brahmacharis.morningEnabled, true);
    assert.equal(brahmacharis.targets.reading, 420);
    assert.equal(brahmacharis.targets.brahmachari_class, 270);
    assert.equal(brahmacharis.targets.gs_ns_class, null);
    assert.equal(brahmacharis.targets.preaching, 2520);
    assert.equal(brahmacharis.preachingDailyTarget, 360);
  });

  it('matches every golden sleep band test', () => {
    assert.equal(scoreSleepMarks('22:29'), 25);
    assert.equal(scoreSleepMarks('22:30'), 20);
    assert.equal(scoreSleepMarks('22:44'), 20);
    assert.equal(scoreSleepMarks('22:45'), 15);
    assert.equal(scoreSleepMarks('23:15'), 5);
    assert.equal(scoreSleepMarks('23:30'), 0);
    assert.equal(scoreSleepMarks('23:44'), 0);
    assert.equal(scoreSleepMarks('23:45'), -5);
    assert.equal(scoreSleepMarks('00:10'), -10);
    assert.equal(scoreSleepMarks('01:00'), -30);
    assert.equal(scoreSleepMarks(null), null);
  });

  it('matches every golden Rest A and Rest B test', () => {
    assert.equal(scoreDayRestMarks(0, 'A'), 25);
    assert.equal(scoreDayRestMarks(59, 'A'), 25);
    assert.equal(scoreDayRestMarks(60, 'A'), 20);
    assert.equal(scoreDayRestMarks(90, 'A'), 20);
    assert.equal(scoreDayRestMarks(91, 'A'), 0);

    assert.equal(scoreDayRestMarks(0, 'B'), 25);
    assert.equal(scoreDayRestMarks(44, 'B'), 25);
    assert.equal(scoreDayRestMarks(45, 'B'), 20);
    assert.equal(scoreDayRestMarks(60, 'B'), 20);
    assert.equal(scoreDayRestMarks(61, 'B'), 0);
    assert.equal(scoreDayRestMarks(30, null), null);
  });

  it('matches combined daily golden cases for Arjuna and Nakula', () => {
    const arjuna = getOfficialBatchSpec('Arjuna')!;
    const arjunaScore = scoreDailyOfficial(arjuna, {
      schema_version: 2,
      sleep: '22:20',
      wake: '04:30',
      chanting: 16,
      day_rest: 40,
    });
    assert.equal(arjunaScore.body.earned, 50);
    assert.equal(arjunaScore.body.maximum, 50);
    assert.equal(arjunaScore.wake.status, 'marks_pending');
    assert.equal(arjunaScore.chanting.status, 'marks_pending');

    const nakula = getOfficialBatchSpec('Nakula')!;
    const nakulaScore = scoreDailyOfficial(nakula, {
      schema_version: 2,
      sleep: '22:45',
      wake: '04:45',
      chanting: 16,
      day_rest: 60,
      mangal_aarti: true,
      morning_class: true,
    });
    assert.equal(nakulaScore.body.earned, 35);
    assert.equal(nakulaScore.body.maximum, 50);
    assert.equal(nakulaScore.morning.earned, 30);
    assert.equal(nakulaScore.morning.maximum, 45);
  });

  it('computes weekly target percentages, Reading 150/300=50%, Body floor 0, and omits missing items', () => {
    const arjunaWorking = getOfficialBatchSpec('Arjuna Working')!;
    const summary = computeWeeklySummary({
      batch: arjunaWorking,
      weekStartDate: '2026-12-28',
      asOfDate: '2026-12-29', // 2 past days: Mon + Tue
      cards: [
        {
          cardDate: '2026-12-28',
          entry: {
            schema_version: 2,
            sleep: '01:00', // -30
            wake: '06:00',
            chanting: 16,
            day_rest: 90, // 0 (>60)
            reading: 150,
            sp_lecture: 60,
            sm_lecture: 30,
            gs_ns_class: 60,
            seva: 150,
            preaching: 45,
            sloka: 1,
            mangal_aarti: true,
            morning_class: true, // 30/45
          },
        },
        // 2026-12-29 missed -> 0 marks for Body and Morning, 2 past days
      ],
    });

    assert.equal(summary.pastDays, 2);
    assert.equal(summary.targets.reading.done, 150);
    assert.equal(summary.targets.reading.target, 300);
    assert.equal(summary.targets.reading.percentage, 50);

    // Body raw = -30 over max 100 (2 days * 50) -> floored at 0
    assert.equal(summary.body.rawEarned, -30);
    assert.equal(summary.body.maximum, 100);
    assert.equal(summary.body.percentage, 0);

    // Morning = 30 / (2 * 45 = 90) = 33.3%
    assert.equal(summary.morning.earned, 30);
    assert.equal(summary.morning.maximum, 90);
    assert.equal(summary.morning.percentage, 33.3);

    // Hearing = avg(100, 50, 100) = 83.3%
    assert.equal(summary.dimensions.hearing, 83.3);

    // Seva = avg(seva 100, preaching 50) = 75%
    assert.equal(summary.dimensions.seva, 75);

    // Sahadev omits '-' items (sm_lecture, gs_ns_class, preaching, rest, morning)
    const sahadev = getOfficialBatchSpec('Sahadev')!;
    const sahadevSummary = computeWeeklySummary({
      batch: sahadev,
      weekStartDate: '2026-12-28',
      asOfDate: '2026-12-28',
      cards: [
        {
          cardDate: '2026-12-28',
          entry: {
            schema_version: 2,
            sleep: '22:20',
            wake: '05:00',
            chanting: 8,
            reading: 60,
            sp_lecture: 60,
            seva: 60,
            sloka: 1,
          },
        },
      ],
    });
    assert.equal(sahadevSummary.body.maximum, 25);
    assert.equal(sahadevSummary.body.percentage, 100);
    assert.equal(sahadevSummary.dimensions.soul, 100);
    assert.equal(sahadevSummary.dimensions.seva, 100);
    assert.equal(sahadevSummary.dimensions.hearing, 100);
  });

  it('validates card payloads strictly: rejects banana sleep, 999999 rounds, total >1440, unknown keys, and old schema_version', () => {
    const nakula = getOfficialBatchSpec('Nakula')!;
    assert.ok(ALLOWED_CARD_KEYS.includes('brahmachari_class'));

    const bananaSleep = validateCardEntryPayload(
      { schema_version: 2, sleep: 'banana', wake: '05:00', chanting: 16, day_rest: 0 },
      nakula,
      true,
    );
    assert.equal(bananaSleep.valid, false);
    assert.ok(bananaSleep.issues.some((i) => i.field === 'sleep'));

    const hugeRounds = validateCardEntryPayload(
      { schema_version: 2, sleep: '22:00', wake: '05:00', chanting: 999999, day_rest: 0 },
      nakula,
      true,
    );
    assert.equal(hugeRounds.valid, false);
    assert.ok(hugeRounds.issues.some((i) => i.field === 'chanting'));

    const oldApp = validateCardEntryPayload(
      { schema_version: 1, sleep: '22:00', wake: '05:00', chanting: 16, day_rest: 0 },
      nakula,
      true,
    );
    assert.equal(oldApp.valid, false);
    assert.equal(oldApp.updateRequired, true);
    assert.match(oldApp.issues[0]?.message ?? '', /Please update/i);

    const overTotalMinutes = validateCardEntryPayload(
      { schema_version: 2, sleep: '22:00', wake: '05:00', chanting: 16, day_rest: 800, reading: 700 },
      nakula,
      false,
    );
    assert.equal(overTotalMinutes.valid, false);
    assert.ok(overTotalMinutes.issues.some((i) => i.field === 'total_minutes'));

    const unknownKey = validateCardEntryPayload(
      { schema_version: 2, foo_hack: 1 },
      nakula,
      false,
    );
    assert.equal(unknownKey.valid, false);
    assert.ok(unknownKey.issues.some((i) => i.field === 'foo_hack'));
  });
});
