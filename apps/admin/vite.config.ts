import fs from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function resolveBuildMetadata(env: Record<string, string>): { version: string; commit: string } {
  let version = '0.1.0';
  try {
    const pkgPath = path.resolve(__dirname, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    if (pkg.version) version = pkg.version;
  } catch {
    // fallback version
  }
  const envCommit = (
    env.VITE_GIT_COMMIT
    ?? process.env.VITE_GIT_COMMIT
    ?? env.VITE_BUILD_COMMIT
    ?? process.env.VITE_BUILD_COMMIT
    ?? process.env.VERCEL_GIT_COMMIT_SHA
    ?? process.env.GITHUB_SHA
    ?? ''
  ).trim();
  let commit = envCommit ? envCommit.slice(0, 7) : '';
  if (!commit) {
    try {
      commit = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim();
    } catch {
      commit = 'local';
    }
  }
  return { version, commit: commit || 'local' };
}

function assertNoTestOnlyRulesInLive(mode: string, env: Record<string, string>) {
  const runtime = (env.VITE_SADHANA_ENV ?? process.env.VITE_SADHANA_ENV ?? 'test').trim().toLowerCase();
  if (mode === 'test' || runtime !== 'live') return;

  if ((env.VITE_TEST_ONLY_SCORING ?? process.env.VITE_TEST_ONLY_SCORING ?? '').trim().toLowerCase() === 'true') {
    throw new Error('LIVE_BUILD_REFUSED: VITE_TEST_ONLY_SCORING cannot be true in VITE_SADHANA_ENV=live builds.');
  }

  const repoRoot = path.resolve(__dirname, '../..');
  const inputsReadme = path.join(repoRoot, 'docs/inputs/README.md');
  if (fs.existsSync(inputsReadme)) {
    const readmeText = fs.readFileSync(inputsReadme, 'utf8');
    if (/Scoring status:\s*\*\*BLOCKED\*\*/i.test(readmeText)) {
      throw new Error('LIVE_BUILD_REFUSED: official scoring inputs are still marked BLOCKED in docs/inputs/README.md.');
    }
  }

  const seedPath = path.join(repoRoot, 'supabase/seed.sql');
  if (fs.existsSync(seedPath)) {
    const seedText = fs.readFileSync(seedPath, 'utf8');
    if (/insert\s+into\s+public\.score_rules[\s\S]*?(?:test_only["']?\s*:\s*true|TEST_ONLY)/i.test(seedText)) {
      throw new Error('LIVE_BUILD_REFUSED: TEST_ONLY score_rules are present in supabase/seed.sql.');
    }
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  assertNoTestOnlyRulesInLive(mode, env);
  const buildMeta = resolveBuildMetadata(env);
  const versionPayload = JSON.stringify({
    app: 'sadhana-admin',
    version: buildMeta.version,
    commit: buildMeta.commit,
  });

  return {
    plugins: [
      react(),
      {
        name: 'emit-admin-version-json',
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
      {
        name: 'strip-test-only-preview',
        apply: 'build',
        resolveId(source) {
          if (source.endsWith('testOnlyPreview') || source.endsWith('testOnlyPreview.ts')) {
            return '\0empty-preview';
          }
          return null;
        },
        load(id) {
          if (id === '\0empty-preview') {
            return 'export function buildTestOnlyDataset() { throw new Error("PREVIEW_DISABLED_IN_PROD"); }';
          }
          return null;
        },
      },
    ],
    define: {
      __ADMIN_BUILD_PROD__: JSON.stringify(command === 'build'),
      __ADMIN_APP_VERSION__: JSON.stringify(buildMeta.version),
      __ADMIN_GIT_COMMIT__: JSON.stringify(buildMeta.commit),
    },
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
