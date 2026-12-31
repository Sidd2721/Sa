import { addDays, assertDateString, type DateString } from './index.js';

export const CARD_SCHEMA_VERSION = 2;
export const CURRENT_CARD_SCHEMA_VERSION = CARD_SCHEMA_VERSION;
export const MIN_ANDROID_CODE_RELEASE_1 = 6;
export const OFFICIAL_SCORING_EFFECTIVE_FROM: DateString = '2026-12-28';
export const LEGACY_TEST_RULES_EFFECTIVE_TO: DateString = '2026-12-27';

export const ALLOWED_CARD_KEYS = [
  'schema_version',
  'sleep',
  'wake',
  'day_rest',
  'chanting',
  'reading',
  'sp_lecture',
  'sm_lecture',
  'gs_ns_class',
  'brahmachari_class',
  'seva',
  'preaching',
  'sloka',
  'mangal_aarti',
  'narasimha_aarti',
  'tulasi_aarti',
  'guru_puja',
  'morning_class',
  'seva_note',
] as const;

export type AllowedCardKey = (typeof ALLOWED_CARD_KEYS)[number];
export type RestBand = 'A' | 'B' | null;

export type TargetKey =
  | 'reading'
  | 'sp_lecture'
  | 'sm_lecture'
  | 'gs_ns_class'
  | 'brahmachari_class'
  | 'seva'
  | 'preaching'
  | 'sloka';

export type WeeklyTargets = Readonly<Record<TargetKey, number | null>>;

export type OfficialBatchName =
  | 'Sahadev'
  | 'Sahadev Working'
  | 'Nakula'
  | 'Nakula Working'
  | 'Arjuna'
  | 'Arjuna Working'
  | 'Bhima'
  | 'Bhima Working'
  | 'Yudhishthira'
  | 'Brahmacharis';

export type OfficialBatchSpec = Readonly<{
  name: OfficialBatchName;
  excludeFromAverages: boolean;
  restBand: RestBand;
  morningEnabled: boolean;
  preachingDailyTarget: number | null;
  targets: WeeklyTargets;
}>;

export const OFFICIAL_BATCH_SPECS: readonly OfficialBatchSpec[] = [
  {
    name: 'Sahadev',
    excludeFromAverages: true,
    restBand: null,
    morningEnabled: false,
    preachingDailyTarget: null,
    targets: {
      reading: 60,
      sp_lecture: 60,
      sm_lecture: null,
      gs_ns_class: null,
      brahmachari_class: null,
      seva: 60,
      preaching: null,
      sloka: 1,
    },
  },
  {
    name: 'Sahadev Working',
    excludeFromAverages: true,
    restBand: null,
    morningEnabled: true,
    preachingDailyTarget: null,
    targets: {
      reading: 120,
      sp_lecture: 60,
      sm_lecture: null,
      gs_ns_class: null,
      brahmachari_class: null,
      seva: 120,
      preaching: null,
      sloka: 1,
    },
  },
  {
    name: 'Nakula',
    excludeFromAverages: false,
    restBand: 'A',
    morningEnabled: true,
    preachingDailyTarget: null,
    targets: {
      reading: 150,
      sp_lecture: 60,
      sm_lecture: null,
      gs_ns_class: null,
      brahmachari_class: null,
      seva: 120,
      preaching: null,
      sloka: 1,
    },
  },
  {
    name: 'Nakula Working',
    excludeFromAverages: false,
    restBand: 'A',
    morningEnabled: true,
    preachingDailyTarget: null,
    targets: {
      reading: 180,
      sp_lecture: 60,
      sm_lecture: null,
      gs_ns_class: null,
      brahmachari_class: null,
      seva: 120,
      preaching: null,
      sloka: 2,
    },
  },
  {
    name: 'Arjuna',
    excludeFromAverages: false,
    restBand: 'B',
    morningEnabled: true,
    preachingDailyTarget: null,
    targets: {
      reading: 210,
      sp_lecture: 60,
      sm_lecture: 60,
      gs_ns_class: 60,
      brahmachari_class: null,
      seva: 150,
      preaching: 60,
      sloka: 1,
    },
  },
  {
    name: 'Arjuna Working',
    excludeFromAverages: false,
    restBand: 'B',
    morningEnabled: true,
    preachingDailyTarget: null,
    targets: {
      reading: 300,
      sp_lecture: 60,
      sm_lecture: 60,
      gs_ns_class: 60,
      brahmachari_class: null,
      seva: 150,
      preaching: 90,
      sloka: 2,
    },
  },
  {
    name: 'Bhima',
    excludeFromAverages: false,
    restBand: 'B',
    morningEnabled: true,
    preachingDailyTarget: null,
    targets: {
      reading: 270,
      sp_lecture: 60,
      sm_lecture: 60,
      gs_ns_class: 60,
      brahmachari_class: null,
      seva: 150,
      preaching: 60,
      sloka: 2,
    },
  },
  {
    name: 'Bhima Working',
    excludeFromAverages: false,
    restBand: 'B',
    morningEnabled: true,
    preachingDailyTarget: null,
    targets: {
      reading: 300,
      sp_lecture: 60,
      sm_lecture: 60,
      gs_ns_class: 60,
      brahmachari_class: null,
      seva: 150,
      preaching: 150,
      sloka: 2,
    },
  },
  {
    name: 'Yudhishthira',
    excludeFromAverages: false,
    restBand: 'B',
    morningEnabled: true,
    preachingDailyTarget: null,
    targets: {
      reading: 300,
      sp_lecture: 90,
      sm_lecture: 90,
      gs_ns_class: 90,
      brahmachari_class: null,
      seva: 150,
      preaching: 150,
      sloka: 2,
    },
  },
  {
    name: 'Brahmacharis',
    excludeFromAverages: false,
    restBand: 'B',
    morningEnabled: true,
    preachingDailyTarget: 360,
    targets: {
      reading: 420,
      sp_lecture: 90,
      sm_lecture: 90,
      gs_ns_class: null,
      brahmachari_class: 270,
      seva: 210,
      preaching: 2520,
      sloka: 2,
    },
  },
];

export type CardValidationBounds = Readonly<{
  minSchemaVersion: number;
  chantingMin: number;
  chantingMax: number;
  slokaMin: number;
  slokaMax: number;
  minuteFieldMin: number;
  minuteFieldMax: number;
  totalMinutesMax: number;
  maxSevaNoteLength: number;
}>;

export const DEFAULT_CARD_BOUNDS: CardValidationBounds = {
  minSchemaVersion: CARD_SCHEMA_VERSION,
  chantingMin: 0,
  chantingMax: 192,
  slokaMin: 0,
  slokaMax: 20,
  minuteFieldMin: 0,
  minuteFieldMax: 960,
  totalMinutesMax: 1440,
  maxSevaNoteLength: 500,
};

export const MINUTE_CARD_FIELDS = [
  'day_rest',
  'reading',
  'sp_lecture',
  'sm_lecture',
  'gs_ns_class',
  'brahmachari_class',
  'seva',
  'preaching',
] as const;

export const MORNING_ITEM_MARKS = {
  mangal_aarti: 10,
  narasimha_aarti: 5,
  tulasi_aarti: 5,
  guru_puja: 5,
  morning_class: 20,
} as const;

export const MORNING_PROGRAM_MAX_MARKS = 45;

export function getOfficialBatchSpec(batchName: string | null | undefined): OfficialBatchSpec | null {
  if (!batchName) return null;
  const normalized = batchName.trim().toLowerCase();
  return OFFICIAL_BATCH_SPECS.find((item) => item.name.toLowerCase() === normalized) ?? null;
}

export type WakeBand = Readonly<{
  minHHMM?: string | null;
  maxHHMM?: string | null;
  min_hhmm?: string | null;
  max_hhmm?: string | null;
  marks: number;
}>;

export type ChantingBand = Readonly<{
  min: number;
  max: number;
  marks: number;
}>;

export type OfficialRulesOverride = Readonly<{
  wakeBands?: readonly WakeBand[] | null;
  chantingBands?: readonly ChantingBand[] | null;
  chantingTarget?: number | null;
}>;

export function officialRuleJsonForBatch(batch: OfficialBatchSpec): Record<string, unknown> {
  const requiredFields = batch.restBand ? ['sleep', 'wake', 'chanting', 'day_rest'] : ['sleep', 'wake', 'chanting'];
  return {
    scoring_model: 'official_v1',
    test_only: false,
    schema_version: CARD_SCHEMA_VERSION,
    batch_name: batch.name,
    exclude_from_averages: batch.excludeFromAverages,
    rest_band: batch.restBand,
    morning_enabled: batch.morningEnabled,
    morning_marks: MORNING_ITEM_MARKS,
    wake_bands: null,
    chanting_bands: null,
    chanting_target: 16,
    preaching_daily_target: batch.preachingDailyTarget,
    required_fields: requiredFields,
    weekly_targets: batch.targets,
    validation: {
      min_schema_version: DEFAULT_CARD_BOUNDS.minSchemaVersion,
      chanting_min: DEFAULT_CARD_BOUNDS.chantingMin,
      chanting_max: DEFAULT_CARD_BOUNDS.chantingMax,
      sloka_min: DEFAULT_CARD_BOUNDS.slokaMin,
      sloka_max: DEFAULT_CARD_BOUNDS.slokaMax,
      minute_min: DEFAULT_CARD_BOUNDS.minuteFieldMin,
      minute_max: DEFAULT_CARD_BOUNDS.minuteFieldMax,
      total_minutes_max: DEFAULT_CARD_BOUNDS.totalMinutesMax,
    },
  };
}

export function describeDayRestRule(restBand: RestBand): string {
  if (restBand === 'A') return 'Under 60 min = 25, 60-90 min = 20, over 90 min = 0';
  if (restBand === 'B') return 'Under 45 min = 25, 45-60 min = 20, over 60 min = 0';
  return 'Not tracked for this batch';
}

export function scoreWakeBands(
  wakeHHMM: unknown,
  wakeBands: readonly WakeBand[] | null | undefined,
): { marks: number | null; maximum: number; enabled: boolean } {
  if (!Array.isArray(wakeBands) || wakeBands.length === 0) {
    return { marks: null, maximum: 0, enabled: false };
  }
  const maximum = Math.max(0, ...wakeBands.map((b) => (Number.isFinite(b.marks) ? b.marks : 0)));
  const mins = parseRealHHMM(wakeHHMM);
  if (mins === null) return { marks: null, maximum, enabled: true };
  for (const band of wakeBands) {
    const minStr = band.minHHMM ?? band.min_hhmm ?? null;
    const maxStr = band.maxHHMM ?? band.max_hhmm ?? null;
    const minM = minStr ? parseRealHHMM(minStr) : null;
    const maxM = maxStr ? parseRealHHMM(maxStr) : null;
    if ((minM === null || mins >= minM) && (maxM === null || mins <= maxM)) {
      return { marks: band.marks, maximum, enabled: true };
    }
  }
  return { marks: 0, maximum, enabled: true };
}

export function scoreChantingBands(
  rounds: unknown,
  chantingBands: readonly ChantingBand[] | null | undefined,
): { marks: number | null; maximum: number; enabled: boolean } {
  if (!Array.isArray(chantingBands) || chantingBands.length === 0) {
    return { marks: null, maximum: 0, enabled: false };
  }
  const maximum = Math.max(0, ...chantingBands.map((b) => (Number.isFinite(b.marks) ? b.marks : 0)));
  if (typeof rounds !== 'number' || !Number.isInteger(rounds) || rounds < 0) {
    return { marks: null, maximum, enabled: true };
  }
  for (const band of chantingBands) {
    if (rounds >= band.min && rounds <= band.max) {
      return { marks: band.marks, maximum, enabled: true };
    }
  }
  return { marks: 0, maximum, enabled: true };
}

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseRealHHMM(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = HHMM_RE.exec(trimmed);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function scoreSleepMarks(sleepHHMM: unknown): number | null {
  const minutes = parseRealHHMM(sleepHHMM);
  if (minutes === null) return null;
  // Times before noon (12:00) count as after midnight.
  const normalized = minutes < 720 ? minutes + 1440 : minutes;
  if (normalized < 1350) return 25;
  const steps = Math.floor((normalized - 1350) / 15);
  return 20 - steps * 5;
}

export function scoreDayRestMarks(minutes: unknown, restBand: RestBand): number | null {
  if (restBand === null) return null;
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 0) return null;
  if (restBand === 'A') {
    if (minutes < 60) return 25;
    if (minutes <= 90) return 20;
    return 0;
  }
  if (minutes < 45) return 25;
  if (minutes <= 60) return 20;
  return 0;
}

export type CardValidationIssue = Readonly<{
  field: string;
  code: 'app_update_required' | 'unknown_key' | 'invalid_value' | 'required' | 'total_minutes_exceeded';
  message: string;
}>;

export type CardValidationResult = Readonly<{
  valid: boolean;
  updateRequired: boolean;
  issues: readonly CardValidationIssue[];
}>;

function isWholeIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export function validateCardEntryPayload(
  entry: unknown,
  batchOrRule: OfficialBatchSpec | { restBand: RestBand } | null,
  markComplete: boolean,
  bounds: CardValidationBounds = DEFAULT_CARD_BOUNDS,
): CardValidationResult {
  const issues: CardValidationIssue[] = [];
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    return {
      valid: false,
      updateRequired: false,
      issues: [{ field: 'entry', code: 'invalid_value', message: 'Card entry must be a JSON object.' }],
    };
  }

  const record = entry as Record<string, unknown>;
  const allowedSet = new Set<string>(ALLOWED_CARD_KEYS);

  for (const key of Object.keys(record)) {
    if (!allowedSet.has(key)) {
      issues.push({
        field: key,
        code: 'unknown_key',
        message: `Field "${key}" is not allowed on a sadhana card.`,
      });
    }
  }

  const schemaVersion = record.schema_version;
  if (
    typeof schemaVersion !== 'number' ||
    !Number.isInteger(schemaVersion) ||
    schemaVersion < bounds.minSchemaVersion
  ) {
    issues.push({
      field: 'schema_version',
      code: 'app_update_required',
      message: 'Please update the app to save your card.',
    });
  }

  for (const timeKey of ['sleep', 'wake'] as const) {
    const val = record[timeKey];
    if (val !== undefined && val !== null && parseRealHHMM(val) === null) {
      issues.push({
        field: timeKey,
        code: 'invalid_value',
        message: `Enter a valid 24-hour time (HH:MM) for ${timeKey === 'sleep' ? 'sleep time' : 'wake time'}.`,
      });
    }
  }

  if (record.chanting !== undefined && record.chanting !== null) {
    if (!isWholeIntInRange(record.chanting, bounds.chantingMin, bounds.chantingMax)) {
      issues.push({
        field: 'chanting',
        code: 'invalid_value',
        message: `Rounds must be a whole number from ${bounds.chantingMin} to ${bounds.chantingMax}.`,
      });
    }
  }

  if (record.sloka !== undefined && record.sloka !== null) {
    if (!isWholeIntInRange(record.sloka, bounds.slokaMin, bounds.slokaMax)) {
      issues.push({
        field: 'sloka',
        code: 'invalid_value',
        message: `Sloka count must be a whole number from ${bounds.slokaMin} to ${bounds.slokaMax}.`,
      });
    }
  }

  let totalMinutes = 0;
  for (const minKey of MINUTE_CARD_FIELDS) {
    const val = record[minKey];
    if (val === undefined || val === null) continue;
    if (!isWholeIntInRange(val, bounds.minuteFieldMin, bounds.minuteFieldMax)) {
      issues.push({
        field: minKey,
        code: 'invalid_value',
        message: `Minutes for ${minKey.replace(/_/g, ' ')} must be a whole number from ${bounds.minuteFieldMin} to ${bounds.minuteFieldMax}.`,
      });
    } else {
      totalMinutes += val;
    }
  }

  if (totalMinutes > bounds.totalMinutesMax) {
    issues.push({
      field: 'total_minutes',
      code: 'total_minutes_exceeded',
      message: `Total daily activity and rest minutes cannot exceed ${bounds.totalMinutesMax}.`,
    });
  }

  for (const boolKey of Object.keys(MORNING_ITEM_MARKS) as Array<keyof typeof MORNING_ITEM_MARKS>) {
    const val = record[boolKey];
    if (val !== undefined && val !== null && typeof val !== 'boolean') {
      issues.push({
        field: boolKey,
        code: 'invalid_value',
        message: `${boolKey.replace(/_/g, ' ')} must be checked or unchecked.`,
      });
    }
  }

  if (record.seva_note !== undefined && record.seva_note !== null) {
    if (typeof record.seva_note !== 'string' || record.seva_note.length > bounds.maxSevaNoteLength) {
      issues.push({
        field: 'seva_note',
        code: 'invalid_value',
        message: `Seva note must be at most ${bounds.maxSevaNoteLength} characters.`,
      });
    }
  }

  if (markComplete) {
    if (parseRealHHMM(record.sleep) === null) {
      issues.push({ field: 'sleep', code: 'required', message: 'Sleep time is required to complete the card.' });
    }
    if (parseRealHHMM(record.wake) === null) {
      issues.push({ field: 'wake', code: 'required', message: 'Wake time is required to complete the card.' });
    }
    if (!isWholeIntInRange(record.chanting, bounds.chantingMin, bounds.chantingMax)) {
      issues.push({ field: 'chanting', code: 'required', message: 'Chanting rounds are required to complete the card.' });
    }
    if (batchOrRule?.restBand && !isWholeIntInRange(record.day_rest, bounds.minuteFieldMin, bounds.minuteFieldMax)) {
      issues.push({ field: 'day_rest', code: 'required', message: 'Day rest is required to complete the card.' });
    }
  }

  return {
    valid: issues.length === 0,
    updateRequired: issues.some((issue) => issue.code === 'app_update_required'),
    issues,
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export type DailyOfficialScore = Readonly<{
  scoringModel: 'official_v1';
  schemaVersion: number;
  sleep: Readonly<{ value: string | null; marks: number | null; maximum: 25; reason: string }>;
  dayRest: Readonly<{ value: number | null; band: RestBand; marks: number | null; maximum: 0 | 25; ruleSummary: string; reason: string }>;
  wake: Readonly<{ value: string | null; marks: number | null; maximum: number; status: 'scored' | 'marks_not_set_yet'; reason: string }>;
  chanting: Readonly<{ value: number | null; target: number; marks: number | null; maximum: number; status: 'scored' | 'marks_not_set_yet'; reason: string }>;
  body: Readonly<{ rawEarned: number; earned: number; maximum: number; percentage: number }>;
  morning: Readonly<{
    enabled: boolean;
    earned: number;
    maximum: number;
    items: Readonly<Record<keyof typeof MORNING_ITEM_MARKS, boolean>>;
  }>;
  rawEarned: number;
  earned: number;
  maximum: number;
  percentage: number | null;
  complete: boolean;
  reasons: readonly string[];
}>;

export function scoreDailyOfficial(
  batch: OfficialBatchSpec,
  entry: Record<string, unknown>,
  rulesOverride?: OfficialRulesOverride,
): DailyOfficialScore {
  const sleepStr = typeof entry.sleep === 'string' && parseRealHHMM(entry.sleep) !== null ? entry.sleep.trim() : null;
  const wakeStr = typeof entry.wake === 'string' && parseRealHHMM(entry.wake) !== null ? entry.wake.trim() : null;
  const sleepMarks = scoreSleepMarks(sleepStr);

  const restVal = isWholeIntInRange(entry.day_rest, 0, 960) ? entry.day_rest : null;
  const restMarks = scoreDayRestMarks(restVal, batch.restBand);
  const restMax: 0 | 25 = batch.restBand ? 25 : 0;
  const restRuleSummary = describeDayRestRule(batch.restBand);

  const wakeEval = scoreWakeBands(wakeStr, rulesOverride?.wakeBands);
  const chantingTarget = rulesOverride?.chantingTarget ?? 16;
  const chantingVal = isWholeIntInRange(entry.chanting, 0, 192) ? entry.chanting : null;
  const chantingEval = scoreChantingBands(chantingVal, rulesOverride?.chantingBands);

  const rawBody =
    (sleepMarks ?? 0) +
    (batch.restBand ? (restMarks ?? 0) : 0) +
    (wakeEval.enabled ? (wakeEval.marks ?? 0) : 0);
  const bodyEarned = Math.max(0, rawBody);
  const bodyMax = 25 + restMax + wakeEval.maximum;
  const bodyPct = bodyMax > 0 ? round1((bodyEarned / bodyMax) * 100) : 0;

  const items = {
    mangal_aarti: entry.mangal_aarti === true,
    narasimha_aarti: entry.narasimha_aarti === true,
    tulasi_aarti: entry.tulasi_aarti === true,
    guru_puja: entry.guru_puja === true,
    morning_class: entry.morning_class === true,
  };
  let morningEarned = 0;
  const morningMax = batch.morningEnabled ? MORNING_PROGRAM_MAX_MARKS : 0;
  if (batch.morningEnabled) {
    for (const [k, pts] of Object.entries(MORNING_ITEM_MARKS) as Array<[keyof typeof MORNING_ITEM_MARKS, number]>) {
      if (items[k]) morningEarned += pts;
    }
  }

  const rawTotal = rawBody + morningEarned + (chantingEval.enabled ? (chantingEval.marks ?? 0) : 0);
  const totalEarned = Math.max(0, rawTotal);
  const totalMax = bodyMax + morningMax + chantingEval.maximum;
  const pct = totalMax > 0 ? round1((totalEarned / totalMax) * 100) : null;

  const reasons: string[] = [];
  if (sleepStr !== null && sleepMarks !== null) {
    reasons.push(`Sleep ${sleepStr}: ${sleepMarks} of 25`);
  }
  if (batch.restBand && restVal !== null && restMarks !== null) {
    reasons.push(`Day rest ${restVal} min: ${restMarks} of 25 (${restRuleSummary})`);
  }
  if (wakeEval.enabled) {
    if (wakeStr !== null && wakeEval.marks !== null) {
      reasons.push(`Wake-up ${wakeStr}: ${wakeEval.marks} of ${wakeEval.maximum}`);
    }
  } else {
    reasons.push('Wake-up: marks not set yet');
  }
  if (batch.morningEnabled) {
    reasons.push(`Morning ${morningEarned} of ${MORNING_PROGRAM_MAX_MARKS}`);
  }
  if (chantingEval.enabled) {
    if (chantingVal !== null && chantingEval.marks !== null) {
      reasons.push(`Chanting ${chantingVal} rounds: ${chantingEval.marks} of ${chantingEval.maximum}`);
    }
  } else if (chantingVal !== null) {
    reasons.push(`Chanting ${chantingVal} of ${chantingTarget} rounds (marks not set yet)`);
  } else {
    reasons.push('Chanting: marks not set yet');
  }
  if (rawBody < 0 && totalEarned !== bodyEarned + morningEarned) {
    reasons.push(`Body ${bodyPct}% (raw ${rawBody} of ${bodyMax}); daily net total ${totalEarned} of ${totalMax}`);
  }

  const complete =
    sleepMarks !== null &&
    wakeStr !== null &&
    chantingVal !== null &&
    (batch.restBand === null || restMarks !== null);

  return {
    scoringModel: 'official_v1',
    schemaVersion: CARD_SCHEMA_VERSION,
    sleep: {
      value: sleepStr,
      marks: sleepMarks,
      maximum: 25,
      reason: sleepMarks !== null ? `${sleepMarks} of 25` : 'Not filled',
    },
    dayRest: {
      value: restVal,
      band: batch.restBand,
      marks: restMarks,
      maximum: restMax,
      ruleSummary: restRuleSummary,
      reason: batch.restBand === null ? 'Not tracked for this batch' : restMarks !== null ? `${restMarks} of 25` : 'Not filled',
    },
    wake: {
      value: wakeStr,
      marks: wakeEval.marks,
      maximum: wakeEval.maximum,
      status: wakeEval.enabled ? 'scored' : 'marks_not_set_yet',
      reason: wakeEval.enabled
        ? wakeEval.marks !== null
          ? `${wakeEval.marks} of ${wakeEval.maximum}`
          : 'Not filled'
        : 'Wake-up: marks not set yet',
    },
    chanting: {
      value: chantingVal,
      target: chantingTarget,
      marks: chantingEval.marks,
      maximum: chantingEval.maximum,
      status: chantingEval.enabled ? 'scored' : 'marks_not_set_yet',
      reason: chantingEval.enabled
        ? chantingEval.marks !== null
          ? `${chantingEval.marks} of ${chantingEval.maximum}`
          : 'Not filled'
        : chantingVal !== null
          ? `Chanting ${chantingVal} of ${chantingTarget} rounds (marks not set yet)`
          : 'Chanting: marks not set yet',
    },
    body: {
      rawEarned: rawBody,
      earned: bodyEarned,
      maximum: bodyMax,
      percentage: bodyPct,
    },
    morning: {
      enabled: batch.morningEnabled,
      earned: morningEarned,
      maximum: morningMax,
      items,
    },
    rawEarned: rawTotal,
    earned: totalEarned,
    maximum: totalMax,
    percentage: pct,
    complete,
    reasons,
  };
}

export type WeeklyTargetProgress = Readonly<{
  key: TargetKey;
  done: number;
  target: number | null;
  percentage: number | null;
  remaining: number | null;
  dailyPaceNeeded: number | null;
  label: string;
}>;

export type WeeklySummaryResult = Readonly<{
  weekStart: DateString;
  weekEnd: DateString;
  asOfDate: DateString;
  pastDays: number;
  remainingDays: number;
  batchName: OfficialBatchName;
  excludeFromAverages: boolean;
  targets: Readonly<Record<TargetKey, WeeklyTargetProgress>>;
  body: Readonly<{ rawEarned: number; flooredEarned: number; maximum: number; percentage: number | null }>;
  morning: Readonly<{ enabled: boolean; earned: number; maximum: number; percentage: number | null }>;
  dimensions: Readonly<{
    soul: number | null;
    body: number | null;
    seva: number | null;
    reading: number | null;
    hearing: number | null;
  }>;
  overallPercentage: number | null;
  filledDays: number;
}>;

function averageNonNull(values: readonly (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return null;
  return round1(valid.reduce((sum, v) => sum + v, 0) / valid.length);
}

export function computeWeeklySummary(input: {
  batch: OfficialBatchSpec;
  weekStartDate: DateString;
  asOfDate: DateString;
  joinedOn?: DateString | null;
  cards: readonly Readonly<{ cardDate: DateString; entry: Record<string, unknown> }>[];
  rulesOverride?: OfficialRulesOverride;
}): WeeklySummaryResult {
  assertDateString(input.weekStartDate);
  assertDateString(input.asOfDate);
  const weekEnd = addDays(input.weekStartDate, 6);
  const weekCards = input.cards.filter(
    (c) => c.cardDate >= input.weekStartDate && c.cardDate <= weekEnd,
  );
  const cardByDate = new Map(weekCards.map((c) => [c.cardDate, c.entry]));

  const effectiveStart =
    input.joinedOn && input.joinedOn > input.weekStartDate ? input.joinedOn : input.weekStartDate;

  // D1: Unfilled TODAY is excluded from pastDays / denominator until today has a saved card;
  // missed PAST days (< asOfDate) still count as 0.
  const todayInWeek = input.asOfDate >= effectiveStart && input.asOfDate <= weekEnd;
  const hasTodayCard = todayInWeek && cardByDate.has(input.asOfDate);
  const effectiveEnd = todayInWeek
    ? (hasTodayCard ? input.asOfDate : addDays(input.asOfDate, -1))
    : (input.asOfDate < effectiveStart ? addDays(effectiveStart, -1) : weekEnd);

  let pastDays = 0;
  if (effectiveEnd >= effectiveStart) {
    const ms = new Date(`${effectiveEnd}T00:00:00.000Z`).getTime() - new Date(`${effectiveStart}T00:00:00.000Z`).getTime();
    pastDays = Math.floor(ms / 86400000) + 1;
  }

  let remainingDays = 0;
  if (input.asOfDate <= weekEnd) {
    const msRem = new Date(`${weekEnd}T00:00:00.000Z`).getTime() - new Date(`${input.asOfDate}T00:00:00.000Z`).getTime();
    remainingDays = Math.max(0, Math.floor(msRem / 86400000));
  }

  const sums: Record<TargetKey, number> = {
    reading: 0,
    sp_lecture: 0,
    sm_lecture: 0,
    gs_ns_class: 0,
    brahmachari_class: 0,
    seva: 0,
    preaching: 0,
    sloka: 0,
  };

  for (const card of weekCards) {
    for (const key of Object.keys(sums) as TargetKey[]) {
      const val = card.entry[key];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        sums[key] += val;
      }
    }
  }

  const targetEntries = {} as Record<TargetKey, WeeklyTargetProgress>;
  for (const key of Object.keys(sums) as TargetKey[]) {
    const target = input.batch.targets[key];
    const done = sums[key];
    if (target === null || target <= 0) {
      targetEntries[key] = {
        key,
        done,
        target: null,
        percentage: null,
        remaining: null,
        dailyPaceNeeded: null,
        label: 'Not tracked',
      };
    } else {
      const pct = round1(Math.min((done / target) * 100, 100));
      const remaining = Math.max(0, target - done);
      const denomDays = Math.max(1, remainingDays + (hasTodayCard ? 0 : 1));
      targetEntries[key] = {
        key,
        done,
        target,
        percentage: pct,
        remaining,
        dailyPaceNeeded: remaining > 0 ? Math.ceil(remaining / denomDays) : 0,
        label: `${done} of ${target} so far this week`,
      };
    }
  }

  // Body, Morning, & optional data-driven Chanting over pastDays in [effectiveStart .. effectiveEnd]
  let bodyRaw = 0;
  let morningEarned = 0;
  let chantingEarned = 0;
  const wakeBands = input.rulesOverride?.wakeBands ?? null;
  const chantingBands = input.rulesOverride?.chantingBands ?? null;
  const wakeMaxPerDay = Array.isArray(wakeBands) && wakeBands.length > 0
    ? Math.max(0, ...wakeBands.map((b) => (Number.isFinite(b.marks) ? b.marks : 0)))
    : 0;
  const chantingMaxPerDay = Array.isArray(chantingBands) && chantingBands.length > 0
    ? Math.max(0, ...chantingBands.map((b) => (Number.isFinite(b.marks) ? b.marks : 0)))
    : 0;
  const dailyBodyMax = 25 + (input.batch.restBand ? 25 : 0) + wakeMaxPerDay;

  if (pastDays > 0) {
    for (let i = 0; i < pastDays; i += 1) {
      const dayDate = addDays(effectiveStart, i);
      const entry = cardByDate.get(dayDate);
      if (!entry) continue;
      const daily = scoreDailyOfficial(input.batch, entry, input.rulesOverride);
      bodyRaw += daily.body.rawEarned;
      morningEarned += daily.morning.earned;
      if (chantingMaxPerDay > 0 && daily.chanting.marks !== null) {
        chantingEarned += daily.chanting.marks;
      }
    }
  }

  const bodyMax = dailyBodyMax * pastDays;
  const bodyFloored = Math.max(0, bodyRaw);
  const bodyPct = bodyMax > 0 ? round1(Math.min((bodyFloored / bodyMax) * 100, 100)) : null;

  const morningMax = input.batch.morningEnabled ? MORNING_PROGRAM_MAX_MARKS * pastDays : 0;
  const morningPct =
    input.batch.morningEnabled && morningMax > 0
      ? round1(Math.min((morningEarned / morningMax) * 100, 100))
      : null;

  const chantingMax = chantingMaxPerDay * pastDays;
  const chantingPct =
    chantingMax > 0 ? round1(Math.min((chantingEarned / chantingMax) * 100, 100)) : null;

  const hearingPct = averageNonNull([
    targetEntries.sp_lecture.percentage,
    targetEntries.sm_lecture.percentage,
    targetEntries.gs_ns_class.percentage,
    targetEntries.brahmachari_class.percentage,
  ]);

  const soulPct = averageNonNull([
    morningPct,
    chantingPct,
    targetEntries.reading.percentage,
    targetEntries.sp_lecture.percentage,
    targetEntries.sm_lecture.percentage,
    targetEntries.gs_ns_class.percentage,
    targetEntries.brahmachari_class.percentage,
    targetEntries.sloka.percentage,
  ]);

  const sevaPct = averageNonNull([
    targetEntries.seva.percentage,
    targetEntries.preaching.percentage,
  ]);

  const readingPct = targetEntries.reading.percentage;
  const overallPercentage = averageNonNull([soulPct, bodyPct, sevaPct]);

  return {
    weekStart: input.weekStartDate,
    weekEnd,
    asOfDate: input.asOfDate,
    pastDays,
    remainingDays,
    batchName: input.batch.name,
    excludeFromAverages: input.batch.excludeFromAverages,
    targets: targetEntries,
    body: {
      rawEarned: bodyRaw,
      flooredEarned: bodyFloored,
      maximum: bodyMax,
      percentage: bodyPct,
    },
    morning: {
      enabled: input.batch.morningEnabled,
      earned: morningEarned,
      maximum: morningMax,
      percentage: morningPct,
    },
    dimensions: {
      soul: soulPct,
      body: bodyPct,
      seva: sevaPct,
      reading: readingPct,
      hearing: hearingPct,
    },
    overallPercentage,
    filledDays: weekCards.length,
  };
}

export type BatchRuleSection = Readonly<{
  title: string;
  items: readonly string[];
}>;

export function describeBatchScoringRules(batch: OfficialBatchSpec): readonly BatchRuleSection[] {
  const sections: BatchRuleSection[] = [
    {
      title: 'Sleep time (25 marks per day)',
      items: [
        'Before 22:30: 25 marks',
        '22:30 – 22:44: 20 marks',
        '22:45 – 22:59: 15 marks',
        '23:00 – 23:14: 10 marks',
        '23:15 – 23:29: 5 marks',
        '23:30 – 23:44: 0 marks',
        'Every 15 min later: -5 marks (times before noon count after midnight; weekly Body floors at 0)',
      ],
    },
  ];

  if (batch.restBand === 'A') {
    sections.push({
      title: 'Day rest (25 marks per day)',
      items: ['No day rest or under 60 min: 25 marks', '60 – 90 min: 20 marks', 'Over 90 min: 0 marks'],
    });
  } else if (batch.restBand === 'B') {
    sections.push({
      title: 'Day rest (25 marks per day)',
      items: ['No day rest or under 45 min: 25 marks', '45 – 60 min: 20 marks', 'Over 60 min: 0 marks'],
    });
  }

  if (batch.morningEnabled) {
    sections.push({
      title: 'Morning program (45 marks per day)',
      items: ['Mangal Aarti: 10', 'Narasimha Aarti: 5', 'Tulasi Aarti: 5', 'Guru Puja: 5', 'Morning Class: 20'],
    });
  }

  const targetLines: string[] = [];
  if (batch.targets.reading !== null) targetLines.push(`Reading: ${batch.targets.reading} min/week`);
  if (batch.targets.sp_lecture !== null) targetLines.push(`Srila Prabhupada lecture: ${batch.targets.sp_lecture} min/week`);
  if (batch.targets.sm_lecture !== null) targetLines.push(`Senior Maharaj lecture: ${batch.targets.sm_lecture} min/week`);
  if (batch.targets.gs_ns_class !== null) targetLines.push(`GS / NS class: ${batch.targets.gs_ns_class} min/week`);
  if (batch.targets.brahmachari_class !== null) targetLines.push(`Brahmachari class: ${batch.targets.brahmachari_class} min/week`);
  if (batch.targets.seva !== null) targetLines.push(`Seva: ${batch.targets.seva} min/week`);
  if (batch.targets.preaching !== null) {
    targetLines.push(
      batch.preachingDailyTarget
        ? `Preaching: ${batch.preachingDailyTarget} min/day (${batch.targets.preaching} min/week)`
        : `Preaching: ${batch.targets.preaching} min/week`,
    );
  }
  if (batch.targets.sloka !== null) targetLines.push(`Sloka memorization: ${batch.targets.sloka}/week`);
  sections.push({ title: 'Weekly targets (Monday – Sunday)', items: targetLines });

  sections.push({
    title: 'Wake-up & chanting',
    items: ['Recorded daily toward 16-round progress (marks not set yet)'],
  });

  return sections;
}
