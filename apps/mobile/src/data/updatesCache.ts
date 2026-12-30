import type { CachedPost } from '@sadhana/shared';
import { syncPosts } from '@sadhana/shared';

export type UpdatesStorage = { read: (key: string) => Promise<string | null>; write: (key: string, value: string) => Promise<void> };
export type UserUpdatesCache = {
  version: 1;
  cursor: string | null;
  centerId?: string | null;
  batchId?: string | null;
  posts: CachedPost[];
};

const LEGACY_KEY = 'sadhana.updates.v1';

export function userUpdatesCacheKey(userId: string): string {
  return `sadhana.updates.v1.${userId}`;
}

export const browserUpdatesStorage: UpdatesStorage = {
  read: async (key) => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  write: async (key, value) => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
    } catch {
      // Ignore quota errors cleanly.
    }
  },
};

function parseCache(raw: string | null): UserUpdatesCache {
  const empty: UserUpdatesCache = { version: 1, cursor: null, centerId: null, batchId: null, posts: [] };
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as Partial<UserUpdatesCache>;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.posts)) {
      return {
        version: 1,
        cursor: typeof parsed.cursor === 'string' ? parsed.cursor : null,
        centerId: typeof parsed.centerId === 'string' ? parsed.centerId : null,
        batchId: typeof parsed.batchId === 'string' ? parsed.batchId : null,
        posts: parsed.posts,
      };
    }
    return empty;
  } catch {
    return empty;
  }
}

export async function syncCachedPosts(storage: UpdatesStorage, incoming: readonly CachedPost[]): Promise<UserUpdatesCache> {
  const previous = parseCache(await storage.read(LEGACY_KEY));
  const result = syncPosts(incoming, previous.cursor);
  const byId = new Map(previous.posts.map((post) => [post.id, post]));
  for (const post of result.posts) byId.set(post.id, post);
  const next: UserUpdatesCache = { version: 1, cursor: result.nextCursor, posts: [...byId.values()] };
  await storage.write(LEGACY_KEY, JSON.stringify(next));
  return next;
}

export async function readUserUpdatesCache(storage: UpdatesStorage, userId: string): Promise<UserUpdatesCache> {
  if (!userId) return { version: 1, cursor: null, centerId: null, batchId: null, posts: [] };
  return parseCache(await storage.read(userUpdatesCacheKey(userId)));
}

export async function readUserCachedPosts(storage: UpdatesStorage, userId: string): Promise<readonly CachedPost[]> {
  return (await readUserUpdatesCache(storage, userId)).posts;
}

export async function syncUserCachedPosts(
  storage: UpdatesStorage,
  userId: string,
  incoming: readonly CachedPost[],
  scope?: { centerId?: string | null; batchId?: string | null },
): Promise<UserUpdatesCache> {
  if (!userId) return { version: 1, cursor: null, centerId: null, batchId: null, posts: [] };
  const key = userUpdatesCacheKey(userId);
  const existing = parseCache(await storage.read(key));
  const nextCenter = scope?.centerId ?? existing.centerId ?? null;
  const nextBatch = scope?.batchId ?? existing.batchId ?? null;
  const scopeChanged =
    (scope?.centerId !== undefined && existing.centerId !== null && existing.centerId !== scope.centerId) ||
    (scope?.batchId !== undefined && existing.batchId !== null && existing.batchId !== scope.batchId);

  const previous = scopeChanged
    ? { version: 1 as const, cursor: null, centerId: nextCenter, batchId: nextBatch, posts: [] as CachedPost[] }
    : existing;

  const result = syncPosts(incoming, previous.cursor);
  const byId = new Map(previous.posts.map((post) => [post.id, post]));
  for (const post of result.posts) {
    const prev = byId.get(post.id);
    const acked = post.acked ?? prev?.acked;
    byId.set(post.id, {
      ...post,
      ...(acked !== undefined ? { acked } : {}),
    });
  }
  const next: UserUpdatesCache = {
    version: 1,
    cursor: result.nextCursor,
    centerId: nextCenter,
    batchId: nextBatch,
    posts: [...byId.values()].sort((a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt)),
  };
  await storage.write(key, JSON.stringify(next));
  return next;
}

export async function upsertUserCachedPost(
  storage: UpdatesStorage,
  userId: string,
  post: CachedPost,
): Promise<UserUpdatesCache> {
  if (!userId) return { version: 1, cursor: null, centerId: null, batchId: null, posts: [] };
  const key = userUpdatesCacheKey(userId);
  const existing = parseCache(await storage.read(key));
  const byId = new Map(existing.posts.map((item) => [item.id, item]));
  const prev = byId.get(post.id);
  const acked = post.acked ?? prev?.acked;
  byId.set(post.id, {
    ...post,
    ...(acked !== undefined ? { acked } : {}),
  });
  const next: UserUpdatesCache = {
    ...existing,
    posts: [...byId.values()].sort((a, b) => Date.parse(b.publishAt) - Date.parse(a.publishAt)),
  };
  await storage.write(key, JSON.stringify(next));
  return next;
}
