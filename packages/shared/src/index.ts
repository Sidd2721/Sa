export const INDIA_TIME_ZONE = 'Asia/Kolkata';

export * from './auth.js';

export type DateString = `${number}-${number}-${number}`;

export type EntryPayload = Readonly<Record<string, unknown>>;

export type ScoreBand = Readonly<{
  min: number;
  max: number;
  marks: number;
}>;

export type ScoreField = Readonly<{
  key: string;
  dimension: 'soul' | 'body' | 'seva' | 'reading' | 'hearing';
  bands: readonly ScoreBand[];
  partialMarksAllowed?: boolean;
}>;

export type ScoreRule = Readonly<{
  batchId: string;
  effectiveFrom: DateString;
  effectiveTo?: DateString;
  fields: readonly ScoreField[];
  isTestOnly: boolean;
}>;

export type ScoreRuleIssue = Readonly<{ field: string; message: string }>;

export function validateScoreRule(rule: ScoreRule): readonly ScoreRuleIssue[] {
  const issues: ScoreRuleIssue[] = [];
  if (!rule.batchId.trim()) issues.push({ field: 'batchId', message: 'Batch is required.' });
  assertDateString(rule.effectiveFrom);
  if (rule.effectiveTo && rule.effectiveTo < rule.effectiveFrom) issues.push({ field: 'effectiveTo', message: 'Rule end must not precede its start.' });
  if (rule.fields.length === 0) issues.push({ field: 'fields', message: 'At least one chart field is required.' });
  for (const field of rule.fields) {
    if (!field.key.trim()) issues.push({ field: 'fields', message: 'Every chart field needs a key.' });
    if (field.bands.length === 0) issues.push({ field: field.key, message: 'Every chart field needs a band.' });
    const bands = [...field.bands].sort((a, b) => a.min - b.min);
    bands.forEach((band, index) => {
      if (band.min > band.max || band.marks < 0) issues.push({ field: field.key, message: 'Band range or marks are invalid.' });
      if (index > 0 && bands[index - 1]!.max >= band.min) issues.push({ field: field.key, message: 'Bands overlap.' });
    });
  }
  return issues;
}

export type ScoreResult = Readonly<{
  dimensions: Readonly<Record<string, number>>;
  earned: number;
  maximum: number;
  percentage: number | null;
  complete: boolean;
}>;

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function assertDateString(value: string): asserts value is DateString {
  if (!datePattern.test(value)) throw new Error(`Invalid date: ${value}`);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || toDateString(parsed) !== value) throw new Error(`Invalid date: ${value}`);
}

export function toDateString(date: Date): DateString {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}` as DateString;
}

export function indiaDate(now: Date = new Date()): DateString {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}` as DateString;
}

export function addDays(value: DateString, amount: number): DateString {
  assertDateString(value);
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return toDateString(date);
}

export function weekStart(value: DateString): DateString {
  assertDateString(value);
  const date = new Date(`${value}T00:00:00.000Z`);
  const day = date.getUTCDay();
  date.setUTCDate(date.getUTCDate() - (day === 0 ? 6 : day - 1));
  return toDateString(date);
}

export function isDateEditable(cardDate: DateString, now: Date, unlocked = false): boolean {
  const today = indiaDate(now);
  return unlocked || (cardDate <= today && cardDate >= addDays(today, -2));
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function marksFor(field: ScoreField, value: number): number {
  const band = field.bands.find((candidate) => value >= candidate.min && value <= candidate.max);
  if (!band) return 0;
  return band.marks;
}

export function scoreEntry(rule: ScoreRule, payload: EntryPayload): ScoreResult {
  if (rule.isTestOnly) throw new Error('TEST_ONLY score rule cannot be used for production scoring');
  const issues = validateScoreRule(rule);
  if (issues.length) throw new Error(`Invalid score rule: ${issues.map((issue) => issue.message).join('; ')}`);
  const dimensions: Record<string, number> = {};
  let earned = 0;
  let maximum = 0;
  let complete = true;
  for (const field of rule.fields) {
    const value = asFiniteNumber(payload[field.key]);
    const fieldMaximum = Math.max(...field.bands.map((band) => band.marks), 0);
    maximum += fieldMaximum;
    if (value === null) {
      complete = false;
      continue;
    }
    const marks = marksFor(field, value);
    earned += marks;
    dimensions[field.dimension] = (dimensions[field.dimension] ?? 0) + marks;
  }
  return {
    dimensions,
    earned,
    maximum,
    percentage: maximum === 0 ? null : Math.round((earned / maximum) * 10000) / 100,
    complete,
  };
}

export function resolveRule(rules: readonly ScoreRule[], batchId: string, date: DateString): ScoreRule {
  const matching = rules
    .filter((rule) => rule.batchId === batchId && rule.effectiveFrom <= date && (!rule.effectiveTo || rule.effectiveTo >= date))
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const rule = matching[0];
  if (!rule) throw new Error(`No score rule for ${batchId} on ${date}`);
  return rule;
}

export type CardSummary = Readonly<{ date: DateString; percentage: number | null; complete: boolean }>;

export function weeklyTotals(cards: readonly CardSummary[], start: DateString): Readonly<{ completeDays: number; percentage: number | null }> {
  const end = addDays(start, 6);
  const included = cards.filter((card) => card.date >= start && card.date <= end);
  const complete = included.filter((card) => card.complete);
  const percentages = complete.map((card) => card.percentage).filter((value): value is number => value !== null);
  return {
    completeDays: complete.length,
    percentage: percentages.length === 0 ? null : Math.round((percentages.reduce((sum, value) => sum + value, 0) / percentages.length) * 100) / 100,
  };
}

export function pendingQuota(joinedOn: DateString, today: DateString, completedDates: ReadonlySet<string>): Readonly<{ filled: number; expected: number }> {
  assertDateString(joinedOn);
  assertDateString(today);
  const start = new Date(`${joinedOn}T00:00:00.000Z`);
  const end = new Date(`${today}T00:00:00.000Z`);
  const expected = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86400000) + 1);
  let filled = 0;
  for (let cursor = new Date(start); cursor <= end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    if (completedDates.has(toDateString(cursor))) filled += 1;
  }
  return { filled, expected };
}

export function streakEndingTodayOrYesterday(completedDates: ReadonlySet<string>, now = new Date()): number {
  const today = indiaDate(now);
  const first = completedDates.has(today) ? today : addDays(today, -1);
  if (!completedDates.has(first)) return 0;
  let count = 0;
  for (let cursor = first; completedDates.has(cursor); cursor = addDays(cursor, -1)) count += 1;
  return count;
}

export * from './auth';
export * from './validation';
export * from './dashboard';
export * from './updates';
export * from './errorReport';
export * from './officialScoring';
