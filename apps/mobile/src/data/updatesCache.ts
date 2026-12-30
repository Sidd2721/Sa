import type { CachedPost } from '@sadhana/shared';
import { syncPosts } from '@sadhana/shared';

export type UpdatesStorage = { read: (key: string) => Promise<string | null>; write: (key: string, value: string) => Promise<void> };
type Cache = { version: 1; cursor: string | null; posts: CachedPost[] };

export async function syncCachedPosts(storage: UpdatesStorage, incoming: readonly CachedPost[]): Promise<Cache> {
  const raw = await storage.read('sadhana.updates.v1');
  let previous: Cache = { version: 1, cursor: null, posts: [] };
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<Cache>;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.posts)) {
        previous = {
          version: 1,
          cursor: typeof parsed.cursor === 'string' ? parsed.cursor : null,
          posts: parsed.posts,
        };
      }
    } catch {
      previous = { version: 1, cursor: null, posts: [] };
    }
  }
  const result = syncPosts(incoming, previous.cursor);
  const byId = new Map(previous.posts.map((post) => [post.id, post]));
  for (const post of result.posts) byId.set(post.id, post);
  const next: Cache = { version: 1, cursor: result.nextCursor, posts: [...byId.values()] };
  await storage.write('sadhana.updates.v1', JSON.stringify(next));
  return next;
}
