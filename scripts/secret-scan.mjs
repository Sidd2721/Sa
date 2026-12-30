import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const args = new Set(process.argv.slice(2));
const skipDist = args.has('--no-dist');

// Supabase CLI writes short-lived local container credentials here. They are
// runtime artifacts, never application source or deployable client assets.
const ignoredDirs = new Set([
  'node_modules',
  '.git',
  '.supabase-cli-home',
  '.temp',
  '.gradle',
  '.gradle-builder',
  ...(skipDist ? ['dist'] : []),
]);

const ignoredRelativeDirs = new Set([
  'apps/mobile/android/app/build',
  'apps/mobile/android/build',
  'apps/mobile/android/.gradle',
  'test-reports',
]);

const patterns = [
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
  /sb_secret_[A-Za-z0-9_-]{20,}/,
  /SUPABASE_SERVICE_ROLE_KEY\s*=\s*(?!['"<$])[^\s<][^\s]*/,
  /SUPABASE_ACCESS_TOKEN\s*=\s*(?!['"<$])[^\s<][^\s]*/,
  /AIza[0-9A-Za-z_-]{30,}/,
];

function isLocalIgnoredCredentialFile(relPath, fileName) {
  const normalized = relPath.replaceAll('\\', '/');
  // Never ignore anything inside dist/ — built web bundles must always be scanned.
  if (normalized.split('/').includes('dist')) return false;
  if (fileName === 'google-services.json') return true;
  if (fileName === '.env' || (fileName.startsWith('.env.') && fileName !== '.env.example')) return true;
  if (/\.(?:jks|keystore)$/i.test(fileName)) return true;
  if (/(?:service-account|firebase-adminsdk).*\.json$/i.test(fileName)) return true;
  return false;
}

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (ignoredDirs.has(entry.name)) continue;
    const full = path.join(directory, entry.name);
    const rel = path.relative(root, full).replaceAll('\\', '/');
    if (entry.isDirectory()) {
      if (ignoredRelativeDirs.has(rel)) continue;
      files.push(...await walk(full));
    } else if (/\.(ts|tsx|js|mjs|json|html|css|toml|yml|yaml|md|env|example|local)$/.test(entry.name)) {
      if (isLocalIgnoredCredentialFile(rel, entry.name)) continue;
      files.push(full);
    }
  }
  return files;
}

const findings = [];
for (const file of await walk(root)) {
  const text = await readFile(file, 'utf8');
  if (file.endsWith('.env.example')) continue;
  for (const pattern of patterns) {
    if (pattern.test(text)) findings.push(path.relative(root, file));
  }
}
if (findings.length) {
  console.error(`Potential secrets found in: ${[...new Set(findings)].join(', ')}`);
  process.exit(1);
}
console.log('secret scan passed');
