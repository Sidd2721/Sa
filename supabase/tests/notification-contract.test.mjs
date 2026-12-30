import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('notification schema has token removal, delivery evidence and staff audience boundaries', async () => {
  const sql = await readFile(new URL('../migrations/202612290009_notifications.sql', import.meta.url), 'utf8');
  assert.match(sql, /create table if not exists public\.notification_deliveries/);
  assert.match(sql, /create or replace function public\.unregister_device/);
  assert.match(sql, /create or replace function public\.create_announcement/);
  assert.match(sql, /private\.is_staff_aal2\(\)/);
  assert.match(sql, /in_charge/);
  assert.match(sql, /personal_push_content_forbidden/);
});

test('push workers use backend-only FCM credentials, consent and deduplication', async () => {
  const push = await readFile(new URL('../functions/send-push/index.ts', import.meta.url), 'utf8');
  const reminders = await readFile(new URL('../functions/send-reminders/index.ts', import.meta.url), 'utf8');
  for (const source of [push, reminders]) {
    assert.match(source, /FIREBASE_SERVICE_ACCOUNT_JSON/);
    assert.match(source, /push_runs/);
    assert.match(source, /device_tokens/);
    assert.match(source, /consents/);
    assert.match(source, /invalidToken/);
  }
  assert.match(push, /x-cron-secret/);
  assert.match(push, /current_staff_context/);
  assert.match(reminders, /13:30/);
  assert.match(reminders, /15:30/);
  assert.match(reminders, /17:00/);
  assert.doesNotMatch(push, /select\([^)]*full_name/);
  assert.doesNotMatch(push, /select\([^)]*score/);
});

test('android client registers, refreshes, opens and unregisters device tokens', async () => {
  const source = await readFile(new URL('../../apps/mobile/src/notifications/pushRegistration.ts', import.meta.url), 'utf8');
  assert.match(source, /requestPermissions/);
  assert.match(source, /register_device/);
  assert.match(source, /registration/);
  assert.match(source, /unregister_device/);
  assert.match(source, /announcements/);
});
