export type QueueConflict = Readonly<{
  serverVersion?: number | undefined;
  serverEntry?: Record<string, unknown> | undefined;
  message?: string | undefined;
}>;

export type QueueItem<T> = {
  id: string;
  userId: string;
  createdAt: string;
  attempts: number;
  payload: T;
  nextRetryAt?: string | undefined;
  lastError?: string | null | undefined;
  lockedReason?: string | null | undefined;
  conflict?: QueueConflict | null | undefined;
  nonRetryable?: boolean | undefined;
  updateRequired?: boolean | undefined;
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
  constructor(
    private readonly storage: QueueStorage,
    private readonly key: string = 'sadhana.offline-queue.v1',
  ) {}

  private async read(): Promise<PersistedQueue<T>> {
    const raw = await this.storage.read(this.key);
    if (!raw) return { version: 1, items: [] };
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedQueue<T>>;
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) return { version: 1, items: [] };
      const validItems = parsed.items.filter(
        (candidate): candidate is QueueItem<T> =>
          Boolean(candidate) &&
          typeof candidate === 'object' &&
          typeof candidate.id === 'string' &&
          typeof candidate.userId === 'string' &&
          'payload' in candidate,
      );
      return { version: 1, items: validItems };
    } catch { return { version: 1, items: [] }; }
  }

  private async write(queue: PersistedQueue<T>): Promise<void> { await this.storage.write(this.key, JSON.stringify(queue)); }

  async enqueue(userId: string, payload: T, id: string = crypto.randomUUID()): Promise<QueueItem<T>> {
    const queue = await this.read();
    const item: QueueItem<T> = { id, userId, createdAt: new Date().toISOString(), attempts: 0, payload };
    const existingIndex = queue.items.findIndex((candidate) => candidate.userId === userId && candidate.id === id);
    if (existingIndex >= 0) {
      queue.items[existingIndex] = item;
    } else {
      queue.items.push(item);
    }
    await this.write(queue);
    return item;
  }

  async forUser(userId: string): Promise<readonly QueueItem<T>[]> {
    return (await this.read()).items.filter((item) => item.userId === userId);
  }

  async markAttempt(userId: string, id: string): Promise<QueueItem<T> | undefined> {
    const queue = await this.read();
    const item = queue.items.find((candidate) => candidate.userId === userId && candidate.id === id);
    if (!item) return undefined;
    item.attempts += 1;
    await this.write(queue);
    return item;
  }

  async recordFailure(
    userId: string,
    id: string,
    details: {
      error: string;
      lockedReason?: string | null;
      backoffMs?: number;
      conflict?: QueueConflict | null;
      nonRetryable?: boolean;
      updateRequired?: boolean;
      now?: Date;
    },
  ): Promise<QueueItem<T> | undefined> {
    const queue = await this.read();
    const item = queue.items.find((candidate) => candidate.userId === userId && candidate.id === id);
    if (!item) return undefined;
    item.attempts += 1;
    item.lastError = details.error;
    if (details.lockedReason !== undefined) item.lockedReason = details.lockedReason;
    if (details.conflict !== undefined) item.conflict = details.conflict;
    if (details.nonRetryable !== undefined) item.nonRetryable = details.nonRetryable;
    if (details.updateRequired !== undefined) item.updateRequired = details.updateRequired;
    if (!details.nonRetryable && typeof details.backoffMs === 'number' && details.backoffMs > 0) {
      const baseTime = (details.now ?? new Date()).getTime();
      item.nextRetryAt = new Date(baseTime + details.backoffMs).toISOString();
    } else if (details.nonRetryable) {
      delete item.nextRetryAt;
    }
    await this.write(queue);
    return item;
  }

  async removeAfterConfirmed(userId: string, id: string): Promise<void> {
    const queue = await this.read();
    queue.items = queue.items.filter((item) => !(item.userId === userId && item.id === id));
    await this.write(queue);
  }
}

export function computeBackoffMs(attempts: number): number {
  const safeAttempts = Math.max(0, Math.min(attempts, 10));
  return Math.min(30 * 60_000, 2_000 * 2 ** safeAttempts);
}

/**
 * Returns true only for connectivity/transport failures that merit queueing
 * offline. Validation, schema-version, lock, conflict, and auth errors must
 * surface immediately and never enter a silent retry loop.
 */
export function isNetworkSaveError(cause: unknown): boolean {
  if (!cause) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const status = typeof cause === 'object' && 'status' in cause ? Number((cause as { status?: unknown }).status) : NaN;
    if (Number.isNaN(status) || status === 0) return true;
  }
  const message =
    cause instanceof Error
      ? cause.message
      : typeof cause === 'object' && 'message' in cause
        ? String((cause as { message: unknown }).message ?? '')
        : String(cause);
  const lower = message.toLowerCase();

  if (
    lower.includes('validation') ||
    lower.includes('invalid') ||
    lower.includes('must be between') ||
    lower.includes('out of range') ||
    lower.includes('please update') ||
    lower.includes('update the app') ||
    lower.includes('schema_version') ||
    lower.includes('unsupported_schema') ||
    lower.includes('conflict') ||
    lower.includes('newer version') ||
    lower.includes('historical_date_read_only') ||
    lower.includes('app_update_required') ||
    lower.includes('409') ||
    lower.includes('422') ||
    lower.includes('423') ||
    lower.includes('426') ||
    lower.includes('locked') ||
    lower.includes('401') ||
    lower.includes('403')
  ) {
    return false;
  }

  return (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed') ||
    lower.includes('err_network') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('etimedout') ||
    lower.includes('econnreset') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('timeout') ||
    lower.includes('offline')
  );
}

export type DrainSaveResult = Readonly<{
  ok: boolean;
  version?: number | undefined;
  conflict?: boolean | undefined;
  serverVersion?: number | undefined;
  serverEntry?: Record<string, unknown> | undefined;
  lockedReason?: string | null | undefined;
  nonRetryable?: boolean | undefined;
  updateRequired?: boolean | undefined;
  validationErrors?: Record<string, string> | undefined;
  error?: string | undefined;
}>;

export type DrainSummary = Readonly<{
  attempted: number;
  synced: number;
  conflicted: number;
  locked: number;
  failed: number;
  remaining: number;
}>;

export async function drainOfflineQueue<T>(options: {
  userId: string;
  queue: PersistentOfflineQueue<T>;
  saveCard: (payload: T) => Promise<DrainSaveResult>;
  now?: Date;
  respectBackoff?: boolean;
}): Promise<DrainSummary> {
  const { userId, queue, saveCard, now = new Date(), respectBackoff = true } = options;
  if (!userId) {
    return { attempted: 0, synced: 0, conflicted: 0, locked: 0, failed: 0, remaining: 0 };
  }
  const items = await queue.forUser(userId);
  let attempted = 0;
  let synced = 0;
  let conflicted = 0;
  let locked = 0;
  let failed = 0;

  for (const item of items) {
    if (item.conflict || item.nonRetryable) continue;
    if (respectBackoff && item.nextRetryAt && Date.parse(item.nextRetryAt) > now.getTime()) continue;

    attempted += 1;
    let result: DrainSaveResult;
    try {
      result = await saveCard(item.payload);
    } catch (cause) {
      result = { ok: false, error: cause instanceof Error ? cause.message : 'Unable to send queued card.' };
    }

    if (result.ok) {
      await queue.removeAfterConfirmed(userId, item.id);
      synced += 1;
      continue;
    }

    if (result.conflict) {
      if (result.nonRetryable || result.updateRequired) {
      await queue.recordFailure(userId, item.id, {
        error: result.error ?? (result.updateRequired ? 'Please update the app to save this card.' : 'Unable to save queued card.'),
        nonRetryable: true,
        ...(result.updateRequired !== undefined ? { updateRequired: result.updateRequired } : {}),
        now,
      });
      failed += 1;
      continue;
    }

    await queue.recordFailure(userId, item.id, {
        error: result.error ?? 'A newer version exists on the server.',
        conflict: {
          serverVersion: result.serverVersion,
          serverEntry: result.serverEntry,
          message: result.error,
        },
        now,
      });
      conflicted += 1;
      continue;
    }

    if (result.lockedReason) {
      if (result.nonRetryable || result.updateRequired) {
      await queue.recordFailure(userId, item.id, {
        error: result.error ?? (result.updateRequired ? 'Please update the app to save this card.' : 'Unable to save queued card.'),
        nonRetryable: true,
        ...(result.updateRequired !== undefined ? { updateRequired: result.updateRequired } : {}),
        now,
      });
      failed += 1;
      continue;
    }

    await queue.recordFailure(userId, item.id, {
        error: result.error ?? result.lockedReason,
        lockedReason: result.lockedReason,
        backoffMs: computeBackoffMs(item.attempts + 1),
        now,
      });
      locked += 1;
      continue;
    }

    if (result.nonRetryable || result.updateRequired) {
      await queue.recordFailure(userId, item.id, {
        error: result.error ?? (result.updateRequired ? 'Please update the app to save this card.' : 'Unable to save queued card.'),
        nonRetryable: true,
        ...(result.updateRequired !== undefined ? { updateRequired: result.updateRequired } : {}),
        now,
      });
      failed += 1;
      continue;
    }

    await queue.recordFailure(userId, item.id, {
      error: result.error ?? 'Unable to sync right now.',
      backoffMs: computeBackoffMs(item.attempts + 1),
      now,
    });
    failed += 1;
  }

  const remaining = (await queue.forUser(userId)).length;
  return { attempted, synced, conflicted, locked, failed, remaining };
}

export type HydratedTodayCard = Readonly<{
  saved: boolean;
  entry: Record<string, unknown> | null;
  isComplete: boolean;
  clientVersion: number;
}>;

export function normalizeTodayCardRow(row: unknown): HydratedTodayCard {
  if (!row || typeof row !== 'object') {
    return { saved: false, entry: null, isComplete: false, clientVersion: 0 };
  }
  const raw = row as {
    entry?: unknown;
    is_complete?: unknown;
    client_version?: unknown;
  };
  const entry =
    raw.entry && typeof raw.entry === 'object' && !Array.isArray(raw.entry)
      ? (raw.entry as Record<string, unknown>)
      : null;
  const clientVersion =
    typeof raw.client_version === 'number' && Number.isFinite(raw.client_version) && raw.client_version >= 0
      ? raw.client_version
      : 0;
  return {
    saved: true,
    entry,
    isComplete: raw.is_complete === true,
    clientVersion,
  };
}
