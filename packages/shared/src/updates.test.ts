import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { reminderPayload, reminderRecipients, syncPosts, type CachedPost } from './updates.js';

const post = (id: string, updatedAt: string, publishAt = updatedAt, deleted = false): CachedPost => ({ id, title: `title-${id}`, body: `body-${id}`, updatedAt, publishAt, deleted });

describe('updates delta sync and reminders', () => {
  it('uses a 60 second overlap and clears deleted content', () => {
    const result = syncPosts([
      post('old', '2026-12-29T06:59:30Z'),
      post('scheduled', '2026-12-29T06:00:00Z', '2026-12-29T07:00:00Z'),
      post('deleted', '2026-12-29T07:00:10Z', '2026-12-29T07:00:10Z', true),
    ], '2026-12-29T07:00:00Z');
    assert.deepEqual(result.posts.map((item) => item.id), ['old', 'scheduled', 'deleted']);
    assert.equal(result.posts[2]?.body, '');
    assert.equal(result.nextCursor, '2026-12-29T07:00:10.000Z');
  });

  it('never sends names or scores in reminder payloads', () => {
    assert.deepEqual(reminderRecipients([
      { userId: 'a', active: true, remindersEnabled: true, completeToday: false },
      { userId: 'b', active: true, remindersEnabled: true, completeToday: true },
      { userId: 'c', active: false, remindersEnabled: true, completeToday: false },
    ]), ['a']);
    assert.deepEqual(reminderPayload(), { title: 'Sadhana reminder', body: 'Your daily card is waiting.' });
  });
});
