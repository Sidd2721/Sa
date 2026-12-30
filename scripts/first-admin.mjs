#!/usr/bin/env node
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const supabaseUrl = (process.env.SUPABASE_URL ?? process.env.SUPABASE_TEST_URL ?? '').replace(/\/$/, '');
const secretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const userIdArg = (process.env.FIRST_ADMIN_USER_ID ?? '').trim();
const emailArg = (process.env.FIRST_ADMIN_EMAIL ?? '').trim().toLowerCase();
const fullName = (process.env.FIRST_ADMIN_NAME ?? 'Sadhana Admin').trim();
const birthDate = (process.env.FIRST_ADMIN_BIRTH_DATE ?? '1980-01-01').trim();

if (!supabaseUrl || !secretKey || (!userIdArg && !emailArg)) {
  console.error(
    'BLOCKED: set SUPABASE_URL, SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY), and FIRST_ADMIN_EMAIL or FIRST_ADMIN_USER_ID in the deployment environment; never commit secrets.',
  );
  process.exit(2);
}

const headers = {
  apikey: secretKey,
  Authorization: `Bearer ${secretKey}`,
  'Content-Type': 'application/json',
};

function istToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function fetchJson(url, init = {}) {
  const response = await fetch(url, { ...init, headers: { ...headers, ...(init.headers ?? {}) } });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from ${url}: ${data?.msg ?? data?.message ?? text}`);
  }
  return data;
}

async function promptPasswordIfNeeded() {
  if (process.env.FIRST_ADMIN_PASSWORD) return process.env.FIRST_ADMIN_PASSWORD;
  if (!process.stdin.isTTY) {
    console.error('BLOCKED: FIRST_ADMIN_PASSWORD not set and no interactive TTY available to prompt safely.');
    process.exit(2);
  }
  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question('Enter initial password for new admin (min 12 chars, input visible only locally): ');
    if (answer.trim().length < 12) throw new Error('Admin password must be at least 12 characters.');
    return answer.trim();
  } finally {
    rl.close();
  }
}

async function resolveOrCreateUser() {
  if (userIdArg) {
    const user = await fetchJson(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userIdArg)}`);
    return { id: user.id, email: String(user.email ?? emailArg).toLowerCase() };
  }

  const list = await fetchJson(`${supabaseUrl}/auth/v1/admin/users?page=1&per_page=1000`);
  const users = Array.isArray(list?.users) ? list.users : [];
  const existing = users.find((u) => String(u.email ?? '').toLowerCase() === emailArg);
  if (existing) {
    return { id: existing.id, email: emailArg };
  }

  const password = await promptPasswordIfNeeded();
  const created = await fetchJson(`${supabaseUrl}/auth/v1/admin/users`, {
    method: 'POST',
    body: JSON.stringify({
      email: emailArg,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    }),
  });
  return { id: created.id, email: emailArg };
}

async function main() {
  const user = await resolveOrCreateUser();
  const today = istToday();

  await fetchJson(`${supabaseUrl}/rest/v1/profiles?on_conflict=user_id`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      user_id: user.id,
      email: user.email,
      full_name: fullName,
      birth_date: birthDate,
      status: 'active',
      joined_on: today,
    }),
  });

  await fetchJson(`${supabaseUrl}/rest/v1/staff_members?on_conflict=user_id`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      user_id: user.id,
      role: 'admin',
      center_id: null,
    }),
  });

  const factors = await fetchJson(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(user.id)}/factors`).catch(() => []);
  const hasVerifiedTotp = Array.isArray(factors) && factors.some((f) => f.factor_type === 'totp' && f.status === 'verified');

  console.log(`Admin ready: user_id=${user.id}, email=${user.email}`);
  console.log(`TOTP verified: ${hasVerifiedTotp ? 'YES' : 'NO (sign in to Admin Dashboard to enroll TOTP in the UI)'}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
