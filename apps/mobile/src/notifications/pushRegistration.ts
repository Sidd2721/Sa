import type { SupabaseClient } from '@supabase/supabase-js';

const TOKEN_HASH_KEY = 'sadhana.push-token-hash';
const PENDING_ROUTE_KEY = 'sadhana.pending-push-route';
const PUSH_EVENT = 'sadhana:push-opened';

export const ANDROID_UPDATES_CHANNEL_ID = 'sadhana_updates';
export const ANDROID_ANNOUNCEMENTS_CHANNEL_ID = 'sadhana-announcements';

let inMemoryPendingRoute: string | null = null;

export async function deviceTokenHash(token: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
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

/**
 * Version 1 uses on-device local notifications (`localReminders.ts`) for daily reminders
 * and intentionally disables Firebase Cloud Messaging (FCM) registration on startup.
 */
export async function registerStartupPushListeners(_client?: SupabaseClient | null): Promise<void> {
  return undefined;
}

export async function configureConsumerPushNotifications(_client: SupabaseClient): Promise<boolean> {
  return false;
}

export async function unregisterConsumerPushNotifications(client: SupabaseClient): Promise<void> {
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
}

export const pushOpenedEventName = PUSH_EVENT;
