#!/usr/bin/env node
import { createHmac, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const TEST_REF = 'bejrmaqxujrtezgezqiw';
const TEST_HOST = `${TEST_REF}.supabase.co`;
const CTR1 = '10000000-0000-0000-0000-000000000001';
const CTR2 = '10000000-0000-0000-0000-000000000002';

function loadEnvLocal(filePath) {
  const out = {};
  if (!existsSync(filePath)) return out;
  for (const rawLine of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

function base32ToBytes(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const ch of cleaned) {
    value = (value << 5) | alphabet.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotp(secret) {
  const counter = Math.floor(Date.now() / 30000);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac('sha1', base32ToBytes(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
  return code;
}

function istToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000), ...options });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, ok: res.ok, data };
}

function getTestCredentials() {
  const mobileEnv = loadEnvLocal(path.resolve('apps/mobile/.env.local'));
  const baseUrl = (process.env.SUPABASE_TEST_URL ?? mobileEnv.VITE_SUPABASE_URL ?? `https://${TEST_HOST}`).replace(/\/$/, '');
  if (new URL(baseUrl).hostname.toLowerCase() !== TEST_HOST) {
    throw new Error(`REFUSED: only targets ${TEST_HOST}`);
  }
  let anonKey = (process.env.SUPABASE_TEST_PUBLISHABLE_KEY ?? mobileEnv.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  let serviceKey = (process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? '').trim();
  if (!anonKey || !serviceKey) {
    const raw = process.platform === 'win32'
      ? execFileSync('cmd.exe', ['/c', 'npx', 'supabase', 'projects', 'api-keys', '--project-ref', TEST_REF, '-o', 'json'], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      : execFileSync('npx', ['supabase', 'projects', 'api-keys', '--project-ref', TEST_REF, '-o', 'json'], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
    const keys = JSON.parse(raw);
    for (const k of keys) {
      if (!anonKey && (k.id === 'anon' || k.name === 'anon' || k.type === 'publishable')) anonKey ||= k.api_key;
      if (!serviceKey && (k.id === 'service_role' || k.name === 'service_role' || k.type === 'secret')) serviceKey ||= k.api_key;
    }
  }
  if (!anonKey || !serviceKey) throw new Error('Missing TEST anon/service credentials.');
  return { baseUrl, anonKey, serviceKey };
}

async function main() {
  const { baseUrl, anonKey, serviceKey } = getTestCredentials();
  const serviceHdr = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  const anonHdr = { apikey: anonKey, 'Content-Type': 'application/json' };
  const today = istToday();
  const nonce = randomBytes(4).toString('hex');
  const createdUserIds = [];

  const dbRest = (p, opts = {}) => fetchJson(`${baseUrl}/rest/v1/${p}`, {
    ...opts,
    headers: { ...serviceHdr, ...(opts.headers ?? {}) },
  });

  const signIn = async (email, password) => {
    const res = await fetchJson(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: anonHdr,
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok || !res.data?.access_token) {
      throw new Error(`Sign-in failed for ${email}: HTTP ${res.status}`);
    }
    return res.data.access_token;
  };

  const enrollAndVerifyAal2 = async (token, userId) => {
    const enroll = await fetchJson(`${baseUrl}/auth/v1/factors`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ factor_type: 'totp', friendly_name: `qa-${nonce}` }),
    });
    if (!enroll.ok) throw new Error(`MFA enroll failed: HTTP ${enroll.status} ${JSON.stringify(enroll.data)}`);
    const factorId = enroll.data.id;
    const secret = enroll.data.totp.secret;
    const chal = await fetchJson(`${baseUrl}/auth/v1/factors/${factorId}/challenge`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${token}` },
      body: JSON.stringify({}),
    });
    if (!chal.ok) throw new Error(`MFA challenge failed: HTTP ${chal.status}`);
    const code = generateTotp(secret);
    const ver = await fetchJson(`${baseUrl}/auth/v1/factors/${factorId}/verify`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${token}` },
      body: JSON.stringify({ challenge_id: chal.data.id, code }),
    });
    if (!ver.ok || !ver.data?.access_token) throw new Error(`MFA verify failed: HTTP ${ver.status}`);
    const markRes = await dbRest(`staff_members?user_id=eq.${userId}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ totp_enrolled_at: new Date().toISOString() }),
    });
    if (!markRes.ok) throw new Error(`Failed setting totp_enrolled_at: HTTP ${markRes.status}`);
    return ver.data.access_token;
  };

  const createTempAccount = async (label, { centerId, batchId, staffRole = null }) => {
    const email = `p4-${label}-${nonce}@test.invalid`;
    const password = `Qa!${randomBytes(12).toString('base64url')}9`;
    const res = await fetchJson(`${baseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers: serviceHdr,
      body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: `P4 ${label}` } }),
    });
    if (!res.ok || !res.data?.id) throw new Error(`Create auth user ${label} failed: HTTP ${res.status}`);
    const userId = res.data.id;
    createdUserIds.push(userId);

    const pRes = await dbRest('profiles?on_conflict=user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: userId,
        email,
        full_name: `P4 ${label}`,
        birth_date: '1995-01-01',
        status: 'active',
        center_id: centerId,
        batch_id: batchId,
        joined_on: today,
      }),
    });
    if (!pRes.ok) throw new Error(`Create profile ${label} failed: HTTP ${pRes.status}`);

    const aRes = await dbRest('devotee_assignments', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: userId, from_date: today, center_id: centerId, batch_id: batchId }),
    });
    if (!aRes.ok) throw new Error(`Create assignment ${label} failed: HTTP ${aRes.status}`);

    if (staffRole) {
      const sRes = await dbRest('staff_members?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          role: staffRole,
          center_id: staffRole === 'in_charge' ? centerId : null,
        }),
      });
      if (!sRes.ok) throw new Error(`Create staff ${label} failed: HTTP ${sRes.status}`);
    }

    const token = await signIn(email, password);
    return { userId, email, password, token };
  };

  try {
    // Look up official batches
    const b1Res = await dbRest(`batches?center_id=eq.${CTR1}&select=id,name`);
    const b2Res = await dbRest(`batches?center_id=eq.${CTR2}&select=id,name`);
    assert.equal(b1Res.ok, true);
    assert.equal(b2Res.ok, true);
    const byName1 = Object.fromEntries(b1Res.data.map((b) => [b.name, b.id]));
    const byName2 = Object.fromEntries(b2Res.data.map((b) => [b.name, b.id]));

    const sahadev = await createTempAccount('sahadev', { centerId: CTR1, batchId: byName1['Sahadev'] });
    const nakula = await createTempAccount('nakula', { centerId: CTR1, batchId: byName1['Nakula'] });
    const arjuna = await createTempAccount('arjuna', { centerId: CTR1, batchId: byName1['Arjuna'] });
    const inCharge2 = await createTempAccount('incharge2', { centerId: CTR2, batchId: byName2['Nakula'], staffRole: 'in_charge' });
    const admin1 = await createTempAccount('admin1', { centerId: CTR1, batchId: byName1['Nakula'], staffRole: 'admin' });

    const inCharge2Aal2 = await enrollAndVerifyAal2(inCharge2.token, inCharge2.userId);
    const admin1Aal2 = await enrollAndVerifyAal2(admin1.token, admin1.userId);

    // 1. Edge Functions auth / role / scope matrix
    const expiredJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDAwMDAwMC0wMDAwLTAwMDAtMDAwMC0wMDAwMDAwMDAwMDAiLCJleHAiOjE1MDAwMDAwMDB9.sig';
    const edgeCases = [];
    for (const fn of ['save-entry', 'delete-account', 'create-account', 'send-push', 'send-reminders']) {
      const noTok = await fetchJson(`${baseUrl}/functions/v1/${fn}`, { method: 'POST', body: '{}' });
      const forged = await fetchJson(`${baseUrl}/functions/v1/${fn}`, {
        method: 'POST',
        headers: { Authorization: 'Bearer forged.jwt.token', 'x-cron-secret': 'wrong', 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true, provider: 'email' }),
      });
      const expired = await fetchJson(`${baseUrl}/functions/v1/${fn}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${expiredJwt}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true, provider: 'email' }),
      });
      const badOrigin = await fetchJson(`${baseUrl}/functions/v1/${fn}`, {
        method: 'POST',
        headers: { Origin: 'https://evil.example' },
        body: '{}',
      });
      assert.ok([401, 403].includes(noTok.status), `${fn} noTok got ${noTok.status}`);
      assert.ok([401, 403].includes(forged.status), `${fn} forged got ${forged.status}`);
      assert.ok([401, 403].includes(expired.status), `${fn} expired got ${expired.status}`);
      assert.equal(badOrigin.status, 403, `${fn} badOrigin got ${badOrigin.status}`);
      edgeCases.push({ fn, noTok: noTok.status, forged: forged.status, expired: expired.status, badOrigin: badOrigin.status });
    }

    // Devotee & aal1 staff & wrong-center in_charge on create-account; devotee on cron functions
    const devOnCreate = await fetchJson(`${baseUrl}/functions/v1/create-account`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${sahadev.token}` },
      body: JSON.stringify({ action: 'create', email: `x-${nonce}@test.invalid`, fullName: 'Test', centerId: CTR1, batchId: byName1['Nakula'] }),
    });
    assert.equal(devOnCreate.status, 403);

    const aal1OnCreate = await fetchJson(`${baseUrl}/functions/v1/create-account`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${admin1.token}` },
      body: JSON.stringify({ action: 'create', email: `x-${nonce}@test.invalid`, fullName: 'Test', centerId: CTR1, batchId: byName1['Nakula'] }),
    });
    assert.equal(aal1OnCreate.status, 403);

    const wrongCenterOnCreate = await fetchJson(`${baseUrl}/functions/v1/create-account`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${inCharge2Aal2}` },
      body: JSON.stringify({ action: 'create', email: `x-${nonce}@test.invalid`, fullName: 'Test', centerId: CTR1, batchId: byName1['Nakula'] }),
    });
    assert.equal(wrongCenterOnCreate.status, 403);

    const devOnPush = await fetchJson(`${baseUrl}/functions/v1/send-push`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${sahadev.token}` },
      body: '{}',
    });
    assert.equal(devOnPush.status, 403);
    const devOnRem = await fetchJson(`${baseUrl}/functions/v1/send-reminders`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${sahadev.token}` },
      body: '{}',
    });
    assert.equal(devOnRem.status, 403);

    // save-entry validation & schema_version rejection live
    const badSleep = await fetchJson(`${baseUrl}/functions/v1/save-entry`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${nakula.token}` },
      body: JSON.stringify({ cardDate: today, payload: { schema_version: 2, sleep: 'banana', wake: '05:00', chanting: 16, day_rest: 0 }, markComplete: true }),
    });
    assert.equal(badSleep.status, 422);
    assert.equal(badSleep.data?.field, 'sleep');

    const oldSchema = await fetchJson(`${baseUrl}/functions/v1/save-entry`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${nakula.token}` },
      body: JSON.stringify({ cardDate: today, payload: { schema_version: 1, sleep: '22:00', wake: '05:00', chanting: 16, day_rest: 0 }, markComplete: true }),
    });
    assert.equal(oldSchema.status, 426);
    assert.equal(oldSchema.data?.updateRequired, true);

    // 2. Hand-worked 3-batch live comparison via save-entry -> get_my_home_snapshot & get_staff_devotee_detail
    const saveCard = async (token, payload) => {
      const res = await fetchJson(`${baseUrl}/functions/v1/save-entry`, {
        method: 'POST',
        headers: { ...anonHdr, Authorization: `Bearer ${token}` },
        body: JSON.stringify({ cardDate: today, payload, markComplete: true }),
      });
      assert.equal(res.status, 200, `save-entry failed: ${JSON.stringify(res.data)}`);
      return res.data.data;
    };

    const callRpc = async (token, fn, body = {}) => {
      const res = await fetchJson(`${baseUrl}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { ...anonHdr, Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      assert.equal(res.ok, true, `RPC ${fn} failed (${res.status}): ${JSON.stringify(res.data)}`);
      return res.data;
    };

    await saveCard(sahadev.token, {
      schema_version: 2, sleep: '22:29', wake: '04:30', chanting: 8, reading: 30, sp_lecture: 60, seva: 30, sloka: 1,
    });
    const sahHome = await callRpc(sahadev.token, 'get_my_home_snapshot', { p_card_date: today });
    const sahDet = await callRpc(admin1Aal2, 'get_staff_devotee_detail', { p_user_id: sahadev.userId });
    assert.equal(sahHome.card.score.body.earned, 25);
    assert.equal(sahHome.card.score.body.maximum, 25);
    assert.equal(sahHome.week_summary.dimensions.body, 100);
    assert.equal(sahHome.week_summary.dimensions.hearing, 100);
    assert.equal(sahHome.week_summary.dimensions.seva, 50);
    assert.equal(sahHome.week_summary.dimensions.soul, 83.3);
    assert.deepEqual(sahDet.weeks_summary[0].dimensions, sahHome.week_summary.dimensions);

    await saveCard(nakula.token, {
      schema_version: 2, sleep: '22:45', wake: '04:45', chanting: 16, day_rest: 60,
      mangal_aarti: true, morning_class: true, reading: 150, sp_lecture: 30, seva: 60, sloka: 1,
    });
    const nakHome = await callRpc(nakula.token, 'get_my_home_snapshot', { p_card_date: today });
    const nakDet = await callRpc(admin1Aal2, 'get_staff_devotee_detail', { p_user_id: nakula.userId });
    assert.equal(nakHome.card.score.body.earned, 35);
    assert.equal(nakHome.card.score.body.maximum, 50);
    assert.equal(nakHome.card.score.morning.earned, 30);
    assert.equal(nakHome.card.score.morning.maximum, 45);
    assert.equal(nakHome.week_summary.dimensions.body, 70);
    assert.equal(nakHome.week_summary.dimensions.hearing, 50);
    assert.equal(nakHome.week_summary.dimensions.seva, 50);
    assert.equal(nakHome.week_summary.dimensions.soul, 79.2);
    assert.deepEqual(nakDet.weeks_summary[0].dimensions, nakHome.week_summary.dimensions);

    await saveCard(arjuna.token, {
      schema_version: 2, sleep: '22:20', wake: '04:30', chanting: 16, day_rest: 40,
      mangal_aarti: true, narasimha_aarti: true, tulasi_aarti: true, guru_puja: true, morning_class: true,
      reading: 105, sp_lecture: 60, sm_lecture: 30, gs_ns_class: 60, seva: 150, preaching: 30, sloka: 1,
    });
    const arjHome = await callRpc(arjuna.token, 'get_my_home_snapshot', { p_card_date: today });
    const arjDet = await callRpc(admin1Aal2, 'get_staff_devotee_detail', { p_user_id: arjuna.userId });
    assert.equal(arjHome.card.score.body.earned, 50);
    assert.equal(arjHome.card.score.body.maximum, 50);
    assert.equal(arjHome.card.score.morning.earned, 45);
    assert.equal(arjHome.week_summary.dimensions.body, 100);
    assert.equal(arjHome.week_summary.dimensions.hearing, 83.3);
    assert.equal(arjHome.week_summary.dimensions.seva, 75);
    assert.equal(arjHome.week_summary.dimensions.soul, 83.3);
    assert.deepEqual(arjDet.weeks_summary[0].dimensions, arjHome.week_summary.dimensions);

    // 3. Suspend & Password Reset revocation checks
    await callRpc(admin1Aal2, 'staff_actions', { p_target_user_id: sahadev.userId, p_action: 'suspend', p_payload: {} });
    const suspSave = await fetchJson(`${baseUrl}/functions/v1/save-entry`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${sahadev.token}` },
      body: JSON.stringify({ cardDate: today, payload: { schema_version: 2, sleep: '22:00', wake: '05:00', chanting: 16 }, markComplete: true }),
    });
    assert.equal(suspSave.status, 403);
    const suspHome = await fetchJson(`${baseUrl}/rest/v1/rpc/get_my_home_snapshot`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${sahadev.token}` },
      body: '{}',
    });
    assert.equal(suspHome.ok, false);

    const resetRes = await fetchJson(`${baseUrl}/functions/v1/create-account`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${admin1Aal2}` },
      body: JSON.stringify({ action: 'reset_password', userId: nakula.userId }),
    });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.data.mustChangePassword, true);
    const oldPwTry = await fetchJson(`${baseUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: anonHdr,
      body: JSON.stringify({ email: nakula.email, password: nakula.password }),
    });
    assert.equal(oldPwTry.ok, false);
    const tempTok = await signIn(nakula.email, resetRes.data.temporaryPassword);
    const cleared = await callRpc(tempTok, 'complete_required_password_change');
    assert.equal(cleared.must_change_password, false);

    // 4. Live self-service delete-account works even when user has audit_log references
    const delFail = await fetchJson(`${baseUrl}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${sahadev.token}` },
      body: JSON.stringify({ confirm: true, provider: 'email', password: 'wrong-password' }),
    });
    assert.equal(delFail.status, 401);

    const delOk = await fetchJson(`${baseUrl}/functions/v1/delete-account`, {
      method: 'POST',
      headers: { ...anonHdr, Authorization: `Bearer ${sahadev.token}` },
      body: JSON.stringify({ confirm: true, provider: 'email', password: sahadev.password }),
    });
    assert.equal(delOk.status, 200, `delete-account failed: ${JSON.stringify(delOk.data)}`);
    const deletedIdx = createdUserIds.indexOf(sahadev.userId);
    if (deletedIdx >= 0) createdUserIds.splice(deletedIdx, 1);

    console.log(JSON.stringify({
      ok: true,
      edgeCases,
      roleScopeChecks: {
        devOnCreate: devOnCreate.status,
        aal1OnCreate: aal1OnCreate.status,
        wrongCenterOnCreate: wrongCenterOnCreate.status,
        devOnPush: devOnPush.status,
        devOnRem: devOnRem.status,
        badSleep: badSleep.status,
        oldSchema: oldSchema.status,
      },
      threeBatchComparison: {
        sahadev: { dailyBody: `${sahHome.card.score.body.earned}/${sahHome.card.score.body.maximum}`, weekDims: sahHome.week_summary.dimensions },
        nakula: { dailyBody: `${nakHome.card.score.body.earned}/${nakHome.card.score.body.maximum}`, dailyMorning: `${nakHome.card.score.morning.earned}/${nakHome.card.score.morning.maximum}`, weekDims: nakHome.week_summary.dimensions },
        arjuna: { dailyBody: `${arjHome.card.score.body.earned}/${arjHome.card.score.body.maximum}`, dailyMorning: `${arjHome.card.score.morning.earned}/${arjHome.card.score.morning.maximum}`, weekDims: arjHome.week_summary.dimensions },
      },
      revocationChecks: {
        suspendedSaveStatus: suspSave.status,
        suspendedHomeStatus: suspHome.status,
        oldPasswordRejectedStatus: oldPwTry.status,
        tempPasswordResetCleared: cleared.must_change_password === false,
        selfDeleteWithAuditRowsStatus: delOk.status,
      },
    }, null, 2));
  } finally {
    // Clean up all temporary users, audit rows, invitations, and stats cleanly
    await dbRest(`invitations?email=like.*${nonce}*`, { method: 'DELETE' });
    for (const uid of createdUserIds) {
      const delRes = await fetchJson(`${baseUrl}/auth/v1/admin/users/${uid}`, {
        method: 'DELETE',
        headers: serviceHdr,
      });
      if (!delRes.ok && delRes.status !== 404) {
        throw new Error(`Cleanup deleteUser(${uid}) failed: HTTP ${delRes.status} ${JSON.stringify(delRes.data)}`);
      }
    }
    const { serviceKey: sk, baseUrl: bu } = { serviceKey, baseUrl };
    await fetchJson(`${bu}/rest/v1/rpc/refresh_center_stats`, {
      method: 'POST',
      headers: { apikey: sk, Authorization: `Bearer ${sk}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_week_start: '2026-12-28' }),
    });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
