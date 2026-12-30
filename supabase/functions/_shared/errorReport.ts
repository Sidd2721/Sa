const SENSITIVE_KEYS = new Set([
  'email',
  'full_name',
  'fullname',
  'name',
  'phone',
  'birth_date',
  'birthdate',
  'guardian_name',
  'guardian_contact',
  'token',
  'access_token',
  'refresh_token',
  'reauthaccesstoken',
  'password',
  'secret',
  'authorization',
  'cookie',
  'user_id',
  'userid',
]);

export function scrubPiiText(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[jwt]')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[uuid]')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, '[phone]');
}

export function scrubErrorContext(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return scrubPiiText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => scrubErrorContext(item, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = '[redacted]';
      } else {
        out[k] = scrubErrorContext(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function buildSanitizedErrorEvent(
  functionName: string,
  error: unknown,
  context?: Record<string, unknown>,
): Readonly<{
  fn: string;
  timestamp: string;
  errorType: string;
  message: string;
  context?: unknown;
}> {
  const errorType = error instanceof Error ? error.name : 'Error';
  const rawMessage = error instanceof Error ? error.message : String(error ?? 'unknown_error');
  return {
    fn: functionName,
    timestamp: new Date().toISOString(),
    errorType,
    message: scrubPiiText(rawMessage).slice(0, 400),
    ...(context ? { context: scrubErrorContext(context) } : {}),
  };
}

function parseSentryDsn(dsn: string): { endpoint: string; authHeader: string } | null {
  try {
    const url = new URL(dsn);
    const publicKey = url.username;
    const projectId = url.pathname.replace(/^\/+/, '');
    if (!publicKey || !projectId) return null;
    const endpoint = `${url.protocol}//${url.host}/api/${projectId}/store/`;
    const authHeader = `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=sadhana-edge/1.0`;
    return { endpoint, authHeader };
  } catch {
    return null;
  }
}

export async function reportFunctionError(
  functionName: string,
  error: unknown,
  context?: Record<string, unknown>,
  env?: Record<string, string | undefined>,
): Promise<ReturnType<typeof buildSanitizedErrorEvent>> {
  const event = buildSanitizedErrorEvent(functionName, error, context);
  console.error(JSON.stringify(event));

  const denoGlobal = (globalThis as { Deno?: { env?: { toObject?: () => Record<string, string> } } }).Deno;
  const resolvedEnv = env ?? denoGlobal?.env?.toObject?.() ?? {};
  const dsn = resolvedEnv.SENTRY_DSN?.trim();
  if (dsn) {
    const parsed = parseSentryDsn(dsn);
    if (parsed) {
      await fetch(parsed.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sentry-Auth': parsed.authHeader,
        },
        body: JSON.stringify({
          level: 'error',
          platform: 'javascript',
          logger: functionName,
          message: event.message,
          tags: { function: functionName },
          extra: event.context ?? {},
        }),
        signal: AbortSignal.timeout(3000),
      }).catch(() => undefined);
    }
  }
  return event;
}
