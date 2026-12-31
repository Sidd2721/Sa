import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function resolveMobileBuildMetadata(env: Record<string, string>): {
  version: string;
  androidCode: number;
  commit: string;
} {
  let version = '1.0.5';
  let androidCode = 6;
  try {
    const configSrc = fs.readFileSync(path.resolve(__dirname, 'src/config.ts'), 'utf8');
    const verMatch = /export const APP_VERSION = '([^']+)'/.exec(configSrc);
    const codeMatch = /export const APP_ANDROID_CODE = (\d+)/.exec(configSrc);
    if (verMatch?.[1]) version = verMatch[1];
    if (codeMatch?.[1]) androidCode = Number.parseInt(codeMatch[1], 10);
  } catch {
    // fallback values
  }

  const envCommit = (
    env.VITE_GIT_COMMIT ??
    process.env.VITE_GIT_COMMIT ??
    env.VERCEL_GIT_COMMIT_SHA ??
    process.env.VERCEL_GIT_COMMIT_SHA ??
    env.GITHUB_SHA ??
    process.env.GITHUB_SHA ??
    ''
  ).trim();
  let commit = envCommit ? envCommit.slice(0, 7) : '';
  if (!commit) {
    try {
      commit = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString('utf8')
        .trim();
    } catch {
      commit = 'local';
    }
  }
  return { version, androidCode, commit: commit || 'local' };
}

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
  const buildMeta = resolveMobileBuildMetadata(env);
  const versionPayload = JSON.stringify(
    {
      app: 'sadhana-mobile',
      version: buildMeta.version,
      androidCode: buildMeta.androidCode,
      commit: buildMeta.commit,
    },
    null,
    2,
  );

  return {
    define: {
      'import.meta.env.VITE_GIT_COMMIT': JSON.stringify(buildMeta.commit),
    },
    plugins: [
      react(),
      liveBuildGuard(env),
      {
        name: 'emit-mobile-version-json',
        configureServer(server) {
          server.middlewares.use('/version.json', (_req, res) => {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(versionPayload);
          });
        },
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'version.json',
            source: versionPayload,
          });
        },
      },
    ],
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
