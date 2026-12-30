export type ReauthResult =
  | Readonly<{ ok: true }>
  | Readonly<{ ok: false; status: 401; error: 'reauthentication_required' | 'reauthentication_not_fresh' | 'reauthentication_expired'; message: string }>;

const MAX_REAUTH_AGE_SECONDS = 600;
const FRESH_EQUAL_TOKEN_AGE_SECONDS = 300;

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const padded = parts[1]
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(parts[1].length / 4) * 4, '=');
    const decoded = atob(padded);
    const parsed = JSON.parse(decoded);
    return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

function extractAmrTimestamp(claims: Record<string, unknown>): number | null {
  if (!Array.isArray(claims.amr)) return null;
  let latest: number | null = null;
  for (const entry of claims.amr) {
    if (!entry || typeof entry !== 'object') continue;
    const ts = (entry as { timestamp?: unknown }).timestamp;
    if (typeof ts === 'number' && Number.isFinite(ts)) {
      latest = latest === null ? ts : Math.max(latest, ts);
    }
  }
  return latest;
}

export function evaluateGoogleReauthToken(
  reauthToken: string,
  currentBearerToken: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): ReauthResult {
  const trimmed = reauthToken.trim();
  if (!trimmed) {
    return {
      ok: false,
      status: 401,
      error: 'reauthentication_required',
      message: 'Please re-authenticate with Google to confirm account deletion.',
    };
  }

  const claims = decodeJwtPayload(trimmed);
  if (!claims) {
    return {
      ok: false,
      status: 401,
      error: 'reauthentication_required',
      message: 'Invalid Google verification token. Please try again.',
    };
  }

  const amrTs = extractAmrTimestamp(claims);
  const rawAuthTime = amrTs ?? claims.auth_time ?? claims.iat;
  if (typeof rawAuthTime !== 'number' || !Number.isFinite(rawAuthTime) || rawAuthTime > nowSeconds + 60) {
    return {
      ok: false,
      status: 401,
      error: 'reauthentication_expired',
      message: 'Google verification expired. Please sign in with Google again.',
    };
  }

  const ageSeconds = nowSeconds - rawAuthTime;
  if (ageSeconds > MAX_REAUTH_AGE_SECONDS) {
    return {
      ok: false,
      status: 401,
      error: 'reauthentication_expired',
      message: 'Google verification expired. Please sign in with Google again.',
    };
  }

  if (trimmed === currentBearerToken && ageSeconds > FRESH_EQUAL_TOKEN_AGE_SECONDS) {
    return {
      ok: false,
      status: 401,
      error: 'reauthentication_not_fresh',
      message: 'Please re-authenticate with Google to confirm account deletion.',
    };
  }

  return { ok: true };
}
