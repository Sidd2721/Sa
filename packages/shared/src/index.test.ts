import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  indiaDate,
  isDateEditable,
  pendingQuota,
  reportClientError,
  scoreEntry,
  scrubErrorPayload,
  streakEndingTodayOrYesterday,
  validateScoreRule,
  weekStart,
  type ScoreRule,
} from './index.js';

describe('India-time helpers', () => {
  it('uses India date around midnight', () => {
    assert.equal(indiaDate(new Date('2026-12-28T18:29:59.000Z')), '2026-12-28');
    assert.equal(indiaDate(new Date('2026-12-28T18:30:00.000Z')), '2026-12-29');
  });
  it('handles 23:59 and 00:00 IST across year-end independent of local phone clock offset', () => {
    // 2026-12-31 23:59:59 IST == 2026-12-31T18:29:59Z; 2027-01-01 00:00:00 IST == 2026-12-31T18:30:00Z.
    const beforeMidnightIst = new Date('2026-12-31T18:29:59.000Z');
    const atMidnightIst = new Date('2026-12-31T18:30:00.000Z');
    assert.equal(indiaDate(beforeMidnightIst), '2026-12-31');
    assert.equal(indiaDate(atMidnightIst), '2027-01-01');
    assert.equal(isDateEditable('2026-12-29', beforeMidnightIst), true);
    assert.equal(isDateEditable('2026-12-29', atMidnightIst), false);
    assert.equal(isDateEditable('2026-12-30', atMidnightIst), true);
    assert.equal(isDateEditable('2027-01-01', beforeMidnightIst), false);
    assert.equal(isDateEditable('2027-01-01', atMidnightIst), true);
  });
  it('handles week and edit window', () => {
    assert.equal(weekStart('2026-12-30'), '2026-12-28');
    assert.equal(addDays('2026-12-01', -1), '2026-11-30');
    const now = new Date('2026-12-28T10:00:00Z');
    assert.equal(isDateEditable('2026-12-26', now), true);
    assert.equal(isDateEditable('2026-12-25', now), false);
  });
});

describe('PII-free error scrubber and reporter', () => {
  it('strips emails, phones, JWTs, Bearer tokens, UUIDs, and sensitive keys while preserving supportCode and appVersion', () => {
    const scrubbed = scrubErrorPayload({
      full_name: 'Arjuna Das',
      email: 'arjuna@example.com',
      phone: '+91 98765 43210',
      detail: 'Bearer secret-abc-123 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig123456 on 2026-12-31 for user a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    }) as Record<string, unknown>;
    assert.equal(scrubbed.full_name, '[redacted]');
    assert.equal(scrubbed.email, '[redacted]');
    assert.equal(scrubbed.phone, '[redacted]');
    const detail = String(scrubbed.detail);
    assert.doesNotMatch(detail, /arjuna|secret-abc-123|eyJhbGciOiJIUzI1NiJ9|a1b2c3d4/);
    assert.match(detail, /2026-12-31/);

    let captured: Record<string, unknown> | undefined;
    const report = reportClientError(
      new Error('Failed for devotee@example.com phone +91-9876543210 token Bearer xyz123'),
      {
        appVersion: '1.0.0',
        supportCode: 'A1B2C3D4',
        source: 'mobile',
        transport: (payload) => { captured = payload; },
      },
    );
    assert.equal(report.appVersion, '1.0.0');
    assert.equal(report.supportCode, 'A1B2C3D4');
    assert.doesNotMatch(report.message, /devotee@example\.com|9876543210|xyz123/);
    assert.equal(captured?.supportCode, 'A1B2C3D4');
  });
});

describe('quota and streak', () => {
  it('counts expected days from joining date', () => {
    assert.deepEqual(pendingQuota('2026-12-27', '2026-12-29', new Set(['2026-12-27'])), { filled: 1, expected: 3 });
  });
  it('starts a streak at today or yesterday and does not go backwards', () => {
    const now = new Date('2026-12-29T12:00:00Z');
    assert.equal(streakEndingTodayOrYesterday(new Set(['2026-12-28', '2026-12-27']), now), 2);
    assert.equal(streakEndingTodayOrYesterday(new Set(['2026-12-26']), now), 0);
  });
});

describe('chart-driven scoring', () => {
  const TEST_ONLY_RULE: ScoreRule = {
    batchId: 'TEST_ONLY', effectiveFrom: '2026-01-01', isTestOnly: false,
    fields: [{ key: 'chanting', dimension: 'soul', bands: [{ min: 0, max: 15, marks: 0 }, { min: 16, max: 30, marks: 2 }] }],
  };

  it('uses chart bands and leaves missing values incomplete', () => {
    assert.deepEqual(scoreEntry(TEST_ONLY_RULE, { chanting: 16 }), {
      dimensions: { soul: 2 }, earned: 2, maximum: 2, percentage: 100, complete: true,
    });
    assert.equal(scoreEntry(TEST_ONLY_RULE, {}).complete, false);
  });

  it('refuses a TEST_ONLY production rule', () => {
    assert.throws(() => scoreEntry({ ...TEST_ONLY_RULE, isTestOnly: true }, { chanting: 16 }), /TEST_ONLY/);
  });

  it('rejects overlapping bands before scoring', () => {
    const issues = validateScoreRule({ ...TEST_ONLY_RULE, fields: [{ ...TEST_ONLY_RULE.fields[0]!, bands: [{ min: 0, max: 10, marks: 0 }, { min: 10, max: 20, marks: 1 }] }] });
    assert.equal(issues.some((issue) => issue.message === 'Bands overlap.'), true);
  });
});
