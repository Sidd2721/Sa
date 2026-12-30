import test from 'node:test';
import assert from 'node:assert/strict';
import { isClientConfigured, missingClientConfig } from './config';

test('admin config is safe when loaded outside Vite', () => {
  assert.equal(isClientConfigured(), false);
  assert.deepEqual(missingClientConfig(), ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']);
});
