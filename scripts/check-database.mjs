import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve('supabase/migrations');
const sql = fs.readdirSync(root).filter((file) => file.endsWith('.sql')).sort().map((file) => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
const tables = [...sql.matchAll(/create table(?: if not exists)? public\.([a-z_]+)/gi)].map((match) => match[1]);
const missingRls = tables.filter((table) => !new RegExp(`alter table public\\.${table} enable row level security`, 'i').test(sql));
if (missingRls.length) throw new Error(`Tables without RLS: ${missingRls.join(', ')}`);
if (!/revoke all on all tables in schema public from anon, authenticated/i.test(sql)) throw new Error('Explicit table revocation missing');
if (!/grant usage on schema public to anon, authenticated, service_role/i.test(sql)) throw new Error('Explicit schema grants missing');
if (!/security definer/i.test(sql) || !/set search_path = public, private, auth/i.test(sql)) throw new Error('Access helper hardening missing');
console.log(`database static check passed: ${tables.length} public tables, all have RLS and explicit grants`);
