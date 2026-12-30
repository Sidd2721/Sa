import { Capacitor } from '@capacitor/core';
import { PushNotifications, type ActionPerformed, type PushNotificationSchema } from '@capacitor/push-notifications';
import type { SupabaseClient } from '@supabase/supabase-js';

const TOKEN_HASH_KEY = 'sadhana.push-token-hash';
const PUSH_EVENT = 'sadhana:push-opened';

let activeClient: SupabaseClient | null = null;
let listenersAttached = false;
let registrationInFlight: Promise<boolean> | null = null;

export async function deviceTokenHash(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function saveToken(client: SupabaseClient, token: string): Promise<void> {
  const tokenHash = await deviceTokenHash(token);
  const result = await client.rpc('register_device', { p_token_hash: tokenHash, p_token: token, p_platform: 'android' });
  if (result.error) throw new Error(result.error.message);
  localStorage.setItem(TOKEN_HASH_KEY, tokenHash);
}

function openAnnouncement(notification: PushNotificationSchema | ActionPerformed): void {
  const payload = 'actionId' in notification ? notification.notification : notification;
  const data = payload.data as { route?: string; post_id?: string } | undefined;
  if (!data?.route) return;
  const target = `${data.route}${data.post_id ? `?postId=${encodeURIComponent(data.post_id)}` : ''}`;
  window.dispatchEvent(new CustomEvent(PUSH_EVENT, { detail: { route: target } }));
  if (window.location.pathname !== data.route) window.location.assign(target);
}

export async function configureConsumerPushNotifications(client: SupabaseClient): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'android') return false;
  activeClient = client;
  if (registrationInFlight) return registrationInFlight;

  registrationInFlight = (async () => {
    const permission = await PushNotifications.checkPermissions();
    const received = permission.receive === 'prompt' ? await PushNotifications.requestPermissions() : permission;
    if (received.receive !== 'granted') return false;
    await PushNotifications.createChannel({ id: 'sadhana-announcements', name: 'Sadhana announcements', description: 'Sadhana announcements and reminders', importance: 4, visibility: 1 });
    if (!listenersAttached) {
      listenersAttached = true;
      await PushNotifications.addListener('registration', ({ value }) => {
        if (activeClient) void saveToken(activeClient, value);
      });
      await PushNotifications.addListener('registrationError', ({ error }) => { console.warn('FCM registration failed', error); });
      await PushNotifications.addListener('pushNotificationReceived', (notification) => { openAnnouncement(notification); });
      await PushNotifications.addListener('pushNotificationActionPerformed', (notification) => { openAnnouncement(notification); });
    }
    await PushNotifications.register();
    return true;
  })().finally(() => {
    registrationInFlight = null;
  });

  return registrationInFlight;
}

export async function unregisterConsumerPushNotifications(client: SupabaseClient): Promise<void> {
  activeClient = null;
  const tokenHash = localStorage.getItem(TOKEN_HASH_KEY);
  if (tokenHash) {
    const result = await client.rpc('unregister_device', { p_token_hash: tokenHash });
    if (result.error) console.warn('FCM token removal failed', result.error.message);
    localStorage.removeItem(TOKEN_HASH_KEY);
  }
  if (Capacitor.getPlatform() === 'android') {
    try { await PushNotifications.unregister(); }
    catch (cause) { console.warn('FCM native unregister failed after server removal', cause); }
  }
}

export const pushOpenedEventName = PUSH_EVENT;
