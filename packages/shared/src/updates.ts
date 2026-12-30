export type CachedPost = Readonly<{
  id: string;
  channelId?: string | null;
  title: string;
  body: string;
  linkUrl?: string | null;
  updatedAt: string;
  publishAt: string;
  deleted: boolean;
  acked?: boolean;
}>;

export function syncPosts(posts: readonly CachedPost[], cursor: string | null, overlapSeconds = 60): { posts: readonly CachedPost[]; nextCursor: string | null } {
  const threshold = cursor ? new Date(new Date(cursor).getTime() - overlapSeconds * 1000).getTime() : Number.NEGATIVE_INFINITY;
  const changed = posts
    .filter((post) => Math.max(Date.parse(post.updatedAt), Date.parse(post.publishAt)) >= threshold)
    .map((post) => post.deleted ? { ...post, title: '[deleted]', body: '', linkUrl: null } : post)
    .sort((a, b) => Math.max(Date.parse(a.updatedAt), Date.parse(a.publishAt)) - Math.max(Date.parse(b.updatedAt), Date.parse(b.publishAt)));
  const max = changed.reduce((latest, post) => Math.max(latest, Date.parse(post.updatedAt), Date.parse(post.publishAt)), cursor ? Date.parse(cursor) : Number.NEGATIVE_INFINITY);
  return { posts: changed, nextCursor: Number.isFinite(max) ? new Date(max).toISOString() : cursor };
}

export type ReminderCandidate = Readonly<{ userId: string; remindersEnabled: boolean; active: boolean; completeToday: boolean }>;

export function reminderRecipients(rows: readonly ReminderCandidate[]): readonly string[] {
  return rows.filter((row) => row.active && row.remindersEnabled && !row.completeToday).map((row) => row.userId);
}

export function reminderPayload(): Readonly<Record<string, string>> {
  return { title: 'Sadhana reminder', body: 'Your daily card is waiting.' };
}
