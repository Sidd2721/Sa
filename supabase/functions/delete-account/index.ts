import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildCorsHeaders, denoEnvObject } from '../_shared/cors.ts';
import { reportFunctionError } from '../_shared/errorReport.ts';
import { evaluateGoogleReauthToken } from '../_shared/reauth.ts';

type DeleteRequest = {
  provider: 'email' | 'google';
  password?: string;
  reauthAccessToken?: string;
  confirm: boolean;
};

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
  const currentBearerToken = authorization.slice('Bearer '.length).trim();

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRole = Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceRole) return json({ error: 'Account service is temporarily unavailable.' }, 500);

  let body: DeleteRequest;
  try {
    body = await request.json() as DeleteRequest;
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }
  if (!body.confirm) return json({ error: 'Please confirm permanent account deletion.' }, 400);
  if (body.provider !== 'email' && body.provider !== 'google') {
    return json({ error: 'Unsupported verification method.' }, 400);
  }

  const current = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: currentUser, error: currentError } = await current.auth.getUser();
  if (currentError || !currentUser.user?.email) return json({ error: 'Please sign in first.' }, 401);
  const user = currentUser.user;

  // Re-authentication is performed against the provider and its proof is never stored.
  if (body.provider === 'email') {
    if (!body.password) return json({ error: 'Enter your current password to continue.' }, 401);
    const reauth = createClient(url, anonKey);
    const { error } = await reauth.auth.signInWithPassword({ email: user.email, password: body.password });
    if (error) return json({ error: 'Password verification failed. Please check your password and try again.' }, 401);
  } else {
    const reauthToken = body.reauthAccessToken?.trim() ?? '';
    const freshness = evaluateGoogleReauthToken(reauthToken, currentBearerToken);
    if (!freshness.ok) {
      // Keeps reauthentication_not_fresh / reauthentication_expired machine codes in code while showing plain text.
      return json({ error: freshness.message, code: freshness.error }, freshness.status);
    }
    const reauth = createClient(url, anonKey, { global: { headers: { Authorization: `Bearer ${reauthToken}` } } });
    const { data, error } = await reauth.auth.getUser();
    if (error || data.user?.id !== user.id) {
      return json({ error: 'Google verification did not match your signed-in account.' }, 401);
    }
  }

  const admin = createClient(url, serviceRole);
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
  if (deleteError) {
    await reportFunctionError('delete-account', deleteError.message, { provider: body.provider });
    return json({ error: 'Unable to delete your account right now. Please try again.' }, 500);
  }

  // Write anonymized audit entry only AFTER deleteUser() succeeds; no name, email, or user id.
  await admin.from('audit_log').insert({
    actor_id: null,
    action: 'account_deleted',
    target_user_id: null,
    detail: { reason: 'self_service' },
  });

  return json({ deleted: true });
});
