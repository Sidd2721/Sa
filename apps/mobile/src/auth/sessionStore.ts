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
