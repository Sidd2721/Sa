export type AccountStatus = 'pending' | 'active' | 'suspended' | 'expired' | 'blocked';
export type ConsentKind = 'privacy' | 'terms' | 'phone_sharing' | 'reminders' | 'guardian';
export type Gate = 'sign-in' | 'consent' | 'profile' | 'guardian' | 'pending' | 'blocked' | 'reminders' | 'today';

export type SessionSnapshot = {
  userId: string | null;
  status: AccountStatus | null;
  isOffline: boolean;
  sessionWasPreviouslyEstablished: boolean;
  legalConsentVersion: string | null;
  requiredLegalConsentVersion: string;
  hasProfile: boolean;
  age: number | null;
  guardianConfirmed: boolean;
  remindersExplained: boolean;
};

/** Single ordered guard used by both apps on every start. Offline never becomes sign-out. */
export function firstGate(snapshot: SessionSnapshot): Gate {
  if (!snapshot.userId && !snapshot.sessionWasPreviouslyEstablished) return 'sign-in';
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
  return /; wv\)|\bVersion\/[^;]+ Mobile.*Safari|FBAN|FBAV|Instagram|Line\//i.test(userAgent);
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
