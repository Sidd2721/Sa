/**
 * TEST_ONLY fixture. The official chart is absent, so this module is intentionally
 * not imported by production code and cannot be used as a production seed.
 */
export const TEST_ONLY = true;
export type TestOnlyRule = { batchId: string; effectiveFrom: string; requiredFields: string[]; maxMarks: number };
export const TEST_ONLY_RULES: TestOnlyRule[] = [
  { batchId: 'TEST_ONLY_BATCH_A', effectiveFrom: '2026-01-01', requiredFields: ['chanting', 'reading'], maxMarks: 4 },
];

export const TEST_ONLY_GOLDEN_CARDS = [
  { name: 'TEST_ONLY lower band', input: { chanting: 0, reading: 0 }, expectedEarned: 0 },
  { name: 'TEST_ONLY upper boundary', input: { chanting: 15, reading: 30 }, expectedEarned: 2 },
];

export function scoringBlocked(): never {
  throw new Error('SCORING_BLOCKED: add the official chart and golden cards under docs/inputs first.');
}
