import { readFile } from 'node:fs/promises';
import { readdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const args = new Set(process.argv.slice(2));
const skipDist = args.has('--no-dist');
// Supabase CLI writes short-lived local container credentials here. They are
// runtime artifacts, never application source or deployable client assets.
const ignored = new Set(['node_modules', '.git', '.supabase-cli-home', '.temp', ...(skipDist ? ['dist'] : [])]);
const patterns = [
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
  /sb_secret_[A-Za-z0-9_-]{20,}/,
  /SUPABASE_SERVICE_ROLE_KEY\s*=\s*(?!['"<$])[^\s<][^\s]*/,
  /SUPABASE_ACCESS_TOKEN\s*=\s*(?!['"<$])[^\s<][^\s]*/,
  /AIza[0-9A-Za-z_-]{30,}/,
];

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (ignored.has(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(full));
    else if (/\.(ts|tsx|js|mjs|json|html|css|toml|yml|yaml|md|env|example)$/.test(entry.name)) files.push(full);
  }
  return files;
}

const findings = [];
for (const file of await walk(root)) {
  const text = await readFile(file, 'utf8');
  if (file.endsWith('.env.example')) continue;
  for (const pattern of patterns) if (pattern.test(text)) findings.push(path.relative(root, file));
}
if (findings.length) { console.error(`Potential secrets found in: ${[...new Set(findings)].join(', ')}`); process.exit(1); }
console.log('secret scan passed');
