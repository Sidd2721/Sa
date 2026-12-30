import { createClient } from 'npm:@supabase/supabase-js@2';

type DeleteRequest = {
  provider: 'email' | 'google';
  password?: string;
  reauthAccessToken?: string;
  confirm: boolean;
};

const MAX_REAUTH_AGE_SECONDS = 900;

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '';
  const configured = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isAllowed =
    Boolean(origin) &&
    (configured.includes(origin) ||
      origin === 'capacitor://localhost' ||
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
      (configured.length === 0 && /^https:\/\/[a-z0-9.-]+\.workers\.dev$/i.test(origin)));
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Vary': 'Origin',
  };
  if (isAllowed) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(parts[1].length / 4) * 4, '=');
    const decoded = atob(padded);
    const parsed = JSON.parse(decoded);
    return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function isRecentTimestamp(unixSeconds: unknown): boolean {
  if (typeof unixSeconds !== 'number' || !Number.isFinite(unixSeconds)) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  return unixSeconds <= nowSeconds + 60 && nowSeconds - unixSeconds <= MAX_REAUTH_AGE_SECONDS;
}

Deno.serve(async (request) => {
  const cors = corsHeaders(request);
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'not_authenticated' }, 401);
  const currentBearerToken = authorization.slice('Bearer '.length).trim();

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRole = Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceRole) return json({ error: 'server_not_configured' }, 500);

  let body: DeleteRequest;
  try {
    body = await request.json() as DeleteRequest;
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }
  if (!body.confirm) return json({ error: 'confirmation_required' }, 400);
  if (body.provider !== 'email' && body.provider !== 'google') return json({ error: 'invalid_provider' }, 400);

  const current = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: currentUser, error: currentError } = await current.auth.getUser();
  if (currentError || !currentUser.user?.email) return json({ error: 'not_authenticated' }, 401);
  const user = currentUser.user;

  // Re-authentication is performed against the provider and its proof is never stored.
  if (body.provider === 'email') {
    if (!body.password) return json({ error: 'reauthentication_required' }, 401);
    const reauth = createClient(url, anonKey);
    const { error } = await reauth.auth.signInWithPassword({ email: user.email, password: body.password });
    if (error) return json({ error: 'reauthentication_failed' }, 401);
  } else {
    const reauthToken = body.reauthAccessToken?.trim();
    if (!reauthToken) return json({ error: 'reauthentication_required' }, 401);
    if (reauthToken === currentBearerToken) return json({ error: 'reauthentication_not_fresh' }, 401);
    const claims = decodeJwtPayload(reauthToken);
    const issuedAt = claims?.auth_time ?? claims?.iat;
    if (!isRecentTimestamp(issuedAt)) return json({ error: 'reauthentication_expired' }, 401);
    const reauth = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${reauthToken}` } } });
    const { data, error } = await reauth.auth.getUser();
    if (error || data.user?.id !== user.id) return json({ error: 'reauthentication_failed' }, 401);
  }

  const admin = createClient(url, serviceRole);
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) return json({ error: 'deletion_failed' }, 500);

  // Write anonymized audit entry only AFTER deleteUser() succeeds; no name, email, or user id.
  await admin.from('audit_log').insert({
    actor_id: null,
    action: 'account_deleted',
    target_user_id: null,
    detail: { reason: 'self_service' },
  });

  return json({ deleted: true });
});
