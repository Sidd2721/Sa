export type SanitizedErrorReport = Readonly<{
  name: string;
  message: string;
  source: string;
  appVersion: string;
  supportCode: string | null;
  timestamp: string;
}>;

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g;
const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const PHONE_RE = /(?<!\d)(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?){2,}\d{3,5}(?!\d)/g;

const SENSITIVE_KEY_RE = /^(full_?name|name|email|phone|mobile|birth_?date|dob|guardian_name|guardian_contact|token|access_token|refresh_token|id_token|password|secret|authorization|cookie)$/i;

export function scrubErrorText(raw: string): string {
  return raw
    .replace(BEARER_RE, 'Bearer [redacted-token]')
    .replace(JWT_RE, '[redacted-jwt]')
    .replace(EMAIL_RE, '[redacted-email]')
    .replace(UUID_RE, '[redacted-id]')
    .replace(PHONE_RE, (match) => {
      // Preserve ISO calendar dates like 2026-12-31.
      if (/^\d{4}-\d{2}-\d{2}$/.test(match.trim())) return match;
      const digits = match.replace(/\D/g, '');
      return digits.length >= 8 ? '[redacted-phone]' : match;
    });
}

export function scrubErrorPayload(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return scrubErrorText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) {
    return {
      name: value.name || 'Error',
      message: scrubErrorText(value.message || ''),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => scrubErrorPayload(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = '[redacted]';
      } else {
        out[key] = scrubErrorPayload(entry, depth + 1);
      }
    }
    return out;
  }
  return scrubErrorText(String(value));
}

export type ErrorReportContext = Readonly<{
  appVersion?: string | undefined;
  supportCode?: string | null | undefined;
  source?: string | undefined;
  transport?: ((report: SanitizedErrorReport) => void) | undefined;
}>;

export function buildSanitizedErrorReport(
  cause: unknown,
  context: Omit<ErrorReportContext, 'transport'> = {},
): SanitizedErrorReport {
  let name = 'Error';
  let rawMessage = '';
  if (cause instanceof Error) {
    name = cause.name || 'Error';
    rawMessage = cause.message || '';
  } else if (typeof cause === 'object' && cause !== null && 'message' in cause) {
    rawMessage = String((cause as { message: unknown }).message);
  } else if (cause !== undefined && cause !== null) {
    rawMessage = String(cause);
  }

  return {
    name: scrubErrorText(name).slice(0, 80) || 'Error',
    message: scrubErrorText(rawMessage).slice(0, 500) || 'Unexpected client error',
    source: (context.source ?? 'client').slice(0, 40),
    appVersion: (context.appVersion ?? '1.0.0').slice(0, 32),
    supportCode: context.supportCode ? context.supportCode.trim().slice(0, 16) : null,
    timestamp: new Date().toISOString(),
  };
}

export function reportClientError(cause: unknown, context: ErrorReportContext = {}): SanitizedErrorReport {
  const report = buildSanitizedErrorReport(cause, context);
  if (context.transport) {
    context.transport(report);
  } else if (typeof console !== 'undefined' && typeof console.error === 'function') {
    console.error('[sadhana-error]', JSON.stringify(report));
  }
  return report;
}
