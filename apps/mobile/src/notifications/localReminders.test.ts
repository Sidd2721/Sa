import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLocalReminderPlan,
  cancelTodaysLocalReminders,
  refreshLocalReminders,
  reminderNotificationId,
} from './localReminders.js';

test('reminderNotificationId is deterministic and unique per IST date and slot', () => {
  const id0 = reminderNotificationId('2026-12-30', 0);
  const id1 = reminderNotificationId('2026-12-30', 1);
  const id2 = reminderNotificationId('2026-12-30', 2);
  const nextDay = reminderNotificationId('2026-12-31', 0);

  assert.equal(id0, 202612300);
  assert.equal(id1, 202612301);
  assert.equal(id2, 202612302);
  assert.equal(nextDay, 202612310);
  assert.equal(new Set([id0, id1, id2, nextDay]).size, 4);
});

test('buildLocalReminderPlan schedules 19:00, 21:00, 22:30 IST for 30 days and cancels today when complete', () => {
  // 2026-12-30 14:00 IST == 2026-12-30T08:30:00Z (before all 3 slots today)
  const now = new Date('2026-12-30T08:30:00.000Z');
  const incompletePlan = buildLocalReminderPlan({
    enabled: true,
    todayComplete: false,
    now,
    daysAhead: 30,
  });
  assert.equal(incompletePlan.schedule.length, 90);
  assert.equal(incompletePlan.cancelIds.length, 0);
  assert.equal(incompletePlan.schedule[0]?.id, 202612300);
  assert.equal(incompletePlan.schedule[0]?.at.toISOString(), '2026-12-30T13:30:00.000Z');
  assert.equal(incompletePlan.schedule[1]?.at.toISOString(), '2026-12-30T15:30:00.000Z');
  assert.equal(incompletePlan.schedule[2]?.at.toISOString(), '2026-12-30T17:00:00.000Z');

  const completePlan = buildLocalReminderPlan({
    enabled: true,
    todayComplete: true,
    now,
    daysAhead: 30,
  });
  assert.deepEqual(completePlan.cancelIds, [202612300, 202612301, 202612302]);
  assert.equal(completePlan.schedule.length, 87);
  assert.equal(completePlan.schedule[0]?.id, 202612310);

  const disabledPlan = buildLocalReminderPlan({
    enabled: false,
    todayComplete: false,
    now,
    daysAhead: 30,
  });
  assert.equal(disabledPlan.schedule.length, 0);
  assert.equal(disabledPlan.cancelIds.length, 90);
});

test('refreshLocalReminders is a safe no-op on web and schedules/cancels deterministically on native Android', async () => {
  const webResult = await refreshLocalReminders(true, false, {
    isNative: () => false,
    now: () => new Date('2026-12-30T08:30:00.000Z'),
    plugin: {
      checkPermissions: async () => ({ display: 'granted' }),
      requestPermissions: async () => ({ display: 'granted' }),
      createChannel: async () => undefined,
      getPending: async () => ({ notifications: [] }),
      cancel: async () => undefined,
      schedule: async () => ({ notifications: [] }),
    },
  });
  assert.deepEqual(webResult, { scheduled: 0, cancelled: 0, permissionGranted: false });

  const cancelledBatches: number[][] = [];
  const scheduledIds: number[] = [];
  const nativeResult = await refreshLocalReminders(true, true, {
    isNative: () => true,
    now: () => new Date('2026-12-30T08:30:00.000Z'),
    plugin: {
      checkPermissions: async () => ({ display: 'prompt' }),
      requestPermissions: async () => ({ display: 'granted' }),
      createChannel: async () => undefined,
      getPending: async () => ({
        notifications: [
          { id: 202612290, title: 'Sadhana reminder', body: 'Your daily card is waiting.' },
          { id: 202612300, title: 'Sadhana reminder', body: 'Your daily card is waiting.' },
        ],
      }),
      cancel: async ({ notifications }) => {
        cancelledBatches.push(notifications.map((n) => n.id));
      },
      schedule: async ({ notifications }) => {
        scheduledIds.push(...notifications.map((n) => n.id));
        return { notifications: notifications.map((n) => ({ id: n.id })) };
      },
    },
  });

  assert.equal(nativeResult.permissionGranted, true);
  assert.equal(nativeResult.scheduled, 87);
  assert.ok(cancelledBatches.flat().includes(202612290));
  assert.ok(cancelledBatches.flat().includes(202612300));
  assert.equal(scheduledIds.includes(202612300), false);
  assert.equal(scheduledIds[0], 202612310);

  const cancelledToday = await cancelTodaysLocalReminders({
    isNative: () => true,
    now: () => new Date('2026-12-30T08:30:00.000Z'),
    plugin: {
      checkPermissions: async () => ({ display: 'granted' }),
      requestPermissions: async () => ({ display: 'granted' }),
      createChannel: async () => undefined,
      getPending: async () => ({ notifications: [] }),
      cancel: async ({ notifications }) => {
        cancelledBatches.push(notifications.map((n) => n.id));
      },
      schedule: async () => ({ notifications: [] }),
    },
  });
  assert.equal(cancelledToday, 3);
});
