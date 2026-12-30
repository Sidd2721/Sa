import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { clientConfig, isClientConfigured, missingClientConfig } from '../config';

let supabase: SupabaseClient | null | undefined;

export type TotpChallenge = Readonly<{ factorId: string; challengeId: string }>;
export type StaffContext = Readonly<{ role: 'admin' | 'in_charge'; center_id: string | null }>;

export type TotpEnrollmentData = Readonly<{
  kind: 'enroll';
  factorId: string;
  qrDataUrl: string;
  secret: string;
  uri: string;
}>;

export type TotpEnrollmentStart =
  | TotpEnrollmentData
  | Readonly<{ kind: 'challenge'; factorId: string; challengeId: string }>;

export type RestoredStaffSession =
  | Readonly<{ kind: 'signed_out' }>
  | Readonly<{ kind: 'totp_required'; email: string | null }>
  | Readonly<{ kind: 'forbidden'; email: string | null; reason: string }>
  | Readonly<{ kind: 'authenticated'; email: string | null; context: StaffContext }>;

export function createGoogleNonce(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function beginStaffGoogleSignIn(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error(missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED');
  const redirectTo = typeof window === 'undefined'
    ? 'https://localhost/auth/callback'
    : `${window.location.origin}/auth/callback`;
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      queryParams: {
        nonce: createGoogleNonce(),
        prompt: 'select_account',
      },
    },
  });
  if (error) throw new Error(error.message);
}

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

export function toTotpQrDataUrl(qrCode: string): string {
  const trimmed = qrCode.trim();
  if (trimmed.startsWith('data:')) return trimmed;
  return `data:image/svg+xml;utf-8,${encodeURIComponent(trimmed)}`;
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
  const cleaned = code.replace(/\s+/g, '');
  const result = await client.auth.mfa.verify({
    factorId: challenge.factorId,
    challengeId: challenge.challengeId,
    code: cleaned,
  });
  if (result.error) throw new Error(result.error.message);
}

export async function startStaffTotpEnrollment(): Promise<TotpEnrollmentStart> {
  const client = getSupabaseClient();
  if (!client) throw new Error(missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED');

  const factors = await client.auth.mfa.listFactors();
  if (factors.error) throw new Error(factors.error.message);

  const verified = factors.data.totp.find((candidate) => candidate.status === 'verified');
  if (verified) {
    const challenge = await client.auth.mfa.challenge({ factorId: verified.id });
    if (challenge.error) throw new Error(challenge.error.message);
    return { kind: 'challenge', factorId: verified.id, challengeId: challenge.data.id };
  }

  for (const stale of factors.data.all.filter((candidate) => candidate.factor_type === 'totp' && candidate.status === 'unverified')) {
    await client.auth.mfa.unenroll({ factorId: stale.id });
  }

  const enrolled = await client.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'Sadhana Admin',
  });
  if (enrolled.error || !enrolled.data) {
    throw new Error(enrolled.error?.message ?? 'Unable to start authenticator setup.');
  }

  return {
    kind: 'enroll',
    factorId: enrolled.data.id,
    qrDataUrl: toTotpQrDataUrl(enrolled.data.totp.qr_code),
    secret: enrolled.data.totp.secret,
    uri: enrolled.data.totp.uri,
  };
}

export async function completeStaffTotpEnrollment(factorId: string, code: string): Promise<StaffContext> {
  const client = getSupabaseClient();
  if (!client) throw new Error(missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED');
  const cleaned = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) {
    throw new Error('Enter the 6-digit code from your authenticator app.');
  }

  const verified = await client.auth.mfa.challengeAndVerify({
    factorId,
    code: cleaned,
  });
  if (verified.error) throw new Error(verified.error.message);

  const enrolledRpc = await client.rpc('complete_staff_totp_enrollment');
  if (!enrolledRpc.error) {
    const data = enrolledRpc.data as Partial<StaffContext> | null;
    if (data?.role === 'admin' || data?.role === 'in_charge') {
      return { role: data.role, center_id: typeof data.center_id === 'string' ? data.center_id : null };
    }
  } else if (!/complete_staff_totp_enrollment/i.test(enrolledRpc.error.message)) {
    throw new Error(enrolledRpc.error.message);
  }

  return getCurrentStaffContext();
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

export async function restoreStaffSession(): Promise<RestoredStaffSession> {
  const client = getSupabaseClient();
  if (!client) return { kind: 'signed_out' };
  const sessionRes = await client.auth.getSession();
  const session = sessionRes.data.session;
  if (sessionRes.error || !session?.user) {
    return { kind: 'signed_out' };
  }
  const email = session.user.email ?? null;
  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data.currentLevel !== 'aal2') {
    return { kind: 'totp_required', email };
  }
  try {
    const context = await getCurrentStaffContext();
    return { kind: 'authenticated', email, context };
  } catch (cause) {
    return {
      kind: 'forbidden',
      email,
      reason: cause instanceof Error ? cause.message : 'staff_required',
    };
  }
}

export async function signOutStaff(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut({ scope: 'local' });
}
