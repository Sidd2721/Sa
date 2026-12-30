import { registerPlugin } from '@capacitor/core';

export interface SecureStorage {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export type SignOutMode = 'local' | 'all-devices';

export class SessionStore {
  readonly androidBackupExcluded = true;
  constructor(private readonly storage: SecureStorage, private readonly allDevicesSignOut: () => Promise<void>) {}

  private key(userId: string): string { return `sadhana.refresh-token.${userId}`; }
  async saveRefreshToken(userId: string, refreshToken: string): Promise<void> { await this.storage.set(this.key(userId), refreshToken); }
  async getRefreshToken(userId: string): Promise<string | null> { return this.storage.get(this.key(userId)); }
  async signOut(userId: string, mode: SignOutMode): Promise<void> {
    if (mode === 'all-devices') await this.allDevicesSignOut();
    await this.storage.remove(this.key(userId));
  }
}

export class MemorySecureStorage implements SecureStorage {
  private readonly values = new Map<string, string>();
  get(key: string): Promise<string | null> { return Promise.resolve(this.values.get(key) ?? null); }
  set(key: string, value: string): Promise<void> { this.values.set(key, value); return Promise.resolve(); }
  remove(key: string): Promise<void> { this.values.delete(key); return Promise.resolve(); }
}

type NativeSecureStoragePlugin = {
  get(options: { key: string }): Promise<{ value: string | null; corrupted?: boolean }>;
  set(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
};

const nativeSecurePlugin = registerPlugin<NativeSecureStoragePlugin>('SadhanaSecureStorage');

export class NativeSecureStorage implements SecureStorage {
  async get(key: string): Promise<string | null> {
    const result = await nativeSecurePlugin.get({ key });
    if (result?.corrupted) {
      throw new Error('SECURE_STORAGE_CORRUPTED');
    }
    return result?.value ?? null;
  }

  async set(key: string, value: string): Promise<void> {
    await nativeSecurePlugin.set({ key, value });
  }

  async remove(key: string): Promise<void> {
    await nativeSecurePlugin.remove({ key });
  }
}

export type StorageLike = {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export function isSupabaseAuthStorageKey(key: string): boolean {
  return /^sb-.*-auth-token/i.test(key) || key === 'sadhana.auth.token';
}

export async function migrateLegacySupabaseSession(
  secureStorage: SecureStorage,
  localStorageRef: StorageLike | undefined = typeof localStorage !== 'undefined' ? localStorage : undefined,
): Promise<boolean> {
  if (!localStorageRef) return false;
  const keysToMigrate: string[] = [];
  for (let i = 0; i < localStorageRef.length; i += 1) {
    const key = localStorageRef.key(i);
    if (key && isSupabaseAuthStorageKey(key)) keysToMigrate.push(key);
  }
  let migrated = false;
  for (const key of keysToMigrate) {
    const raw = localStorageRef.getItem(key);
    if (raw === null) continue;
    const existing = await secureStorage.get(key).catch(() => null);
    if (!existing) {
      await secureStorage.set(key, raw);
    }
    localStorageRef.removeItem(key);
    migrated = true;
  }
  return migrated;
}

export type SupabaseStorageAdapter = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export function createSupabaseStorageAdapter(options: {
  isNative: boolean;
  secureStorage: SecureStorage;
  localStorageRef?: StorageLike | undefined;
  onCorruptedStorage?: () => void;
}): SupabaseStorageAdapter {
  const { isNative, secureStorage, localStorageRef, onCorruptedStorage } = options;

  const clearAuthMarkerOnly = (): void => {
    if (!localStorageRef) return;
    try {
      localStorageRef.removeItem('sadhana.session-established');
      const authKeys: string[] = [];
      for (let i = 0; i < localStorageRef.length; i += 1) {
        const candidate = localStorageRef.key(i);
        if (candidate && isSupabaseAuthStorageKey(candidate)) authKeys.push(candidate);
      }
      for (const k of authKeys) localStorageRef.removeItem(k);
    } catch {
      // Never throw during recovery cleanup.
    }
  };

  return {
    async getItem(key: string): Promise<string | null> {
      if (isNative) {
        try {
          return await secureStorage.get(key);
        } catch {
          await secureStorage.remove(key).catch(() => undefined);
          clearAuthMarkerOnly();
          onCorruptedStorage?.();
          return null;
        }
      }
      if (!localStorageRef) return null;
      try {
        return localStorageRef.getItem(key);
      } catch {
        clearAuthMarkerOnly();
        onCorruptedStorage?.();
        return null;
      }
    },

    async setItem(key: string, value: string): Promise<void> {
      if (isNative) {
        try {
          await secureStorage.set(key, value);
        } catch {
          // Ignore storage write errors cleanly without crashing UI.
        }
        return;
      }
      try {
        localStorageRef?.setItem(key, value);
      } catch {
        // Ignore quota/private-mode errors cleanly.
      }
    },

    async removeItem(key: string): Promise<void> {
      if (isNative) {
        await secureStorage.remove(key).catch(() => undefined);
      }
      try {
        localStorageRef?.removeItem(key);
      } catch {
        // Ignore removal errors cleanly.
      }
    },
  };
}
