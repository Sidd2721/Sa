import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.8';
import { buildCorsHeaders, denoEnvObject } from '../_shared/cors.ts';
import { reportFunctionError } from '../_shared/errorReport.ts';
import { chunks, fetchAllPages } from '../_shared/pagination.ts';
import { sendFcmMessage } from '../_shared/fcm.ts';
import { runPushDeliveryBatch, type PushDevice } from '../_shared/pushRunner.ts';

const REMINDER_SLOTS = new Set(['13:30', '15:30', '17:00']);
type Run = { id: number; completed_at: string | null };

function indiaDate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

async function isRemindersPaused(client: SupabaseClient): Promise<boolean> {
  const { data } = await client.from('app_config').select('value').eq('key', 'pause_reminders').maybeSingle();
  return data?.value === true || data?.value === 'true';
}

async function openRun(client: SupabaseClient, runDate: string, slot: string): Promise<{ run: Run; resumed: boolean }> {
  const inserted = await client
    .from('push_runs')
    .insert({ post_id: null, run_date: runDate, slot, sent_count: 0, failed_count: 0 })
    .select('id,completed_at')
    .single();
  if (!inserted.error && inserted.data) return { run: inserted.data as Run, resumed: false };
  if (inserted.error?.code !== '23505') throw new Error(inserted.error?.message ?? 'run_create_failed');
  const existing = await client
    .from('push_runs')
    .select('id,completed_at')
    .is('post_id', null)
    .eq('run_date', runDate)
    .eq('slot', slot)
    .single();
  if (existing.error || !existing.data) throw new Error(existing.error?.message ?? 'run_resume_failed');
  return { run: existing.data as Run, resumed: true };
}

async function updateCounts(client: SupabaseClient, runId: number): Promise<{ sent: number; failed: number }> {
  const [sent, failed] = await Promise.all([
    client.from('notification_deliveries').select('id', { count: 'exact', head: true }).eq('push_run_id', runId).eq('state', 'sent'),
    client.from('notification_deliveries').select('id', { count: 'exact', head: true }).eq('push_run_id', runId).eq('state', 'failed'),
  ]);
  if (sent.error || failed.error) throw new Error(sent.error?.message ?? failed.error?.message ?? 'delivery_count_failed');
  const counts = { sent: sent.count ?? 0, failed: failed.count ?? 0 };
  await client.from('push_runs').update({ sent_count: counts.sent, failed_count: counts.failed }).eq('id', runId);
  return counts;
}

Deno.serve(async (request) => {
  const cors = buildCorsHeaders(request, denoEnvObject(), ['x-cron-secret']);
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors.headers });
  if (!cors.allowed) return json({ error: 'Origin is not allowed.' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors.headers });

  try {
    const configured = Deno.env.get('CRON_SHARED_SECRET');
    if (!configured || request.headers.get('x-cron-secret') !== configured) return json({ error: 'Forbidden.' }, 403);
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

    let body: { slot?: string; runDate?: string } = {};
    try {
      body = await request.json() as { slot?: string; runDate?: string };
    } catch {
      /* defaults are intentional */
    }

    const slot = body.slot ?? new Intl.DateTimeFormat('en-GB', {
      timeZone: 'UTC',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
    if (!REMINDER_SLOTS.has(slot)) return json({ error: 'Invalid reminder slot.' }, 400);

    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SECRET_KEY');
    if (!url || !serviceKey) return json({ error: 'Push reminder service is not configured.' }, 503);

    const client = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    if (await isRemindersPaused(client)) {
      return json({ data: { status: 'paused', reason: 'pause_reminders', slot } });
    }
    if (!Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON')) return json({ error: 'Push reminder service is not configured.' }, 503);

    const runDate = body.runDate ?? indiaDate();
    const opened = await openRun(client, runDate, slot);
    if (opened.resumed && opened.run.completed_at) {
      return json({ data: { status: 'already_processed', runDate, slot } });
    }

    const finish = async () => {
      const counts = await updateCounts(client, opened.run.id);
      await client.from('push_runs').update({ completed_at: new Date().toISOString() }).eq('id', opened.run.id);
      return json({ data: { status: 'completed', ...counts } });
    };

    const profiles = await fetchAllPages<{ user_id: string; access_until: string | null }>((from, to) =>
      client
        .from('profiles')
        .select('user_id,access_until')
        .eq('status', 'active')
        .eq('reminders_enabled', true)
        .order('user_id')
        .range(from, to),
    );
    const ids = profiles
      .filter((profile) => !profile.access_until || profile.access_until >= runDate)
      .map((profile) => profile.user_id);
    if (!ids.length) return finish();

    const consented = new Set<string>();
    for (const idChunk of chunks(ids, 100)) {
      const rows = await fetchAllPages<{ user_id: string }>((from, to) =>
        client.from('consents').select('user_id').eq('kind', 'reminders').eq('granted', true).in('user_id', idChunk).range(from, to),
      );
      for (const row of rows) consented.add(row.user_id);
    }
    const candidates = ids.filter((id) => consented.has(id));
    if (!candidates.length) return finish();

    const complete = new Set<string>();
    for (const idChunk of chunks(candidates, 100)) {
      const rows = await fetchAllPages<{ user_id: string }>((from, to) =>
        client.from('cards').select('user_id').eq('card_date', runDate).eq('is_complete', true).in('user_id', idChunk).range(from, to),
      );
      for (const row of rows) complete.add(row.user_id);
    }
    const waiting = candidates.filter((id) => !complete.has(id));
    if (!waiting.length) return finish();

    const devices: PushDevice[] = [];
    for (const idChunk of chunks(waiting, 100)) {
      const rows = await fetchAllPages<PushDevice>((from, to) =>
        client.from('device_tokens').select('user_id,token_hash,token').in('user_id', idChunk).is('revoked_at', null).order('user_id').range(from, to),
      );
      devices.push(...rows);
    }

    const sentRows = await fetchAllPages<{ user_id: string; token_hash: string }>((from, to) =>
      client.from('notification_deliveries').select('user_id,token_hash').eq('push_run_id', opened.run.id).eq('state', 'sent').range(from, to),
    );
    const alreadySent = new Set(sentRows.map((row) => `${row.user_id}:${row.token_hash}`));

    await runPushDeliveryBatch({
      runId: opened.run.id,
      postId: null,
      devices,
      alreadySentKeys: alreadySent,
      concurrency: 10,
      checkpointSize: 50,
      db: {
        async recordDeliveries(rows) {
          if (!rows.length) return;
          const delivery = await client
            .from('notification_deliveries')
            .upsert([...rows], { onConflict: 'push_run_id,user_id,token_hash' });
          if (delivery.error) throw new Error(delivery.error.message);
        },
        async deleteInvalidToken(userId, tokenHash) {
          // Delete unregistered/invalidToken registration from device_tokens
          await client.from('device_tokens').delete().eq('user_id', userId).eq('token_hash', tokenHash);
        },
        async markTokenError(userId, tokenHash, errorCode) {
          await client.from('device_tokens').update({ last_error: errorCode }).eq('user_id', userId).eq('token_hash', tokenHash);
        },
        async updateRunCounts(runId) {
          return await updateCounts(client, runId);
        },
        async completeRun(runId) {
          await client.from('push_runs').update({ completed_at: new Date().toISOString() }).eq('id', runId);
        },
      },
      buildMessage: () => ({ title: 'Sadhana reminder', body: 'Your daily card is waiting.', route: '/today' }),
      sendFcm: (token, message) => sendFcmMessage(token, message),
    });

    const counts = await updateCounts(client, opened.run.id);
    return json({ data: { status: 'completed', ...counts } });
  } catch (error) {
    await reportFunctionError('send-reminders', error);
    return json({ error: 'Unable to process daily reminders right now.' }, 500);
  }
});
