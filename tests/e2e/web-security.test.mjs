import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('web worker has SPA fallback and required security headers', async () => {
  const source = await readFile(new URL('../../workers/sadhana-web-worker.ts', import.meta.url), 'utf8');
  for (const text of ['index.html', 'Content-Security-Policy', 'Strict-Transport-Security', "frame-ancestors 'none'", 'X-Content-Type-Options']) assert.match(source, new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
});
