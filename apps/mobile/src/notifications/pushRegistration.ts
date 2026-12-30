import { Capacitor } from '@capacitor/core';
import { PushNotifications, type ActionPerformed, type PushNotificationSchema } from '@capacitor/push-notifications';
import type { SupabaseClient } from '@supabase/supabase-js';

const TOKEN_HASH_KEY = 'sadhana.push-token-hash';
const PENDING_ROUTE_KEY = 'sadhana.pending-push-route';
const PUSH_EVENT = 'sadhana:push-opened';

export const ANDROID_UPDATES_CHANNEL_ID = 'sadhana_updates';
export const ANDROID_ANNOUNCEMENTS_CHANNEL_ID = 'sadhana-announcements';

let activeClient: SupabaseClient | null = null;
let listenersAttached = false;
let registrationInFlight: Promise<boolean> | null = null;
let inMemoryPendingRoute: string | null = null;

export async function deviceTokenHash(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function saveToken(client: SupabaseClient, token: string): Promise<void> {
  const tokenHash = await deviceTokenHash(token);
  const result = await client.rpc('register_device', { p_token_hash: tokenHash, p_token: token, p_platform: 'android' });
  if (result.error) throw new Error(result.error.message);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(TOKEN_HASH_KEY, tokenHash);
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function extractPushTarget(data: Record<string, unknown> | undefined): string | null {
  if (!data) return null;
  const rawRoute = typeof data.route === 'string' ? data.route.trim() : '';
  const postId = typeof data.post_id === 'string'
    ? data.post_id.trim()
    : typeof data.postId === 'string'
      ? data.postId.trim()
      : '';

  if (rawRoute.startsWith('/announcements/')) {
    const id = rawRoute.slice('/announcements/'.length).split('?')[0]?.trim();
    if (id) return `/announcements?postId=${encodeURIComponent(id)}`;
  }

  if (rawRoute) {
    if (postId && !rawRoute.includes('postId=')) {
      const sep = rawRoute.includes('?') ? '&' : '?';
      return `${rawRoute}${sep}postId=${encodeURIComponent(postId)}`;
    }
    return rawRoute;
  }

  if (postId) {
    return `/announcements?postId=${encodeURIComponent(postId)}`;
  }
  return null;
}

export function recordPendingPushRoute(route: string): void {
  inMemoryPendingRoute = route;
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(PENDING_ROUTE_KEY, route);
  } catch {
    // Ignore storage errors cleanly.
  }
}

export function consumePendingPushRoute(): string | null {
  let target = inMemoryPendingRoute;
  inMemoryPendingRoute = null;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const stored = sessionStorage.getItem(PENDING_ROUTE_KEY);
      if (stored) {
        sessionStorage.removeItem(PENDING_ROUTE_KEY);
        target = target ?? stored;
      }
    }
  } catch {
    // Ignore storage errors cleanly.
  }
  return target;
}

function handleNotificationNavigation(notification: PushNotificationSchema | ActionPerformed, navigate: boolean): void {
  const payload = 'actionId' in notification ? notification.notification : notification;
  const target = extractPushTarget(payload.data as Record<string, unknown> | undefined);
  if (!target) return;
  if (navigate) {
    recordPendingPushRoute(target);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PUSH_EVENT, { detail: { route: target } }));
    if (navigate && window.location.pathname + window.location.search !== target) {
      window.history.pushState(null, '', target);
      window.dispatchEvent(new Event('sadhana:navigate'));
    }
  }
}

export async function ensureAndroidNotificationChannels(): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  await Promise.all([
    PushNotifications.createChannel({
      id: ANDROID_UPDATES_CHANNEL_ID,
      name: 'Sadhana updates',
      description: 'Daily sadhana reminders and center announcements',
      importance: 4,
      visibility: 1,
    }),
    PushNotifications.createChannel({
      id: ANDROID_ANNOUNCEMENTS_CHANNEL_ID,
      name: 'Sadhana announcements',
      description: 'Center and batch announcements',
      importance: 4,
      visibility: 1,
    }),
  ]);
}

/**
 * Registers notification channels and tap listeners at app startup so closed-app notification
 * taps route to `/announcements?postId=...` even before consent/permission registration completes.
 */
export async function registerStartupPushListeners(client?: SupabaseClient | null): Promise<void> {
  if (client) activeClient = client;
  if (Capacitor.getPlatform() !== 'android') return;
  try {
    await ensureAndroidNotificationChannels();
  } catch (cause) {
    console.warn('Notification channel creation failed', cause);
  }
  if (listenersAttached) return;
  listenersAttached = true;
  await PushNotifications.addListener('registration', ({ value }) => {
    if (activeClient) void saveToken(activeClient, value);
  });
  await PushNotifications.addListener('registrationError', ({ error }) => {
    console.warn('FCM registration failed', error);
  });
  await PushNotifications.addListener('pushNotificationReceived', (notification) => {
    handleNotificationNavigation(notification, false);
  });
  await PushNotifications.addListener('pushNotificationActionPerformed', (notification) => {
    handleNotificationNavigation(notification, true);
  });
}

export async function configureConsumerPushNotifications(client: SupabaseClient): Promise<boolean> {
  activeClient = client;
  if (Capacitor.getPlatform() !== 'android') return false;
  if (registrationInFlight) return registrationInFlight;

  registrationInFlight = (async () => {
    await registerStartupPushListeners(client);
    const permission = await PushNotifications.checkPermissions();
    const received = permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale'
      ? await PushNotifications.requestPermissions()
      : permission;
    if (received.receive !== 'granted') {
      // TOP-UP F: app continues cleanly when Android 13+ notification permission is refused.
      return false;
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
  let tokenHash: string | null = null;
  try {
    if (typeof localStorage !== 'undefined') tokenHash = localStorage.getItem(TOKEN_HASH_KEY);
  } catch {
    tokenHash = null;
  }
  if (tokenHash) {
    const result = await client.rpc('unregister_device', { p_token_hash: tokenHash });
    if (result.error) console.warn('FCM token removal failed', result.error.message);
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(TOKEN_HASH_KEY);
    } catch {
      // Ignore storage errors cleanly.
    }
  }
  if (Capacitor.getPlatform() === 'android') {
    try { await PushNotifications.unregister(); }
    catch (cause) { console.warn('FCM native unregister failed after server removal', cause); }
  }
}

export const pushOpenedEventName = PUSH_EVENT;
