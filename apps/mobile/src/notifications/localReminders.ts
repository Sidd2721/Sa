import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications,
  type LocalNotificationSchema,
  type PermissionStatus,
} from '@capacitor/local-notifications';
import { addDays, indiaDate, reminderPayload, type DateString } from '@sadhana/shared';

export const REMINDER_CHANNEL_ID = 'sadhana_updates';
export const REMINDER_DAYS_AHEAD = 30;
export const REMINDER_SLOTS = [
  { hour: 19, minute: 0, slotIndex: 0 },
  { hour: 21, minute: 0, slotIndex: 1 },
  { hour: 22, minute: 30, slotIndex: 2 },
] as const;

export type LocalReminderPlugin = Pick<
  typeof LocalNotifications,
  'checkPermissions' | 'requestPermissions' | 'createChannel' | 'getPending' | 'cancel' | 'schedule'
>;

export type LocalReminderDeps = {
  isNative?: () => boolean;
  now?: () => Date;
  plugin?: LocalReminderPlugin;
};

export type ScheduledReminderSpec = Readonly<{
  id: number;
  at: Date;
  title: string;
  body: string;
  dateIst: DateString;
  slotIndex: 0 | 1 | 2;
}>;

export function reminderNotificationId(dateIst: DateString, slotIndex: 0 | 1 | 2): number {
  const numericDate = Number.parseInt(dateIst.replace(/-/g, ''), 10);
  return numericDate * 10 + slotIndex;
}

function isSadhanaReminderId(id: number): boolean {
  return Number.isInteger(id) && id >= 202001010 && id <= 299912319;
}

function istDateTimeToUtcDate(dateIst: DateString, hour: number, minute: number): Date {
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return new Date(`${dateIst}T${hh}:${mm}:00+05:30`);
}

export function buildLocalReminderPlan(options: {
  enabled: boolean;
  todayComplete: boolean;
  now?: Date;
  daysAhead?: number;
}): { cancelIds: number[]; schedule: ScheduledReminderSpec[] } {
  const now = options.now ?? new Date();
  const daysAhead = options.daysAhead ?? REMINDER_DAYS_AHEAD;
  const todayIst = indiaDate(now);
  const content = reminderPayload();
  const cancelIds: number[] = [];
  const schedule: ScheduledReminderSpec[] = [];

  for (let offset = 0; offset < daysAhead; offset += 1) {
    const dateIst = addDays(todayIst, offset);
    for (const slot of REMINDER_SLOTS) {
      const id = reminderNotificationId(dateIst, slot.slotIndex);
      const at = istDateTimeToUtcDate(dateIst, slot.hour, slot.minute);
      if (!options.enabled) {
        cancelIds.push(id);
        continue;
      }
      if (offset === 0 && options.todayComplete) {
        cancelIds.push(id);
        continue;
      }
      if (at.getTime() <= now.getTime()) {
        continue;
      }
      schedule.push({
        id,
        at,
        title: content.title ?? 'Sadhana reminder',
        body: content.body ?? 'Your daily card is waiting.',
        dateIst,
        slotIndex: slot.slotIndex,
      });
    }
  }

  return { cancelIds, schedule };
}

function defaultIsNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

async function ensureReminderChannel(plugin: LocalReminderPlugin): Promise<void> {
  try {
    await plugin.createChannel({
      id: REMINDER_CHANNEL_ID,
      name: 'Sadhana updates',
      description: 'Daily sadhana reminders (7:00 PM, 9:00 PM, 10:30 PM IST)',
      importance: 4,
      visibility: 1,
    });
  } catch {
    // Channel creation can fail on older/mocked runtimes; do not block scheduling.
  }
}

export async function refreshLocalReminders(
  enabled: boolean,
  todayComplete: boolean,
  deps: LocalReminderDeps = {},
): Promise<{ scheduled: number; cancelled: number; permissionGranted: boolean }> {
  const isNative = deps.isNative ?? defaultIsNative;
  if (!isNative()) {
    return { scheduled: 0, cancelled: 0, permissionGranted: false };
  }

  const plugin = deps.plugin ?? LocalNotifications;
  const now = deps.now ? deps.now() : new Date();
  const plan = buildLocalReminderPlan({
    enabled,
    todayComplete,
    now,
    daysAhead: REMINDER_DAYS_AHEAD,
  });

  let existingIds: number[] = [];
  try {
    const pending = await plugin.getPending();
    existingIds = pending.notifications.map((n) => n.id).filter(isSadhanaReminderId);
  } catch {
    existingIds = [];
  }

  if (!enabled) {
    const idsToCancel = [...new Set([...existingIds, ...plan.cancelIds])];
    if (idsToCancel.length > 0) {
      await plugin.cancel({ notifications: idsToCancel.map((id) => ({ id })) });
    }
    return { scheduled: 0, cancelled: idsToCancel.length, permissionGranted: false };
  }

  let perm: PermissionStatus = await plugin.checkPermissions();
  if (perm.display === 'prompt' || perm.display === 'prompt-with-rationale') {
    perm = await plugin.requestPermissions();
  }
  if (perm.display !== 'granted') {
    return { scheduled: 0, cancelled: 0, permissionGranted: false };
  }

  await ensureReminderChannel(plugin);

  const idsToCancel = [...new Set([...existingIds, ...plan.cancelIds])];
  if (idsToCancel.length > 0) {
    await plugin.cancel({ notifications: idsToCancel.map((id) => ({ id })) });
  }

  if (plan.schedule.length === 0) {
    return { scheduled: 0, cancelled: idsToCancel.length, permissionGranted: true };
  }

  const notifications: LocalNotificationSchema[] = plan.schedule.map((item) => ({
    id: item.id,
    title: item.title,
    body: item.body,
    channelId: REMINDER_CHANNEL_ID,
    smallIcon: 'ic_stat_sadhana',
    autoCancel: true,
    extra: { route: '/card' },
    schedule: {
      at: item.at,
      allowWhileIdle: true,
      isExactNotification: false,
    },
  }));

  await plugin.schedule({ notifications });
  return {
    scheduled: notifications.length,
    cancelled: idsToCancel.length,
    permissionGranted: true,
  };
}

export async function cancelTodaysLocalReminders(deps: LocalReminderDeps = {}): Promise<number> {
  const isNative = deps.isNative ?? defaultIsNative;
  if (!isNative()) return 0;

  const plugin = deps.plugin ?? LocalNotifications;
  const now = deps.now ? deps.now() : new Date();
  const todayIst = indiaDate(now);
  const todayIds = REMINDER_SLOTS.map((slot) => reminderNotificationId(todayIst, slot.slotIndex));
  await plugin.cancel({ notifications: todayIds.map((id) => ({ id })) });
  return todayIds.length;
}
