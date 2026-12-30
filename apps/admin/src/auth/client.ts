import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { clientConfig, isClientConfigured, missingClientConfig } from '../config';

let supabase: SupabaseClient | null | undefined;

export type TotpChallenge = Readonly<{ factorId: string; challengeId: string }>;
export type StaffContext = Readonly<{ role: 'admin' | 'in_charge'; center_id: string | null }>;

export function getSupabaseClient(): SupabaseClient | null {
  if (supabase !== undefined) return supabase;
  supabase = isClientConfigured()
    ? createClient(clientConfig.supabaseUrl, clientConfig.supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
    : null;
  return supabase;
}

export function missingConfigurationError(): string | null {
  const missing = missingClientConfig();
  return missing.length ? `AUTH_NOT_CONFIGURED: missing ${missing.join(', ')}` : null;
}

export async function beginStaffSignIn(email: string, password: string): Promise<TotpChallenge | null> {
  const client = getSupabaseClient();
  if (!client) throw new Error(missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED');
  const signedIn = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (signedIn.error) throw new Error(signedIn.error.message);
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error) throw new Error(assurance.error.message);
  if (assurance.data.currentLevel === 'aal2') return null;
  const factors = await client.auth.mfa.listFactors();
  if (factors.error) throw new Error(factors.error.message);
  const factor = factors.data.totp.find((candidate) => candidate.status === 'verified');
  if (!factor) throw new Error('TOTP_ENROLLMENT_REQUIRED');
  const challenge = await client.auth.mfa.challenge({ factorId: factor.id });
  if (challenge.error) throw new Error(challenge.error.message);
  return { factorId: factor.id, challengeId: challenge.data.id };
}

export async function verifyStaffTotp(challenge: TotpChallenge, code: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error(missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED');
  const result = await client.auth.mfa.verify({
    factorId: challenge.factorId,
    challengeId: challenge.challengeId,
    code: code.trim(),
  });
  if (result.error) throw new Error(result.error.message);
}

export async function getCurrentStaffContext(): Promise<StaffContext> {
  const client = getSupabaseClient();
  if (!client) throw new Error(missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED');
  const result = await client.rpc('current_staff_context');
  if (result.error) throw new Error(result.error.message);
  const context = result.data as Partial<StaffContext> | null;
  if (context?.role !== 'admin' && context?.role !== 'in_charge') throw new Error('staff_required');
  return { role: context.role, center_id: typeof context.center_id === 'string' ? context.center_id : null };
}

export async function signOutStaff(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut({ scope: 'local' });
}
