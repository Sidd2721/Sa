import path from 'node:path';
import fs from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const TEST_HOST = 'bejrmaqxujrtezgezqiw.supabase.co';
const FORBIDDEN_LIVE_HOSTS = new Set([TEST_HOST, 'localhost', '127.0.0.1', '10.0.2.2']);
const LIVE_TEST_ONLY_MARKERS = [
  'TEST_ONLY_password',
  'TEST_ONLY Mumbai',
  'TEST_ONLY Pune',
  'TEST_ONLY Batch',
  'TEST_ONLY Sahadev',
  'TEST_ONLY-1',
  '"test_only":true',
  'test_only_preview',
];

function liveBuildGuard(env: Record<string, string>): Plugin {
  const runtime = (env.VITE_SADHANA_ENV ?? 'test').trim().toLowerCase();
  return {
    name: 'sadhana-live-build-guard',
    buildStart() {
      if (runtime !== 'live') return;

      const url = (env.VITE_SUPABASE_URL ?? '').trim();
      if (!url) {
        throw new Error('LIVE_BUILD_REFUSED: VITE_SUPABASE_URL is required when VITE_SADHANA_ENV=live.');
      }
      const hostname = new URL(url).hostname.toLowerCase();
      if (FORBIDDEN_LIVE_HOSTS.has(hostname)) {
        throw new Error(`LIVE_BUILD_REFUSED: VITE_SUPABASE_URL (${hostname}) points to a non-live host.`);
      }

      for (const [key, value] of Object.entries(env)) {
        if (!key.startsWith('VITE_')) continue;
        if (/test_only/i.test(key) || /test_only/i.test(value)) {
          throw new Error(`LIVE_BUILD_REFUSED: Client env ${key} contains a TEST_ONLY marker.`);
        }
      }

      const seedPath = path.resolve(__dirname, '../../supabase/seed.sql');
      if (fs.existsSync(seedPath)) {
        const seedContent = fs.readFileSync(seedPath, 'utf8');
        if (/TEST_ONLY|"test_only"\s*:\s*true/i.test(seedContent)) {
          throw new Error(
            'LIVE_BUILD_REFUSED: TEST_ONLY score rules or seed markers are present in supabase/seed.sql. Supply official inputs and remove TEST_ONLY rules before building with VITE_SADHANA_ENV=live.',
          );
        }
      }
    },
    generateBundle(_options, bundle) {
      if (runtime !== 'live') return;
      for (const [fileName, asset] of Object.entries(bundle)) {
        if (asset.type !== 'chunk') continue;
        for (const marker of LIVE_TEST_ONLY_MARKERS) {
          if (asset.code.includes(marker)) {
            throw new Error(`LIVE_BUILD_REFUSED: Built chunk ${fileName} contains TEST_ONLY marker "${marker}".`);
          }
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (mode === 'phone') {
    const url = (env.VITE_SUPABASE_URL ?? '').trim();
    const runtime = (env.VITE_SADHANA_ENV ?? 'test').trim().toLowerCase();
    if (runtime !== 'test') throw new Error('PHONE_BUILD_REFUSED: VITE_SADHANA_ENV must be test.');
    if (!url) throw new Error('PHONE_BUILD_REFUSED: VITE_SUPABASE_URL is required.');
    if (new URL(url).hostname !== TEST_HOST) throw new Error(`PHONE_BUILD_REFUSED: expected ${TEST_HOST}.`);
    if (!(env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim()) {
      throw new Error('PHONE_BUILD_REFUSED: VITE_SUPABASE_PUBLISHABLE_KEY is required.');
    }
  }
  return {
    plugins: [react(), liveBuildGuard(env)],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react-dom/') || id.includes('node_modules/react/') || id.includes('node_modules/scheduler/')) {
              return 'vendor-react';
            }
            if (id.includes('node_modules/@supabase/')) {
              return 'vendor-supabase';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'vendor-lucide';
            }
            return undefined;
          },
        },
      },
    },
  };
});
