#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const TEST_HOST = 'bejrmaqxujrtezgezqiw.supabase.co';
const CENTER_1_ID = '10000000-0000-0000-0000-000000000001';
const CENTER_2_ID = '10000000-0000-0000-0000-000000000002';
const BATCH_A_ID = '20000000-0000-0000-0000-000000000001';
const BATCH_B_ID = '20000000-0000-0000-0000-000000000003';

export function assertHostedTestTarget(rawUrl) {
  if (!rawUrl) {
    throw new Error('BLOCKED: SUPABASE_TEST_URL is required.');
  }
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== TEST_HOST) {
    throw new Error(`REFUSED: qa-hosted-permissions.mjs only targets TEST (${TEST_HOST}), got ${parsed.hostname}`);
  }
  return parsed.origin;
}

function randomPassword() {
  return `Qa!${randomBytes(18).toString('base64url')}9`;
}

function istToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000), ...options });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, ok: res.ok, headers: res.headers, data: json };
}

async function main() {
  const rawUrl = (process.env.SUPABASE_TEST_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const anonKey = (process.env.SUPABASE_TEST_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  const serviceKey = (process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  if (!rawUrl || !anonKey || !serviceKey) {
    console.error(
      'BLOCKED: set SUPABASE_TEST_URL, SUPABASE_TEST_PUBLISHABLE_KEY, and SUPABASE_TEST_SERVICE_ROLE_KEY in environment.',
    );
    process.exit(2);
  }

  const baseUrl = assertHostedTestTarget(rawUrl);
  const serviceHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };
  const anonHeaders = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
  };

  const results = [];
  const record = (name, pass, detail = '') => {
    results.push({ name, pass, detail });
    console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`);
  };

  const createdUserIds = [];
  const runNonce = randomBytes(4).toString('hex');

  const createTempUser = async (label, { status, centerId = null, batchId = null, staffRole = null }) => {
    const email = `qa-temp-${label}-${runNonce}@test.invalid`;
    const password = randomPassword();
    const created = await fetchJson(`${baseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers: serviceHeaders,
      body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: `QA ${label}` } }),
    });
    if (!created.ok || !created.data?.id) {
      throw new Error(`Failed creating temp ${label} user: HTTP ${created.status}`);
    }
    const userId = created.data.id;
    createdUserIds.push(userId);

    const joinedOn = status === 'pending' ? null : istToday();
    const prof = await fetchJson(`${baseUrl}/rest/v1/profiles?on_conflict=user_id`, {
      method: 'POST',
      headers: { ...serviceHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: userId,
        email,
        full_name: `QA ${label}`,
        birth_date: '1990-01-01',
        status,
        center_id: centerId,
        batch_id: batchId,
        joined_on: joinedOn,
      }),
    });
    if (!prof.ok) throw new Error(`Failed upserting profile for ${label}: HTTP ${prof.status}`);

    if (staffRole) {
      const staff = await fetchJson(`${baseUrl}/rest/v1/staff_members?on_conflict=user_id`, {
        method: 'POST',
        headers: { ...serviceHeaders, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          role: staffRole,
          center_id: staffRole === 'in_charge' ? centerId : null,
          totp_enrolled_at: null,
        }),
      });
      if (!staff.ok) throw new Error(`Failed upserting staff_members for ${label}: HTTP ${staff.status}`);
    }

    const signIn = await fetchJson(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: anonHeaders,
      body: JSON.stringify({ email, password }),
    });
    if (!signIn.ok || !signIn.data?.access_token) {
      throw new Error(`Failed signing in temp ${label}: HTTP ${signIn.status}`);
    }
    return { userId, token: signIn.data.access_token };
  };

  const userHeaders = (token) => ({
    apikey: anonKey,
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  });

  try {
    // 1. Edge Function CORS preflight & unauthenticated POST (must be 401, never 404)
    for (const origin of ['https://sadhana-mobile.vercel.app', 'https://localhost']) {
      const opt = await fetch(`${baseUrl}/functions/v1/save-entry`, {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' },
        signal: AbortSignal.timeout(10000),
      });
      record(
        `save-entry OPTIONS allows ${origin}`,
        opt.status === 204 && opt.headers.get('access-control-allow-origin') === origin,
        `status=${opt.status} acao=${opt.headers.get('access-control-allow-origin')}`,
      );
    }

    const badOpt = await fetch(`${baseUrl}/functions/v1/save-entry`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' },
      signal: AbortSignal.timeout(10000),
    });
    record(
      'save-entry OPTIONS rejects evil origin',
      badOpt.status === 403 && !badOpt.headers.get('access-control-allow-origin'),
      `status=${badOpt.status}`,
    );

    const unauthSave = await fetchJson(`${baseUrl}/functions/v1/save-entry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardDate: istToday(), payload: { sleep: '22:00' }, markComplete: false }),
    });
    record(
      'save-entry unauthenticated POST returns 401 (not 404)',
      unauthSave.status === 401,
      `status=${unauthSave.status}`,
    );

    // 2. Create temporary random-password users
    const pendingUser = await createTempUser('pending', { status: 'pending' });
    const devotee = await createTempUser('devotee', { status: 'active', centerId: CENTER_1_ID, batchId: BATCH_A_ID });
    const suspended = await createTempUser('suspended', { status: 'suspended', centerId: CENTER_1_ID, batchId: BATCH_A_ID });
    const inCharge = await createTempUser('incharge', { status: 'active', centerId: CENTER_1_ID, batchId: BATCH_A_ID, staffRole: 'in_charge' });
    const adminAal1 = await createTempUser('admin-aal1', { status: 'active', centerId: CENTER_1_ID, staffRole: 'admin' });

    // 3. Signed-in active devotee reads centers
    const centersRead = await fetchJson(`${baseUrl}/rest/v1/centers?select=id,name&limit=5`, {
      headers: userHeaders(devotee.token),
    });
    record('active devotee reads centers', centersRead.ok && Array.isArray(centersRead.data) && centersRead.data.length >= 1, `status=${centersRead.status}`);

    // 4. Pending & suspended denied save-entry
    for (const [label, u] of [['pending', pendingUser], ['suspended', suspended]]) {
      const saveRes = await fetchJson(`${baseUrl}/functions/v1/save-entry`, {
        method: 'POST',
        headers: userHeaders(u.token),
        body: JSON.stringify({ cardDate: istToday(), payload: { sleep: '22:00', wake: '04:30' }, markComplete: false }),
      });
      record(`${label} user blocked from save-entry`, saveRes.status === 403, `status=${saveRes.status}`);
    }

    // 5. Pending user cannot self-approve
    const selfApprove = await fetchJson(`${baseUrl}/rest/v1/rpc/staff_approve`, {
      method: 'POST',
      headers: userHeaders(pendingUser.token),
      body: JSON.stringify({ p_user_id: pendingUser.userId }),
    });
    record('pending user denied self-approval', !selfApprove.ok && selfApprove.status >= 400, `status=${selfApprove.status}`);

    // 6. Devotee denied staff/admin RPCs
    for (const [rpc, payload] of [
      ['admin_rename_center', { p_center_id: CENTER_1_ID, p_name: 'Hacked' }],
      ['admin_set_app_config', { p_maintenance_message: 'Hacked' }],
      ['get_staff_devotees', {}],
    ]) {
      const res = await fetchJson(`${baseUrl}/rest/v1/rpc/${rpc}`, {
        method: 'POST',
        headers: userHeaders(devotee.token),
        body: JSON.stringify(payload),
      });
      record(`devotee denied ${rpc}`, !res.ok && res.status >= 400, `status=${res.status}`);
    }

    // 7. Staff aal1 (no TOTP) blocked from staff/admin RPCs
    for (const [rpc, payload] of [
      ['get_staff_devotees', {}],
      ['admin_rename_center', { p_center_id: CENTER_1_ID, p_name: 'No TOTP' }],
      ['admin_set_app_config', { p_pause_signup: true }],
    ]) {
      const res = await fetchJson(`${baseUrl}/rest/v1/rpc/${rpc}`, {
        method: 'POST',
        headers: userHeaders(adminAal1.token),
        body: JSON.stringify(payload),
      });
      record(`aal1 admin blocked from ${rpc}`, !res.ok && res.status >= 400, `status=${res.status}`);
    }

    // 8. in_charge center 1 denied cross-center/admin-only RPCs (even before aal2, and strictly at aal2)
    for (const [rpc, payload] of [
      ['admin_rename_center', { p_center_id: CENTER_1_ID, p_name: 'InCharge Rename' }],
      ['admin_set_app_config', { p_pause_reminders: true }],
      ['create_announcement', { p_title: 'Batch post', p_body: 'Blocked', p_center_id: CENTER_1_ID, p_batch_id: BATCH_A_ID }],
      ['staff_invite', { p_email: `other-${runNonce}@test.invalid`, p_center_id: CENTER_2_ID, p_batch_id: BATCH_B_ID, p_invite_role: 'devotee' }],
    ]) {
      const res = await fetchJson(`${baseUrl}/rest/v1/rpc/${rpc}`, {
        method: 'POST',
        headers: userHeaders(inCharge.token),
        body: JSON.stringify(payload),
      });
      record(`in_charge blocked from ${rpc}`, !res.ok && res.status >= 400, `status=${res.status}`);
    }
  } finally {
    for (const userId of createdUserIds) {
      await fetchJson(`${baseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
        headers: serviceHeaders,
      }).catch(() => undefined);
    }
    console.log(`Cleanup complete: deleted ${createdUserIds.length} temporary test user(s).`);
  }

  const failed = results.filter((r) => !r.pass);
  console.log(`Hosted permission harness: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(msg);
    process.exit(msg.startsWith('BLOCKED:') ? 2 : 1);
  });
}
