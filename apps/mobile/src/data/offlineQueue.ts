export type QueueItem<T> = {
  id: string;
  userId: string;
  createdAt: string;
  attempts: number;
  payload: T;
};

export class OfflineQueue<T> {
  private readonly items = new Map<string, QueueItem<T>>();

  enqueue(userId: string, payload: T, id: string = crypto.randomUUID()): QueueItem<T> {
    const item = { id, userId, createdAt: new Date().toISOString(), attempts: 0, payload };
    this.items.set(`${userId}:${id}`, item);
    return item;
  }

  forUser(userId: string): readonly QueueItem<T>[] {
    return [...this.items.values()].filter((item) => item.userId === userId);
  }

  markAttempt(userId: string, id: string): QueueItem<T> | undefined {
    const key = `${userId}:${id}`;
    const item = this.items.get(key);
    if (!item) return undefined;
    const next = { ...item, attempts: item.attempts + 1 };
    this.items.set(key, next);
    return next;
  }

  removeAfterConfirmed(userId: string, id: string): void {
    this.items.delete(`${userId}:${id}`);
  }
}

export interface QueueStorage {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
}

type PersistedQueue<T> = { version: 1; items: QueueItem<T>[] };

/** Versioned persistence boundary used by native secure/local storage adapters. */
export class PersistentOfflineQueue<T> {
  private readonly key = 'sadhana.offline-queue.v1';
  constructor(private readonly storage: QueueStorage) {}

  private async read(): Promise<PersistedQueue<T>> {
    const raw = await this.storage.read(this.key);
    if (!raw) return { version: 1, items: [] };
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedQueue<T>>;
      if (parsed.version !== 1 || !Array.isArray(parsed.items)) return { version: 1, items: [] };
      return { version: 1, items: parsed.items };
    } catch { return { version: 1, items: [] }; }
  }

  private async write(queue: PersistedQueue<T>): Promise<void> { await this.storage.write(this.key, JSON.stringify(queue)); }

  async enqueue(userId: string, payload: T, id: string = crypto.randomUUID()): Promise<QueueItem<T>> {
    const queue = await this.read();
    const item = { id, userId, createdAt: new Date().toISOString(), attempts: 0, payload };
    queue.items.push(item);
    await this.write(queue);
    return item;
  }

  async forUser(userId: string): Promise<readonly QueueItem<T>[]> { return (await this.read()).items.filter((item) => item.userId === userId); }

  async markAttempt(userId: string, id: string): Promise<QueueItem<T> | undefined> {
    const queue = await this.read();
    const item = queue.items.find((candidate) => candidate.userId === userId && candidate.id === id);
    if (!item) return undefined;
    item.attempts += 1;
    await this.write(queue);
    return item;
  }

  async removeAfterConfirmed(userId: string, id: string): Promise<void> {
    const queue = await this.read();
    queue.items = queue.items.filter((item) => !(item.userId === userId && item.id === id));
    await this.write(queue);
  }
}
