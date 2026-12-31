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
  if (message.includes('historical_date_read_only')) {
    return 'Cards before 28 December 2026 are archived and read-only.';
  }
  if (message.includes('date_locked')) {
    return 'Only today and the previous 2 days (India time) are open for editing unless unlocked by your center in-charge.';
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

function parseFieldError(message: string): { field?: string; detail?: string } {
  const invalidMatch = /invalid_field:([^:]+):(.+)/.exec(message);
  if (invalidMatch) {
    return { field: invalidMatch[1], detail: invalidMatch[2].trim() };
  }
  const missingMatch = /required_fields_missing:([a-z0-9_]+)/i.exec(message);
  if (missingMatch) {
    return { field: missingMatch[1] };
  }
  return {};
}

function mapSafeSaveError(message: string): string {
  if (message.includes('app_update_required')) {
    return 'Please update the app to save your card.';
  }
  if (message.includes('historical_date_read_only')) {
    return 'Cards before 28 December 2026 are archived and read-only.';
  }
  if (message.includes('date_locked')) {
    return 'Only today and the previous 2 days (India time) are open for editing unless unlocked by your center in-charge.';
  }
  if (message.includes('account_not_active')) {
    return 'Your account is not active or your access period has expired.';
  }
  if (message.includes('no_assignment')) {
    return 'Your account is not assigned to a center and batch yet.';
  }
  const parsed = parseFieldError(message);
  if (parsed.detail) {
    return parsed.detail;
  }
  if (message.includes('required_fields_missing')) {
    return 'All required fields for your batch must be filled before marking complete.';
  }
  if (message.includes('score_rule_missing')) {
    return 'Scoring rules are not configured for your batch yet. Please contact your center in-charge.';
  }
  if (message.includes('invalid_payload')) {
    return 'Please check your card values and try again.';
  }
  return 'Unable to save your sadhana card right now. Please try again.';
}

Deno.serve(async (request) => {
  const cors = buildCorsHeaders(request, denoEnvObject());
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors.headers });

  if (!cors.allowed) {
    return json({ error: 'Origin is not allowed.' }, 403);
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors.headers });
  }
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Please sign in first.' }, 401);
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !key) return json({ error: 'Card service is temporarily unavailable.' }, 500);

  const client = createClient(url, key, { global: { headers: { Authorization: authorization } } });
  const { data: user, error: userError } = await client.auth.getUser();
  if (userError || !user.user) return json({ error: 'Please sign in first.' }, 401);

  const rawBody = await request.text();
  if (new TextEncoder().encode(rawBody).length > MAX_REQUEST_BYTES) {
    return json({ error: 'Your card entry is too large to save.' }, 413);
  }

  let body: SaveRequest;
  try {
    body = JSON.parse(rawBody) as SaveRequest;
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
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
    return json({ error: 'Please check your card fields and try again.' }, 400);
  }

  if (body.markComplete !== undefined && typeof body.markComplete !== 'boolean') {
    return json({ error: 'Invalid completion flag.' }, 400);
  }

  if (
    body.clientVersion !== undefined &&
    body.clientVersion !== null &&
    (typeof body.clientVersion !== 'number' || !Number.isInteger(body.clientVersion) || body.clientVersion < 0)
  ) {
    return json({ error: 'Invalid card version.' }, 400);
  }

  const { data, error } = await client.rpc('save_sadhana_entry', {
    p_card_date: body.cardDate,
    p_entry: body.payload,
    p_mark_complete: body.markComplete ?? false,
    p_client_version: body.clientVersion ?? null,
  });

  if (error) {
    if (error.code === 'P0429' || error.message.includes('rate_limit_exceeded')) {
      return json({ error: 'Too many save requests. Please wait a moment and try again.' }, 429);
    }
    if (error.message.includes('app_update_required')) {
      return json(
        {
          error: 'Please update the app to save your card.',
          code: 'app_update_required',
          updateRequired: true,
        },
        426,
      );
    }
    const lockedReason = mapLockedReason(error.message);
    if (error.code === '40001' || error.message.includes('stale_card')) {
      return json({ error: 'conflict', ...(lockedReason ? { lockedReason } : {}) }, 409);
    }
    const fieldError = parseFieldError(error.message);
    const status = error.message.includes('account_not_active') || error.message.includes('historical_date_read_only') ? 403 : 422;
    if (status >= 500 || (!lockedReason && !fieldError.field)) {
      await reportFunctionError('save-entry', error.message, { status, code: error.code });
    }
    return json(
      {
        error: mapSafeSaveError(error.message),
        ...(fieldError.field ? { field: fieldError.field, validationError: true } : {}),
        ...(lockedReason ? { lockedReason } : {}),
      },
      status,
    );
  }

  if (data && typeof data === 'object' && (data as { state?: string; status?: string }).state === 'conflict') {
    return json({ error: 'conflict', conflict: data }, 409);
  }

  return json({ data });
});
