import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const TEST_HOST = 'bejrmaqxujrtezgezqiw.supabase.co';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  if (mode === 'phone') {
    const url = (env.VITE_SUPABASE_URL ?? '').trim();
    const runtime = (env.VITE_SADHANA_ENV ?? 'test').trim().toLowerCase();
    if (runtime !== 'test') throw new Error('PHONE_BUILD_REFUSED: VITE_SADHANA_ENV must be test.');
    if (!url) throw new Error('PHONE_BUILD_REFUSED: VITE_SUPABASE_URL is required.');
    if (new URL(url).hostname !== TEST_HOST) throw new Error(`PHONE_BUILD_REFUSED: expected ${TEST_HOST}.`);
    if (!(env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim()) throw new Error('PHONE_BUILD_REFUSED: VITE_SUPABASE_PUBLISHABLE_KEY is required.');
  }
  return { plugins: [react()] };
});
