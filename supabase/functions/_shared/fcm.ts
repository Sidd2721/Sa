import { SignJWT, importPKCS8 } from 'https://esm.sh/jose@5.9.6';

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const FCM_AUDIENCE = 'https://oauth2.googleapis.com/token';

type ServiceAccount = { client_email?: string; private_key?: string; project_id?: string };

export type FcmResult = Readonly<{ ok: boolean; invalidToken: boolean; errorCode?: string }>;

let accessToken: { value: string; expiresAt: number } | null = null;

async function getAccessToken(account: ServiceAccount): Promise<string> {
  if (accessToken && accessToken.expiresAt > Date.now() + 60_000) return accessToken.value;
  if (!account.client_email || !account.private_key) throw new Error('invalid_firebase_service_account');
  const key = await importPKCS8(account.private_key.replace(/\\n/g, '\n'), 'RS256');
  const assertion = await new SignJWT({ scope: FCM_SCOPE })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience(FCM_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(key);
  const response = await fetch(FCM_AUDIENCE, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`firebase_oauth_${response.status}`);
  const payload = await response.json() as { access_token?: string; expires_in?: number };
  if (!payload.access_token) throw new Error('firebase_oauth_missing_token');
  accessToken = { value: payload.access_token, expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000 };
  return payload.access_token;
}

export function getFirebaseProjectId(): string {
  const raw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON');
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON_missing');
  const account = JSON.parse(raw) as ServiceAccount;
  if (!account.project_id) throw new Error('invalid_firebase_service_account');
  return account.project_id;
}

export async function sendFcmMessage(
  token: string,
  message: Readonly<{ title: string; body: string; route: string; postId?: string }>,
): Promise<FcmResult> {
  const raw = Deno.env.get('FIREBASE_SERVICE_ACCOUNT_JSON');
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON_missing');
  const account = JSON.parse(raw) as ServiceAccount;
  const projectId = account.project_id;
  if (!projectId) throw new Error('invalid_firebase_service_account');
  const requestBody = JSON.stringify({
    message: {
      token,
      notification: { title: message.title, body: message.body },
      data: { route: message.route, ...(message.postId ? { post_id: message.postId } : {}) },
      android: { priority: 'high', notification: { channel_id: 'sadhana-announcements' } },
    },
  });
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${await getAccessToken(account)}`, 'content-type': 'application/json' },
      body: requestBody,
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return { ok: true, invalidToken: false };
    const payload = await response.json().catch(() => ({})) as { error?: { status?: string } };
    const errorCode = payload.error?.status ?? `FCM_${response.status}`;
    const retryable = response.status === 429 || response.status >= 500;
    if (retryable && attempt < 3) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const baseDelay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 5000)
        : 250 * (2 ** attempt);
      const jitter = Math.floor(Math.random() * 150);
      await new Promise((resolve) => setTimeout(resolve, baseDelay + jitter));
      continue;
    }
    return {
      ok: false,
      invalidToken: response.status === 404 || response.status === 410 || errorCode === 'UNREGISTERED',
      errorCode,
    };
  }
  return { ok: false, invalidToken: false, errorCode: 'fcm_retry_exhausted' };
}
