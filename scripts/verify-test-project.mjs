const baseUrl = (process.env.SUPABASE_TEST_URL ?? process.env.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
const serverKey = process.env.SUPABASE_TEST_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? '';
const projectRef = process.env.SUPABASE_PROJECT_REF_TEST ?? '';

if (!baseUrl || !publishableKey) {
  console.error('BLOCKED: set SUPABASE_TEST_URL/VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY/SUPABASE_PUBLISHABLE_KEY.');
  process.exit(2);
}
if (projectRef && !baseUrl.includes(projectRef)) {
  console.error('FAIL: the Test URL does not contain SUPABASE_PROJECT_REF_TEST.');
  process.exit(1);
}

// New publishable/secret keys are API keys, not JWTs. Sending a publishable key
// as Authorization: Bearer causes the gateway to return 401 on REST requests.
// Authenticated probes add the user's session JWT separately.
const headers = { apikey: publishableKey };
const settings = await fetch(`${baseUrl}/auth/v1/settings`, { headers });
if (!settings.ok) {
  console.error(`FAIL: Supabase Auth settings returned HTTP ${settings.status}.`);
  process.exit(1);
}

// `centers` is intentionally not public. Use a server-only Test key when the
// caller wants a schema probe; never put this key in VITE_* or a client bundle.
const schemaHeaders = serverKey.trim() ? { apikey: serverKey.trim() } : null;
if (!schemaHeaders) {
  console.error('BLOCKED: Auth is reachable, but centers is protected. Set SUPABASE_TEST_SERVICE_ROLE_KEY for a server-only schema probe or use migration list with the Test pooler URL.');
  process.exit(2);
}
const centers = await fetch(`${baseUrl}/rest/v1/centers?select=id&limit=1`, { headers: schemaHeaders });
if (centers.status === 404) {
  console.error('BLOCKED: Supabase Test is reachable, but the public schema is not deployed (centers returned HTTP 404).');
  process.exit(2);
}
if (!centers.ok) {
  console.error(`FAIL: Supabase Test REST returned HTTP ${centers.status}.`);
  process.exit(1);
}

console.log(`Supabase Test reachable: Auth ${settings.status}, REST ${centers.status}, ref ${projectRef || 'not supplied'}`);
console.log('Region verification requires the Supabase Dashboard/Management API; it is not inferred from a client endpoint.');
