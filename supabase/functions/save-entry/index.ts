import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildCorsHeaders, denoEnvObject } from '../_shared/cors.ts';
import { reportFunctionError } from '../_shared/errorReport.ts';

type SaveRequest = {
  cardDate: string;
  payload: Record<string, unknown>;
  markComplete?: unknown;
  clientVersion?: unknown;
};

const MAX_REQUEST_BYTES = 24576;
const MAX_PAYLOAD_BYTES = 16384;

function mapLockedReason(message: string): string | undefined {
  if (message.includes('date_locked')) {
    return 'Only today and the previous 2 days (IST) are open for editing unless unlocked by your center in-charge.';
  }
  if (message.includes('account_not_active')) {
    return 'Your account is not active or your access period has expired.';
  }
  if (message.includes('no_assignment')) {
    return 'Your account is not assigned to a center and batch yet.';
  }
  if (message.includes('required_fields_missing')) {
    return 'All required fields for your batch must be filled before marking complete.';
  }
  return undefined;
}

Deno.serve(async (request) => {
  const cors = buildCorsHeaders(request, denoEnvObject());
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors.headers });

  if (!cors.allowed) {
    return json({ error: 'origin_not_allowed' }, 403);
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors.headers });
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'not_authenticated' }, 401);
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !key) return json({ error: 'server_not_configured' }, 500);

  const client = createClient(url, key, { global: { headers: { Authorization: authorization } } });
  const { data: user, error: userError } = await client.auth.getUser();
  if (userError || !user.user) return json({ error: 'not_authenticated' }, 401);

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).length > MAX_REQUEST_BYTES) {
    return json({ error: 'payload_too_large' }, 413);
  }

  let body: SaveRequest;
  try {
    body = JSON.parse(rawBody) as SaveRequest;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  if (
    !body ||
    typeof body.cardDate !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(body.cardDate) ||
    !body.payload ||
    typeof body.payload !== 'object' ||
    Array.isArray(body.payload) ||
    Object.keys(body.payload).length > 40 ||
    new TextEncoder().encode(JSON.stringify(body.payload)).length > MAX_PAYLOAD_BYTES
  ) {
    return json({ error: 'invalid_payload' }, 400);
  }

  if (body.markComplete !== undefined && typeof body.markComplete !== 'boolean') {
    return json({ error: 'invalid_mark_complete' }, 400);
  }

  if (
    body.clientVersion !== undefined &&
    body.clientVersion !== null &&
    (typeof body.clientVersion !== 'number' || !Number.isInteger(body.clientVersion) || body.clientVersion < 0)
  ) {
    return json({ error: 'invalid_client_version' }, 400);
  }

  const { data, error } = await client.rpc('save_sadhana_entry', {
    p_card_date: body.cardDate,
    p_entry: body.payload,
    p_mark_complete: body.markComplete ?? false,
    p_client_version: body.clientVersion ?? null,
  });

  if (error) {
    if (error.code === 'P0429' || error.message.includes('rate_limit_exceeded')) {
      return json({ error: 'rate_limit_exceeded' }, 429);
    }
    const lockedReason = mapLockedReason(error.message);
    if (error.code === '40001' || error.message.includes('stale_card')) {
      return json({ error: 'conflict', ...(lockedReason ? { lockedReason } : {}) }, 409);
    }
    const status = error.message.includes('account_not_active') ? 403 : 422;
    if (status >= 500 || !lockedReason) {
      await reportFunctionError('save-entry', error.message, { status, code: error.code });
    }
    return json({ error: error.message, ...(lockedReason ? { lockedReason } : {}) }, status);
  }

  if (data && typeof data === 'object' && (data as { state?: string; status?: string }).state === 'conflict') {
    return json({ error: 'conflict', conflict: data }, 409);
  }

  return json({ data });
});
