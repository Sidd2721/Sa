export type AccountStatus = 'pending' | 'active' | 'suspended' | 'expired' | 'blocked';
export type ConsentKind = 'privacy' | 'terms' | 'phone_sharing' | 'reminders' | 'announcements' | 'guardian';
export type AuthGate =
  | 'sign-in'
  | 'change-password'
  | 'consent'
  | 'profile'
  | 'guardian'
  | 'pending'
  | 'blocked'
  | 'reminders'
  | 'today';
export type Gate = AuthGate;

export const PUBLIC_MOBILE_ROUTES = [
  '/sign-in',
  '/sign-up',
  '/auth/callback',
  '/auth/confirm',
  '/forgot-password',
  '/reset-password',
  '/privacy',
  '/terms',
  '/delete-account-request',
] as const;

export const SIGNED_IN_ESCAPE_ROUTES = [
  '/delete-account',
  '/settings/delete-account',
  '/sign-out',
] as const;

function normalizePathname(pathname: string): string {
  const trimmed = pathname.split('?')[0]?.trim() ?? '/';
  if (trimmed.length > 1 && trimmed.endsWith('/')) return trimmed.slice(0, -1);
  return trimmed || '/';
}

export function isPublicMobileRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return (PUBLIC_MOBILE_ROUTES as readonly string[]).includes(normalized);
}

export function isSignedInEscapeRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return (SIGNED_IN_ESCAPE_ROUTES as readonly string[]).includes(normalized);
}

export function compareAppVersions(a: string, b: string): number {
  const parse = (value: string) =>
    value
      .trim()
      .split('-')[0]!
      .split('.')
      .map((part) => {
        const parsed = Number.parseInt(part, 10);
        return Number.isFinite(parsed) ? parsed : 0;
      });
  const left = parse(a);
  const right = parse(b);
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    const lv = left[i] ?? 0;
    const rv = right[i] ?? 0;
    if (lv < rv) return -1;
    if (lv > rv) return 1;
  }
  return 0;
}

export function isVersionUpdateRequired(input: {
  currentCode: number;
  currentVersion: string;
  minCode?: number | null;
  minVersion?: string | null;
}): boolean {
  if (typeof input.minCode === 'number' && Number.isFinite(input.minCode) && input.minCode > input.currentCode) {
    return true;
  }
  if (typeof input.minVersion === 'string' && input.minVersion.trim().length > 0) {
    return compareAppVersions(input.currentVersion, input.minVersion) < 0;
  }
  return false;
}

export function formatSupportCode(userId: string | null | undefined): string | null {
  if (!userId) return null;
  const compact = userId.replace(/-/g, '').trim();
  if (!compact) return null;
  return compact.slice(0, 8).toUpperCase();
}

export type SessionSnapshot = {
  userId: string | null;
  status: AccountStatus | null;
  isOffline: boolean;
  sessionWasPreviouslyEstablished: boolean;
  mustChangePassword?: boolean;
  legalConsentVersion: string | null;
  requiredLegalConsentVersion: string;
  hasProfile: boolean;
  age: number | null;
  guardianConfirmed: boolean;
  remindersExplained: boolean;
  remindersEnabled?: boolean;
  announcementsEnabled?: boolean;
  announcementsExplained?: boolean;
  centerId?: string | null;
  batchId?: string | null;
  supportCode?: string | null;
};

/** Single ordered guard used by both apps on every start. Offline never becomes sign-out. */
export function firstGate(snapshot: SessionSnapshot): Gate {
  if (!snapshot.userId && !snapshot.sessionWasPreviouslyEstablished) return 'sign-in';
  if (snapshot.mustChangePassword) return 'change-password';
  if (snapshot.legalConsentVersion !== snapshot.requiredLegalConsentVersion) return 'consent';
  if (!snapshot.hasProfile) return 'profile';
  if (snapshot.age !== null && snapshot.age < 18 && !snapshot.guardianConfirmed) return 'guardian';
  if (snapshot.status === 'pending') return 'pending';
  if (snapshot.status === 'blocked' || snapshot.status === 'suspended' || snapshot.status === 'expired') return 'blocked';
  if (!snapshot.remindersExplained) return 'reminders';
  return 'today';
}

export type AuthProvider = 'google-native' | 'google-redirect' | 'email-password';

export function googleProvider(isAndroid: boolean): AuthProvider {
  return isAndroid ? 'google-native' : 'google-redirect';
}

export function isEmbeddedBrowser(userAgent: string): boolean {
  if (/; wv\)|FBAN|FBAV|Instagram|Line\/|WhatsApp|MicroMessenger|Snapchat|LinkedInApp/i.test(userAgent)) {
    return true;
  }
  const isIosWebKit = /(iPhone|iPad|iPod).*AppleWebKit/i.test(userAgent);
  const hasBrowserToken = /Safari\/|CriOS\/|FxiOS\/|EdgiOS\/|OPiOS\//i.test(userAgent);
  return isIosWebKit && !hasBrowserToken;
}

export type SignOutMode = 'local' | 'all-devices';

export type WriteState = 'idle' | 'saving' | 'saved' | 'queued' | 'conflict' | 'failed';

export type ReadStatus = 'loading' | 'empty' | 'error' | 'offline' | 'ready';

export type HookState<T> = {
  data: T | null;
  status: ReadStatus;
  error: string | null;
  retry: () => void;
  lockedReason?: string | null;
};

export type ReadHook<T> = HookState<T>;

export type WriteHook<TInput = void, TResult = boolean> = {
  run: (input: TInput) => Promise<TResult>;
  state: WriteState;
  error: string | null;
};
