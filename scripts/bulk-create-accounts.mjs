#!/usr/bin/env node
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertHostedTestTarget } from './qa-hosted-permissions.mjs';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function generateTempPassword(length = 16) {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_';
  const all = upper + lower + digits + symbols;
  const pick = (pool) => pool[randomBytes(4).readUInt32BE(0) % pool.length];
  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < length) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomBytes(4).readUInt32BE(0) % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function parseCsvLine(line) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export function parseBulkAccountsCsv(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const first = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = first.includes('email');
  const startIdx = hasHeader ? 1 : 0;
  const colIndex = (name, fallback) => (hasHeader ? first.indexOf(name) : fallback);
  const idxEmail = colIndex('email', 0);
  const idxCenter = colIndex('center', 1);
  const idxBatch = colIndex('batch', 2);
  const idxRole = colIndex('role', 3);
  const idxName = colIndex('full_name', -1);

  const rows = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    rows.push({
      rowNumber: i + 1,
      email: (cols[idxEmail] ?? '').trim().toLowerCase(),
      center: (cols[idxCenter] ?? '').trim(),
      batch: (cols[idxBatch] ?? '').trim(),
      role: ((cols[idxRole] ?? 'devotee').trim().toLowerCase()) || 'devotee',
      fullName: idxName >= 0 ? (cols[idxName] ?? '').trim() : '',
    });
  }
  return rows;
}

function csvEscape(value) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

function istToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000), ...options });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: res.ok, status: res.status, data };
}

async function main() {
  const rawUrl = (process.env.SUPABASE_TEST_URL ?? process.env.SUPABASE_URL ?? '').trim();
  const serviceKey = (process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  const csvPath = (process.argv[2] ?? process.env.BULK_ACCOUNTS_CSV ?? '').trim();

  if (!rawUrl || !serviceKey || !csvPath) {
    console.error(
      'BLOCKED: set SUPABASE_TEST_URL, SUPABASE_TEST_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY), and pass CSV path (email,center,batch,role).',
    );
    process.exit(2);
  }

  const baseUrl = assertHostedTestTarget(rawUrl);
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };

  const [centersRes, batchesRes] = await Promise.all([
    fetchJson(`${baseUrl}/rest/v1/centers?select=id,name`, { headers }),
    fetchJson(`${baseUrl}/rest/v1/batches?select=id,center_id,name`, { headers }),
  ]);
  if (!centersRes.ok || !batchesRes.ok) {
    throw new Error(`Failed loading centers/batches: centers=${centersRes.status}, batches=${batchesRes.status}`);
  }

  const centers = centersRes.data ?? [];
  const batches = batchesRes.data ?? [];
  const findCenterId = (val) =>
    UUID_RE.test(val)
      ? centers.find((c) => c.id === val)?.id ?? null
      : centers.find((c) => c.name.trim().toLowerCase() === val.toLowerCase())?.id ?? null;
  const findBatchId = (centerId, val) =>
    UUID_RE.test(val)
      ? batches.find((b) => b.id === val && b.center_id === centerId)?.id ?? null
      : batches.find((b) => b.center_id === centerId && b.name.trim().toLowerCase() === val.toLowerCase())?.id ?? null;

  const rows = parseBulkAccountsCsv(readFileSync(path.resolve(csvPath), 'utf8'));
  const today = istToday();
  const outRecords = ['email,role,center_id,batch_id,temporary_password'];
  let createdCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const row of rows) {
    if (!EMAIL_RE.test(row.email) || !['devotee', 'in_charge', 'admin'].includes(row.role)) {
      failedCount += 1;
      continue;
    }
    const centerId = findCenterId(row.center);
    const batchId = centerId ? findBatchId(centerId, row.batch) : null;
    if (!centerId || !batchId) {
      failedCount += 1;
      continue;
    }

    const existing = await fetchJson(
      `${baseUrl}/rest/v1/profiles?select=user_id&email=eq.${encodeURIComponent(row.email)}&limit=1`,
      { headers },
    );
    if (existing.ok && Array.isArray(existing.data) && existing.data.length > 0) {
      skippedCount += 1;
      continue;
    }

    const tempPassword = generateTempPassword(16);
    const fullName = row.fullName.length >= 2 ? row.fullName.slice(0, 80) : 'New devotee';
    const createdAuth = await fetchJson(`${baseUrl}/auth/v1/admin/users`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        email: row.email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      }),
    });
    if (!createdAuth.ok || !createdAuth.data?.id) {
      failedCount += 1;
      continue;
    }
    const userId = createdAuth.data.id;
    const staffRole = row.role === 'devotee' ? null : row.role;

    await fetchJson(`${baseUrl}/rest/v1/invitations?on_conflict=email`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        email: row.email,
        center_id: centerId,
        batch_id: batchId,
        role: staffRole,
        invite_role: row.role,
        expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
        accepted_at: new Date().toISOString(),
      }),
    });

    const profRes = await fetchJson(`${baseUrl}/rest/v1/profiles?on_conflict=user_id`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        user_id: userId,
        email: row.email,
        full_name: fullName,
        status: 'active',
        center_id: centerId,
        batch_id: batchId,
        joined_on: today,
        must_change_password: true,
      }),
    });
    if (!profRes.ok) {
      failedCount += 1;
      continue;
    }

    if (staffRole) {
      await fetchJson(`${baseUrl}/rest/v1/staff_members?on_conflict=user_id`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          user_id: userId,
          role: staffRole,
          center_id: staffRole === 'in_charge' ? centerId : null,
        }),
      });
    }

    await fetchJson(`${baseUrl}/rest/v1/devotee_assignments`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({
        user_id: userId,
        from_date: today,
        center_id: centerId,
        batch_id: batchId,
      }),
    });

    await fetchJson(`${baseUrl}/rest/v1/audit_log`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({
        actor_id: null,
        action: 'bulk_create_account',
        target_user_id: userId,
        detail: { center_id: centerId, batch_id: batchId, role: row.role },
      }),
    });

    outRecords.push(
      [row.email, row.role, centerId, batchId, tempPassword].map(csvEscape).join(','),
    );
    createdCount += 1;
  }

  const outPath = path.resolve('test-reports', 'bulk-temp-passwords.csv');
  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${outRecords.join('\n')}\n`, { mode: 0o600 });

  console.log(`Bulk account creation complete: created=${createdCount}, skipped=${skippedCount}, failed=${failedCount}. Passwords saved to ${outPath}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(msg);
    process.exit(msg.startsWith('BLOCKED:') ? 2 : 1);
  });
}
