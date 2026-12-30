import test from 'node:test';
import assert from 'node:assert/strict';

test('4,000-token interrupted push run resumes without duplicates or missed tokens', async () => {
  const { runPushDeliveryBatch } = await import('../functions/_shared/pushRunner.ts');

  const devices = Array.from({ length: 4000 }, (_, i) => ({
    user_id: `00000000-0000-0000-0000-${String(i + 1).padStart(12, '0')}`,
    token_hash: `hash_${String(i + 1).padStart(16, '0')}`,
    token: i === 2500 ? 'DEAD_TOKEN_2500' : `fcm_token_${i + 1}`,
  }));

  const deliveries = new Map();
  const deletedTokens = [];
  const fcmCalls = [];
  let maxInFlight = 0;
  let inFlight = 0;
  let completedAt = null;

  const createMockDb = () => ({
    async recordDeliveries(rows) {
      for (const row of rows) {
        const key = `${row.user_id}:${row.token_hash}`;
        deliveries.set(key, row);
      }
    },
    async deleteInvalidToken(userId, tokenHash) {
      deletedTokens.push(`${userId}:${tokenHash}`);
    },
    async markTokenError() {},
    async updateRunCounts() {},
    async completeRun() {
      completedAt = new Date().toISOString();
    },
  });

  // First run: simulate crash/interruption after 1,750 deliveries
  let abortError = null;
  try {
    await runPushDeliveryBatch({
      runId: 42,
      postId: null,
      devices,
      alreadySentKeys: new Set(),
      concurrency: 10,
      db: createMockDb(),
      buildMessage: () => ({ title: 'Sadhana reminder', body: 'Your daily card is waiting.', route: '/today' }),
      sendFcm: async (token) => {
        inFlight += 1;
        if (inFlight > maxInFlight) maxInFlight = inFlight;
        await new Promise((r) => setTimeout(r, 0));
        inFlight -= 1;
        fcmCalls.push(token);
        if (fcmCalls.length === 1750) {
          throw new Error('SIMULATED_EDGE_CPU_INTERRUPT');
        }
        if (token === 'DEAD_TOKEN_2500') {
          return { ok: false, invalidToken: true, errorCode: 'UNREGISTERED' };
        }
        return { ok: true, invalidToken: false };
      },
    });
  } catch (err) {
    abortError = err;
  }

  assert.ok(abortError, 'First run should simulate an interruption mid-batch');
  assert.ok(completedAt === null, 'Interrupted run must NOT mark completed_at');
  assert.ok(maxInFlight <= 10, `Concurrency must stay <= 10, got ${maxInFlight}`);

  const sentAfterCrash = new Set(
    [...deliveries.entries()]
      .filter(([, row]) => row.state === 'sent')
      .map(([key]) => key),
  );
  assert.equal(sentAfterCrash.size, 1700, `Expected 1700 checkpointed deliveries before crash at 1750, got ${sentAfterCrash.size}`);

  // Second run: resume from notification_deliveries checkpoint
  const secondRunCalls = [];
  const summary = await runPushDeliveryBatch({
    runId: 42,
    postId: null,
    devices,
    alreadySentKeys: sentAfterCrash,
    concurrency: 10,
    db: createMockDb(),
    buildMessage: () => ({ title: 'Sadhana reminder', body: 'Your daily card is waiting.', route: '/today' }),
    sendFcm: async (token) => {
      inFlight += 1;
      if (inFlight > maxInFlight) maxInFlight = inFlight;
      await new Promise((r) => setTimeout(r, 0));
      inFlight -= 1;
      secondRunCalls.push(token);
      if (token === 'DEAD_TOKEN_2500') {
        return { ok: false, invalidToken: true, errorCode: 'UNREGISTERED' };
      }
      return { ok: true, invalidToken: false };
    },
  });

  assert.ok(completedAt !== null, 'Resumed run must mark completed_at');
  assert.equal(deliveries.size, 4000, 'Every single one of 4,000 tokens must have a delivery record');
  assert.equal(deletedTokens.length, 1, 'Dead token must be deleted exactly once');
  assert.equal(secondRunCalls.length, 4000 - sentAfterCrash.size, 'Resumed run must skip already-sent tokens with zero duplicates');
  assert.equal(summary.sent + summary.failed, 4000 - sentAfterCrash.size);
});
