import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../../', import.meta.url);

async function text(relativePath) {
  return readFile(new URL(relativePath, root), 'utf8');
}

test('Cloudflare Worker keeps the SPA shell fresh and supports the hosted auth transports', async () => {
  const worker = await text('workers/sadhana-web-worker.ts');
  assert.match(worker, /pathname === '\/' \|\| pathname === '\/index\.html' \|\| pathname === '\/sw\.js'/);
  assert.match(worker, /no-cache, no-store, must-revalidate/);
  assert.match(worker, /max-age=31536000, immutable/);
  assert.match(worker, /wss:\/\/\*\.supabase\.co/);
  assert.match(worker, /accounts\.google\.com/);
  assert.match(worker, /APP_KIND === 'admin'/);
  assert.match(worker, /request\.method === 'GET' \|\| request\.method === 'HEAD'/);
});

test('Cloudflare deployment is deferred to production while worker configs stay valid', async () => {
  const workflow = await text('.github/workflows/deploy-web.yml');
  assert.doesNotMatch(workflow, /versions upload/);
  assert.match(workflow, /DEFERRED TO PRODUCTION/i);
  assert.match(workflow, /\n\s*deploy:\s*\n\s*if:\s*false\b/);
  assert.match(workflow, /wrangler deploy --config/);
  assert.match(workflow, /CLOUDFLARE_API_TOKEN/);
  assert.match(workflow, /CLOUDFLARE_ACCOUNT_ID/);
});

test('Cloudflare Worker configs identify mobile and admin applications', async () => {
  const mobile = await text('workers/wrangler.mobile.toml');
  const admin = await text('workers/wrangler.admin.toml');
  assert.match(mobile, /workers_dev = true/);
  assert.match(mobile, /APP_KIND = "mobile"/);
  assert.match(mobile, /binding = "ASSETS"/);
  assert.match(mobile, /run_worker_first = true/);
  assert.match(admin, /workers_dev = true/);
  assert.match(admin, /APP_KIND = "admin"/);
  assert.match(admin, /binding = "ASSETS"/);
  assert.match(admin, /run_worker_first = true/);
});
