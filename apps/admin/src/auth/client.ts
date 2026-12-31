import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { indiaDate } from '@sadhana/shared';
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

export type StaffOAuthCallbackResult =
  | Readonly<{ status: 'error'; message: string }>
  | Readonly<{ status: 'session'; session: RestoredStaffSession }>;

export type StaffAuthClientLike = {
  auth: {
    getSession: () => Promise<{
      data: { session: { user: { id: string; email?: string | null } } | null };
      error: { message: string } | null;
    }>;
    signInWithOAuth: (params: {
      provider: 'google';
      options?: {
        redirectTo?: string;
        scopes?: string;
        queryParams?: Record<string, string>;
      };
    }) => Promise<{ error: { message: string } | null }>;
    exchangeCodeForSession: (code: string) => Promise<{
      data: { session: { user: { id: string; email?: string | null } } | null };
      error: { message: string } | null;
    }>;
    mfa: {
      getAuthenticatorAssuranceLevel: () => Promise<{
        data: { currentLevel: string | null } | null;
        error: { message: string } | null;
      }>;
    };
  };
  from: (table: string) => {
    select: (columns: string) => {
      eq: (col: string, val: string) => {
        maybeSingle: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
      };
    };
  };
  rpc: (fn: string, params?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
};

export function getSupabaseClient(): SupabaseClient | null {
  if (supabase !== undefined) return supabase;
  supabase = isClientConfigured()
    ? createClient(clientConfig.supabaseUrl, clientConfig.supabasePublishableKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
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

export async function beginStaffGoogleSignInWithClient(
  client: StaffAuthClientLike,
  redirectTo: string,
): Promise<void> {
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
      scopes: 'openid email profile',
      queryParams: {
        prompt: 'select_account',
      },
    },
  });
  if (error) throw new Error(error.message);
}

export async function beginStaffGoogleSignIn(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error(missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED');
  const redirectTo = typeof window === 'undefined'
    ? 'https://localhost/auth/callback'
    : `${window.location.origin}/auth/callback`;
  await beginStaffGoogleSignInWithClient(client as unknown as StaffAuthClientLike, redirectTo);
}

type StaffEligibilityResult =
  | Readonly<{ eligible: true; role: 'admin' | 'in_charge'; centerId: string | null }>
  | Readonly<{ eligible: false; reason: string }>;

async function checkStaffEligibility(
  client: StaffAuthClientLike,
  userId: string,
): Promise<StaffEligibilityResult> {
  const staffRes = await client
    .from('staff_members')
    .select('role,center_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (staffRes.error) {
    return { eligible: false, reason: staffRes.error.message };
  }
  const role = staffRes.data?.role;
  if (role !== 'admin' && role !== 'in_charge') {
    return {
      eligible: false,
      reason: 'No staff access: this account is not registered as active staff (admin or center in-charge).',
    };
  }

  const profileRes = await client
    .from('profiles')
    .select('status,access_until')
    .eq('user_id', userId)
    .maybeSingle();
  if (profileRes.error) {
    return { eligible: false, reason: profileRes.error.message };
  }
  const status = typeof profileRes.data?.status === 'string' ? profileRes.data.status : null;
  if (status !== 'active') {
    return {
      eligible: false,
      reason: status
        ? `Staff account status is "${status}". Contact an administrator.`
        : 'Staff profile is not active yet.',
    };
  }
  const accessUntil = typeof profileRes.data?.access_until === 'string' ? profileRes.data.access_until : null;
  const todayIst = indiaDate(new Date());
  if (accessUntil && accessUntil < todayIst) {
    return {
      eligible: false,
      reason: `Staff access window expired on ${accessUntil}.`,
    };
  }

  const centerId = typeof staffRes.data?.center_id === 'string' ? staffRes.data.center_id : null;
  return { eligible: true, role, centerId };
}

export async function beginStaffSignIn(email: string, password: string): Promise<TotpChallenge | null> {
  const client = getSupabaseClient();
  if (!client) throw new Error(missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED');
  const signedIn = await client.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (signedIn.error) throw new Error(signedIn.error.message);

  const userId = signedIn.data.user?.id;
  if (!userId) throw new Error('staff_required');
  const eligibility = await checkStaffEligibility(client as unknown as StaffAuthClientLike, userId);
  if (!eligibility.eligible) {
    await client.auth.signOut({ scope: 'local' });
    throw new Error(eligibility.reason);
  }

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

export type StaffTotpEnrollmentClientLike = StaffAuthClientLike & {
  auth: StaffAuthClientLike['auth'] & {
    mfa: StaffAuthClientLike['auth']['mfa'] & {
      listFactors: () => Promise<{
        data: {
          totp: Array<{ id: string; status: string }>;
          all: Array<{ id: string; factor_type: string; status: string }>;
        };
        error: { message: string } | null;
      }>;
      challenge: (params: { factorId: string }) => Promise<{
        data: { id: string };
        error: { message: string } | null;
      }>;
      enroll: (params: { factorType: 'totp'; friendlyName: string }) => Promise<{
        data: { id: string; totp: { qr_code: string; secret: string; uri: string } } | null;
        error: { message: string } | null;
      }>;
      unenroll: (params: { factorId: string }) => Promise<{
        error: { message: string } | null;
      }>;
    };
  };
};

type EnrollmentDedupState = {
  userId: string | null;
  inFlight: Promise<TotpEnrollmentStart> | null;
  cached: TotpEnrollmentData | null;
  cachedAt: number;
};

const enrollmentStateByClient = new WeakMap<object, EnrollmentDedupState>();

function getEnrollmentState(client: object): EnrollmentDedupState {
  let state = enrollmentStateByClient.get(client);
  if (!state) {
    state = { userId: null, inFlight: null, cached: null, cachedAt: 0 };
    enrollmentStateByClient.set(client, state);
  }
  return state;
}

export function clearTotpEnrollmentCache(client: object | null | undefined): void {
  if (!client) return;
  const state = enrollmentStateByClient.get(client);
  if (state) {
    state.inFlight = null;
    state.cached = null;
    state.cachedAt = 0;
    state.userId = null;
  }
}

export async function startStaffTotpEnrollmentWithClient(
  client: StaffTotpEnrollmentClientLike,
  options?: { forceNew?: boolean },
): Promise<TotpEnrollmentStart> {
  const forceNew = options?.forceNew === true;
  const sessionRes = await client.auth.getSession();
  const userId = sessionRes.data.session?.user?.id;
  if (!userId) throw new Error('AUTH_NOT_SIGNED_IN');

  const state = getEnrollmentState(client);
  if (state.userId !== userId) {
    state.userId = userId;
    state.inFlight = null;
    state.cached = null;
    state.cachedAt = 0;
  }
  if (forceNew) {
    state.cached = null;
    state.cachedAt = 0;
  }
  if (!forceNew && state.inFlight) {
    return state.inFlight;
  }

  const run = (async (): Promise<TotpEnrollmentStart> => {
    const eligibility = await checkStaffEligibility(client, userId);
    if (!eligibility.eligible) {
      throw new Error(eligibility.reason);
    }

    const factors = await client.auth.mfa.listFactors();
    if (factors.error) throw new Error(factors.error.message);

    const verified = factors.data.totp.find((candidate) => candidate.status === 'verified');
    if (verified) {
      state.cached = null;
      state.cachedAt = 0;
      const challenge = await client.auth.mfa.challenge({ factorId: verified.id });
      if (challenge.error) throw new Error(challenge.error.message);
      return { kind: 'challenge', factorId: verified.id, challengeId: challenge.data.id };
    }

    const existingCached = state.cached;
    if (
      !forceNew
      && existingCached
      && Date.now() - state.cachedAt < 120_000
      && factors.data.all.some((candidate) => candidate.id === existingCached.factorId && candidate.status === 'unverified')
    ) {
      return existingCached;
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

    const result: TotpEnrollmentData = {
      kind: 'enroll',
      factorId: enrolled.data.id,
      qrDataUrl: toTotpQrDataUrl(enrolled.data.totp.qr_code),
      secret: enrolled.data.totp.secret,
      uri: enrolled.data.totp.uri,
    };
    state.cached = result;
    state.cachedAt = Date.now();
    return result;
  })();

  if (!forceNew) {
    state.inFlight = run;
  }
  try {
    return await run;
  } finally {
    if (state.inFlight === run) {
      state.inFlight = null;
    }
  }
}

export async function startStaffTotpEnrollment(options?: { forceNew?: boolean }): Promise<TotpEnrollmentStart> {
  const client = getSupabaseClient();
  if (!client) throw new Error(missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED');
  return startStaffTotpEnrollmentWithClient(client as unknown as StaffTotpEnrollmentClientLike, options);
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
  clearTotpEnrollmentCache(client);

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

export async function restoreStaffSessionWithClient(client: StaffAuthClientLike): Promise<RestoredStaffSession> {
  const sessionRes = await client.auth.getSession();
  const session = sessionRes.data.session;
  if (sessionRes.error || !session?.user) {
    return { kind: 'signed_out' };
  }
  const email = session.user.email ?? null;

  // Check active staff eligibility BEFORE allowing TOTP challenge or enrollment.
  const eligibility = await checkStaffEligibility(client, session.user.id);
  if (!eligibility.eligible) {
    return {
      kind: 'forbidden',
      email,
      reason: eligibility.reason,
    };
  }

  const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance.error || assurance.data?.currentLevel !== 'aal2') {
    return { kind: 'totp_required', email };
  }

  const result = await client.rpc('current_staff_context');
  if (result.error) {
    return {
      kind: 'forbidden',
      email,
      reason: result.error.message,
    };
  }
  const context = result.data as Partial<StaffContext> | null;
  if (context?.role !== 'admin' && context?.role !== 'in_charge') {
    return {
      kind: 'forbidden',
      email,
      reason: 'staff_required',
    };
  }
  return {
    kind: 'authenticated',
    email,
    context: {
      role: context.role,
      center_id: typeof context.center_id === 'string' ? context.center_id : null,
    },
  };
}

export async function restoreStaffSession(): Promise<RestoredStaffSession> {
  const client = getSupabaseClient();
  if (!client) return { kind: 'signed_out' };
  return restoreStaffSessionWithClient(client as unknown as StaffAuthClientLike);
}

export function isStaffOAuthCallbackUrl(pathname: string, search: string, hash: string): boolean {
  if (pathname === '/auth/callback') return true;
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  return (
    searchParams.has('code')
    || searchParams.has('error')
    || searchParams.has('error_description')
    || hashParams.has('error')
    || hashParams.has('error_description')
  );
}

export async function completeStaffOAuthCallbackWithClient(
  client: StaffAuthClientLike,
  urlSearch: string,
  urlHash: string,
): Promise<StaffOAuthCallbackResult> {
  const searchParams = new URLSearchParams(urlSearch.startsWith('?') ? urlSearch.slice(1) : urlSearch);
  const hashParams = new URLSearchParams(urlHash.startsWith('#') ? urlHash.slice(1) : urlHash);

  const rawError = searchParams.get('error_description')
    ?? hashParams.get('error_description')
    ?? searchParams.get('error')
    ?? hashParams.get('error');
  if (rawError) {
    return { status: 'error', message: rawError };
  }

  const code = searchParams.get('code');
  if (code) {
    const existing = await client.auth.getSession();
    if (!existing.data.session?.user) {
      const exchanged = await client.auth.exchangeCodeForSession(code);
      if (exchanged.error) {
        const msg = (exchanged.error.message ?? '').toLowerCase();
        if (msg.includes('pkce') || msg.includes('code verifier')) {
          const retrySession = await client.auth.getSession();
          if (!retrySession.data.session?.user) {
            return {
              status: 'error',
              message: 'Your sign-in was started in another browser or window. Please tap Sign in again from this browser.',
            };
          }
        } else {
          return { status: 'error', message: exchanged.error.message };
        }
      }
    }
  }

  const session = await restoreStaffSessionWithClient(client);
  return { status: 'session', session };
}

export async function completeStaffOAuthCallback(
  urlSearch: string,
  urlHash: string,
): Promise<StaffOAuthCallbackResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { status: 'error', message: missingConfigurationError() ?? 'AUTH_NOT_CONFIGURED' };
  }
  return completeStaffOAuthCallbackWithClient(client as unknown as StaffAuthClientLike, urlSearch, urlHash);
}

export async function signOutStaff(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  clearTotpEnrollmentCache(client);
  await client.auth.signOut({ scope: 'local' });
}
