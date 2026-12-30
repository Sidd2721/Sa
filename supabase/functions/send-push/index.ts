import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { buildCorsHeaders, denoEnvObject } from '../_shared/cors.ts';
import { reportFunctionError } from '../_shared/errorReport.ts';
import { fetchAllPages, chunks } from '../_shared/pagination.ts';
import { getFirebaseProjectId, sendFcmMessage } from '../_shared/fcm.ts';
import { runPushDeliveryBatch, type PushDevice } from '../_shared/pushRunner.ts';

const forbiddenPushText = /(score|percentage|marks|full[_ ]?name|email|phone|birth[_ ]?date)/i;
type Post = { id: string; title: string; body: string; publish_at: string; channel_id: string };
type PushRun = { id: number; post_id: string | null; run_date: string; completed_at: string | null };

function serviceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
  if (!url || !key) throw new Error('SUPABASE_SERVICE_ROLE_KEY_missing');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function indiaDate(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function isAnnouncementsPaused(db: SupabaseClient): Promise<boolean> {
  const { data } = await db.from('app_config').select('value').eq('key', 'pause_announcements').maybeSingle();
  return data?.value === true || data?.value === 'true';
}

async function authorizeStaff(request: Request): Promise<{ role: 'admin' | 'in_charge'; center_id: string | null }> {
  const authorization = request.headers.get('authorization');
  if (!authorization?.toLowerCase().startsWith('bearer ')) throw new Error('staff_auth_required');
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('SUPABASE_ANON_KEY_missing');
  const userClient = createClient(url, key, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const user = await userClient.auth.getUser();
  if (user.error || !user.data.user) throw new Error('staff_auth_required');
  const context = await userClient.rpc('current_staff_context');
  if (context.error) throw new Error(context.error.message);
  return context.data as { role: 'admin' | 'in_charge'; center_id: string | null };
}

async function openOrResumeRun(db: SupabaseClient, postId: string, runDate: string): Promise<{ run: PushRun; resumed: boolean }> {
  const incomplete = await db
    .from('push_runs')
    .select('id,post_id,run_date,completed_at')
    .eq('post_id', postId)
    .eq('slot', 'post')
    .is('completed_at', null)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!incomplete.error && incomplete.data) {
    return { run: incomplete.data as PushRun, resumed: true };
  }

  const inserted = await db
    .from('push_runs')
    .insert({ post_id: postId, run_date: runDate, slot: 'post', sent_count: 0, failed_count: 0 })
    .select('id,post_id,run_date,completed_at')
    .single();
  if (!inserted.error && inserted.data) return { run: inserted.data as PushRun, resumed: false };
  if (inserted.error?.code !== '23505') throw new Error(inserted.error?.message ?? 'push_run_create_failed');

  const existing = await db
    .from('push_runs')
    .select('id,post_id,run_date,completed_at')
    .eq('post_id', postId)
    .eq('run_date', runDate)
    .eq('slot', 'post')
    .single();
  if (existing.error || !existing.data) throw new Error(existing.error?.message ?? 'push_run_resume_failed');
  return { run: existing.data as PushRun, resumed: true };
}

async function updateCounts(db: SupabaseClient, runId: number): Promise<{ sent: number; failed: number }> {
  const [sent, failed] = await Promise.all([
    db.from('notification_deliveries').select('id', { count: 'exact', head: true }).eq('push_run_id', runId).eq('state', 'sent'),
    db.from('notification_deliveries').select('id', { count: 'exact', head: true }).eq('push_run_id', runId).eq('state', 'failed'),
  ]);
  if (sent.error || failed.error) throw new Error(sent.error?.message ?? failed.error?.message ?? 'delivery_count_failed');
  const counts = { sent: sent.count ?? 0, failed: failed.count ?? 0 };
  await db.from('push_runs').update({ sent_count: counts.sent, failed_count: counts.failed }).eq('id', runId);
  return counts;
}

async function processPost(db: SupabaseClient, post: Post): Promise<{ status: string; sent: number; failed: number }> {
  if (forbiddenPushText.test(`${post.title} ${post.body}`)) throw new Error('personal_push_content_forbidden');
  if (new Date(post.publish_at).getTime() > Date.now()) return { status: 'scheduled', sent: 0, failed: 0 };

  const opened = await openOrResumeRun(db, post.id, indiaDate());
  if (opened.resumed && opened.run.completed_at) return { status: 'already_processed', sent: 0, failed: 0 };

  const channel = await db.from('channels').select('center_id,batch_id').eq('id', post.channel_id).single();
  if (channel.error || !channel.data) throw new Error(channel.error?.message ?? 'channel_not_found');

  const today = indiaDate();
  const profiles = await fetchAllPages<{ user_id: string }>((from, to) => {
    let query = db
      .from('profiles')
      .select('user_id')
      .eq('status', 'active')
      .eq('announcements_enabled', true)
      .or(`access_until.is.null,access_until.gte.${today}`);
    if (channel.data.center_id) query = query.eq('center_id', channel.data.center_id);
    if (channel.data.batch_id) query = query.eq('batch_id', channel.data.batch_id);
    return query.order('user_id').range(from, to);
  }, 500);

  const ids = profiles.map((row) => row.user_id);
  if (!ids.length) {
    await db.from('push_runs').update({ completed_at: new Date().toISOString() }).eq('id', opened.run.id);
    return { status: 'sent', sent: 0, failed: 0 };
  }

  const consented = new Set<string>();
  for (const idChunk of chunks(ids, 100)) {
    const rows = await fetchAllPages<{ user_id: string }>((from, to) =>
      db.from('consents').select('user_id').eq('kind', 'announcements').eq('granted', true).in('user_id', idChunk).range(from, to),
    );
    for (const row of rows) consented.add(row.user_id);
  }
  if (!consented.size) {
    await db.from('push_runs').update({ completed_at: new Date().toISOString() }).eq('id', opened.run.id);
    return { status: 'sent', sent: 0, failed: 0 };
  }

  const devices: PushDevice[] = [];
  for (const idChunk of chunks([...consented], 100)) {
    const rows = await fetchAllPages<PushDevice>((from, to) =>
      db.from('device_tokens').select('user_id,token_hash,token').in('user_id', idChunk).is('revoked_at', null).order('user_id').range(from, to),
    );
    devices.push(...rows);
  }

  const sentRows = await fetchAllPages<{ user_id: string; token_hash: string }>((from, to) =>
    db.from('notification_deliveries').select('user_id,token_hash').eq('push_run_id', opened.run.id).eq('state', 'sent').range(from, to),
  );
  const alreadySent = new Set(sentRows.map((row) => `${row.user_id}:${row.token_hash}`));

  await runPushDeliveryBatch({
    runId: opened.run.id,
    postId: post.id,
    devices,
    alreadySentKeys: alreadySent,
    concurrency: 10,
    checkpointSize: 50,
    db: {
      async recordDeliveries(rows) {
        if (!rows.length) return;
        const delivery = await db
          .from('notification_deliveries')
          .upsert([...rows], { onConflict: 'push_run_id,user_id,token_hash' });
        if (delivery.error) throw new Error(delivery.error.message);
      },
      async deleteInvalidToken(userId, tokenHash) {
        // Delete unregistered/invalidToken registration from device_tokens
        await db.from('device_tokens').delete().eq('user_id', userId).eq('token_hash', tokenHash);
      },
      async markTokenError(userId, tokenHash, errorCode) {
        await db.from('device_tokens').update({ last_error: errorCode }).eq('user_id', userId).eq('token_hash', tokenHash);
      },
      async updateRunCounts(runId) {
        return await updateCounts(db, runId);
      },
      async completeRun(runId) {
        await db.from('push_runs').update({ completed_at: new Date().toISOString() }).eq('id', runId);
      },
    },
    buildMessage: () => ({ title: post.title, body: post.body, route: '/announcements', postId: post.id }),
    sendFcm: (token, message) => sendFcmMessage(token, message),
  });

  const counts = await updateCounts(db, opened.run.id);
  return { status: 'sent', ...counts };
}

async function main(request: Request, json: (body: unknown, status?: number) => Response): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const configured = Deno.env.get('CRON_SHARED_SECRET');
  const supplied = request.headers.get('x-cron-secret');
  const isCron = Boolean(configured && supplied && supplied === configured);
  const db = serviceClient();
  const body = await request.json().catch(() => ({})) as { postId?: string };
  const staff = isCron ? null : await authorizeStaff(request);

  if (await isAnnouncementsPaused(db)) {
    return json({ data: { status: 'paused', reason: 'pause_announcements' } });
  }
  if (!Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON')) return json({ error: 'FIREBASE_SERVICE_ACCOUNT_JSON_missing' }, 503);
  void getFirebaseProjectId();

  if (body.postId) {
    const postResult = await db
      .from('posts')
      .select('id,title,body,publish_at,channel_id')
      .eq('id', body.postId)
      .is('deleted_at', null)
      .single();
    if (postResult.error || !postResult.data) return json({ error: 'Announcement not found.' }, 404);
    if (staff?.role === 'in_charge') {
      const channel = await db.from('channels').select('center_id,batch_id').eq('id', postResult.data.channel_id).single();
      if (channel.error || !channel.data || channel.data.center_id !== staff.center_id || channel.data.batch_id !== null) {
        return json({ error: 'You do not have permission for this center.' }, 403);
      }
    }
    return json({ data: await processPost(db, postResult.data as Post) });
  }

  if (!isCron) return json({ error: 'Cron secret is required for scheduled push delivery.' }, 403);

  const incompleteRuns = await fetchAllPages<{ post_id: string }>((from, to) =>
    db
      .from('push_runs')
      .select('post_id')
      .not('post_id', 'is', null)
      .is('completed_at', null)
      .order('created_at', { ascending: true })
      .range(from, to),
  );
  const due = await fetchAllPages<Post>((from, to) =>
    db
      .from('posts')
      .select('id,title,body,publish_at,channel_id')
      .is('deleted_at', null)
      .lte('publish_at', new Date().toISOString())
      .gte('publish_at', new Date(Date.now() - 7 * 86400_000).toISOString())
      .order('publish_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  );

  const seenPostIds = new Set<string>();
  const queue: Post[] = [];
  for (const runRow of incompleteRuns) {
    if (!runRow.post_id || seenPostIds.has(runRow.post_id)) continue;
    const postRes = await db
      .from('posts')
      .select('id,title,body,publish_at,channel_id')
      .eq('id', runRow.post_id)
      .is('deleted_at', null)
      .maybeSingle();
    if (postRes.data) {
      seenPostIds.add(runRow.post_id);
      queue.push(postRes.data as Post);
    }
  }
  for (const post of due) {
    if (!seenPostIds.has(post.id)) {
      seenPostIds.add(post.id);
      queue.push(post);
    }
  }

  const results = [];
  for (const post of queue) {
    try {
      results.push({ postId: post.id, ...(await processPost(db, post)) });
    } catch (error) {
      await reportFunctionError('send-push', error, { postId: post.id });
      results.push({ postId: post.id, status: 'failed', error: mapSafePushError(error).message });
    }
  }
  return json({ data: { project: getFirebaseProjectId(), processed: results.length, results } });
}

function mapSafePushError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : '';
  if (raw.includes('staff_aal2_required') || raw.includes('staff_auth_required') || raw.includes('staff_required')) {
    return { status: 403, message: 'Staff sign-in with two-factor authentication is required.' };
  }
  if (raw.includes('personal_push_content_forbidden')) {
    return { status: 400, message: 'Push messages cannot include personal information or scores.' };
  }
  if (raw.includes('FIREBASE_SERVICE_ACCOUNT_JSON_missing')) {
    return { status: 503, message: 'Push notification service is not configured yet.' };
  }
  return { status: 500, message: 'Unable to process announcement notifications right now.' };
}

Deno.serve(async (request) => {
  const cors = buildCorsHeaders(request, denoEnvObject(), ['x-cron-secret']);
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors.headers });
  if (!cors.allowed) return json({ error: 'Origin is not allowed.' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors.headers });
  try {
    return await main(request, json);
  } catch (error) {
    await reportFunctionError('send-push', error);
    const mapped = mapSafePushError(error);
    return json({ error: mapped.message }, mapped.status);
  }
});
