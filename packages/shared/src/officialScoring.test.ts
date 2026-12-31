import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_CARD_KEYS,
  CARD_SCHEMA_VERSION,
  MIN_ANDROID_CODE_RELEASE_1,
  OFFICIAL_BATCH_SPECS,
  OFFICIAL_SCORING_EFFECTIVE_FROM,
  computeWeeklySummary,
  describeBatchScoringRules,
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

  it('matches every Part B golden sleep, Rest A/B, and Morning band test', () => {
    assert.equal(scoreSleepMarks('22:29'), 25);
    assert.equal(scoreSleepMarks('22:30'), 20);
    assert.equal(scoreSleepMarks('22:44'), 20);
    assert.equal(scoreSleepMarks('22:45'), 15);
    assert.equal(scoreSleepMarks('23:00'), 10);
    assert.equal(scoreSleepMarks('23:15'), 5);
    assert.equal(scoreSleepMarks('23:30'), 0);
    assert.equal(scoreSleepMarks('23:44'), 0);
    assert.equal(scoreSleepMarks('23:45'), -5);
    assert.equal(scoreSleepMarks('00:10'), -10);
    assert.equal(scoreSleepMarks('01:00'), -30);
    assert.equal(scoreSleepMarks(null), null);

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

  it('D2: uses plain-English explanations without Group A / Group B or marks pending', () => {
    const arjuna = getOfficialBatchSpec('Arjuna')!;
    const arjunaScore = scoreDailyOfficial(arjuna, {
      schema_version: 2,
      sleep: '22:20',
      wake: '04:30',
      chanting: 12,
      day_rest: 40,
      mangal_aarti: true,
      narasimha_aarti: true,
      tulasi_aarti: true,
      guru_puja: true,
      morning_class: true,
    });
    assert.equal(arjunaScore.body.earned, 50);
    assert.equal(arjunaScore.body.maximum, 50);
    assert.equal(arjunaScore.morning.earned, 45);
    assert.equal(arjunaScore.morning.maximum, 45);
    assert.equal(arjunaScore.wake.status, 'marks_not_set_yet');
    assert.equal(arjunaScore.chanting.status, 'marks_not_set_yet');
    assert.match(arjunaScore.wake.reason, /marks not set yet/i);
    assert.match(arjunaScore.chanting.reason, /marks not set yet/i);

    const joinedReasons = arjunaScore.reasons.join(' | ');
    assert.doesNotMatch(joinedReasons, /Group [AB]|marks pending/i);
    assert.match(joinedReasons, /Day rest 40 min: 25 of 25/);

    for (const spec of OFFICIAL_BATCH_SPECS) {
      const text = JSON.stringify(describeBatchScoringRules(spec));
      assert.doesNotMatch(text, /Group [AB]|marks pending/i, `${spec.name} rule description leaked internal wording`);
    }
  });

  it('D3: late sleep nets against morning marks in daily total while Body floors at 0%', () => {
    const nakula = getOfficialBatchSpec('Nakula')!;
    const lateNakula = scoreDailyOfficial(nakula, {
      schema_version: 2,
      sleep: '23:45', // -5
      wake: '05:00',
      chanting: 16,
      day_rest: 95, // 0
      mangal_aarti: true, // +10
      morning_class: true, // +20 -> morning = 30
    });
    assert.equal(lateNakula.body.rawEarned, -5);
    assert.equal(lateNakula.body.earned, 0);
    assert.equal(lateNakula.body.maximum, 50);
    assert.equal(lateNakula.body.percentage, 0);
    assert.equal(lateNakula.morning.earned, 30);
    assert.equal(lateNakula.rawEarned, 25);
    assert.equal(lateNakula.earned, 25);
    assert.equal(lateNakula.maximum, 95);
    assert.equal(lateNakula.percentage, 26.3);

    const veryLate = scoreDailyOfficial(nakula, {
      schema_version: 2,
      sleep: '01:00', // -30
      wake: '06:00',
      chanting: 16,
      day_rest: 95, // 0
      mangal_aarti: true, // +10 -> net -20
    });
    assert.equal(veryLate.body.rawEarned, -30);
    assert.equal(veryLate.body.earned, 0);
    assert.equal(veryLate.body.percentage, 0);
    assert.equal(veryLate.rawEarned, -20);
    assert.equal(veryLate.earned, 0);
  });

  it('supports data-driven wakeBands & chantingBands from chart rules while keeping blank by default', () => {
    const arjuna = getOfficialBatchSpec('Arjuna')!;
    const custom = scoreDailyOfficial(
      arjuna,
      {
        schema_version: 2,
        sleep: '22:20',
        wake: '04:15',
        chanting: 16,
        day_rest: 40,
      },
      {
        wakeBands: [{ maxHHMM: '04:30', marks: 15 }, { maxHHMM: '05:30', marks: 5 }],
        chantingBands: [{ min: 16, max: 192, marks: 20 }, { min: 8, max: 15, marks: 10 }],
      },
    );
    assert.equal(custom.wake.status, 'scored');
    assert.equal(custom.wake.marks, 15);
    assert.equal(custom.wake.maximum, 15);
    assert.equal(custom.chanting.status, 'scored');
    assert.equal(custom.chanting.marks, 20);
    assert.equal(custom.chanting.maximum, 20);
    // Body = 25 (sleep) + 25 (rest) + 15 (wake) = 65; Total max = 50 + 15 + 45 + 20 = 130
    assert.equal(custom.body.earned, 65);
    assert.equal(custom.body.maximum, 65);
    assert.equal(custom.earned, 85);
    assert.equal(custom.maximum, 130);
  });

  it('D1: excludes unfilled TODAY from pastDays while counting missed PAST days as 0', () => {
    const nakula = getOfficialBatchSpec('Nakula')!;
    const perfectDay = {
      schema_version: 2,
      sleep: '22:20',
      wake: '04:30',
      chanting: 16,
      day_rest: 40,
      mangal_aarti: true,
      narasimha_aarti: true,
      tulasi_aarti: true,
      guru_puja: true,
      morning_class: true,
    };

    // Mon, Tue, Wed filled (100%); Thu (today = 2026-12-31) NOT filled yet -> 100%, pastDays = 3!
    const thuUnfilled = computeWeeklySummary({
      batch: nakula,
      weekStartDate: '2026-12-28',
      asOfDate: '2026-12-31',
      cards: [
        { cardDate: '2026-12-28', entry: perfectDay },
        { cardDate: '2026-12-29', entry: perfectDay },
        { cardDate: '2026-12-30', entry: perfectDay },
      ],
    });
    assert.equal(thuUnfilled.pastDays, 3);
    assert.equal(thuUnfilled.body.percentage, 100);
    assert.equal(thuUnfilled.morning.percentage, 100);

    // Once Thu IS filled -> pastDays = 4, still 100%
    const thuFilled = computeWeeklySummary({
      batch: nakula,
      weekStartDate: '2026-12-28',
      asOfDate: '2026-12-31',
      cards: [
        { cardDate: '2026-12-28', entry: perfectDay },
        { cardDate: '2026-12-29', entry: perfectDay },
        { cardDate: '2026-12-30', entry: perfectDay },
        { cardDate: '2026-12-31', entry: perfectDay },
      ],
    });
    assert.equal(thuFilled.pastDays, 4);
    assert.equal(thuFilled.body.percentage, 100);
    assert.equal(thuFilled.morning.percentage, 100);

    // Wed missed (past day < today), Thu unfilled -> pastDays = 3 (Mon-Wed), Body = 100/150 = 66.7%
    const wedMissed = computeWeeklySummary({
      batch: nakula,
      weekStartDate: '2026-12-28',
      asOfDate: '2026-12-31',
      cards: [
        { cardDate: '2026-12-28', entry: perfectDay },
        { cardDate: '2026-12-29', entry: perfectDay },
      ],
    });
    assert.equal(wedMissed.pastDays, 3);
    assert.equal(wedMissed.body.percentage, 66.7);
    assert.equal(wedMissed.morning.percentage, 66.7);

    // Monday unfilled -> pastDays = 0 -> Body null, Morning null
    const monUnfilled = computeWeeklySummary({
      batch: nakula,
      weekStartDate: '2026-12-28',
      asOfDate: '2026-12-28',
      cards: [],
    });
    assert.equal(monUnfilled.pastDays, 0);
    assert.equal(monUnfilled.body.percentage, null);
    assert.equal(monUnfilled.morning.percentage, null);
  });

  it('matches Part C weekly summary across ALL 10 official batches (7 days, half weekly targets, full slokas)', () => {
    const expectedSoulByBatch = new Map<string, number>([
      ['Sahadev', 66.7],
      ['Sahadev Working', 75],
      ['Nakula', 75],
      ['Nakula Working', 75],
      ['Arjuna', 66.7],
      ['Arjuna Working', 66.7],
      ['Bhima', 66.7],
      ['Bhima Working', 66.7],
      ['Yudhishthira', 66.7],
      ['Brahmacharis', 66.7],
    ]);

    for (const batch of OFFICIAL_BATCH_SPECS) {
      const cards = Array.from({ length: 7 }, (_, i) => {
        const cardDate = `2026-12-${28 + i}` as `2026-12-${number}`;
        const normalizedDate = i >= 4 ? (`2027-01-0${i - 3}` as const) : cardDate;
        const entry: Record<string, unknown> = {
          schema_version: 2,
          sleep: '22:20',
          wake: '04:30',
          chanting: 16,
        };
        if (batch.restBand) entry.day_rest = 40;
        if (batch.morningEnabled) {
          entry.mangal_aarti = true;
          entry.narasimha_aarti = true;
          entry.tulasi_aarti = true;
          entry.guru_puja = true;
          entry.morning_class = true;
        }
        // Put full half-targets & full slokas across Monday (day 0)
        if (i === 0) {
          if (batch.targets.reading) entry.reading = batch.targets.reading / 2;
          if (batch.targets.sp_lecture) entry.sp_lecture = batch.targets.sp_lecture / 2;
          if (batch.targets.sm_lecture) entry.sm_lecture = batch.targets.sm_lecture / 2;
          if (batch.targets.gs_ns_class) entry.gs_ns_class = batch.targets.gs_ns_class / 2;
          if (batch.targets.brahmachari_class) entry.brahmachari_class = batch.targets.brahmachari_class / 2;
          if (batch.targets.seva) entry.seva = batch.targets.seva / 2;
          if (batch.targets.preaching) entry.preaching = batch.targets.preaching / 2;
          if (batch.targets.sloka) entry.sloka = batch.targets.sloka;
        }
        return { cardDate: normalizedDate, entry };
      });

      const res = computeWeeklySummary({
        batch,
        weekStartDate: '2026-12-28',
        asOfDate: '2027-01-03',
        cards,
      });

      assert.equal(res.pastDays, 7, `${batch.name} pastDays`);
      assert.equal(res.dimensions.body, 100, `${batch.name} body`);
      assert.equal(res.dimensions.seva, 50, `${batch.name} seva`);
      assert.equal(res.dimensions.hearing, 50, `${batch.name} hearing`);
      assert.equal(res.dimensions.reading, 50, `${batch.name} reading`);
      assert.equal(res.dimensions.soul, expectedSoulByBatch.get(batch.name), `${batch.name} soul`);
    }
  });

  it('computes weekly target percentages, Reading 150/300=50%, Body floor 0, and omits missing items', () => {
    const arjunaWorking = getOfficialBatchSpec('Arjuna Working')!;
    const summary = computeWeeklySummary({
      batch: arjunaWorking,
      weekStartDate: '2026-12-28',
      asOfDate: '2026-12-30', // Wed unfilled -> Mon + missed past Tue = 2 past days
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
