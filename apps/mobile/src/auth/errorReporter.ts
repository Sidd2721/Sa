import {
  reportClientError,
  scrubErrorText,
  type ErrorReportContext,
  type SanitizedErrorReport,
} from '@sadhana/shared';

const PAYLOAD_OBJECT_RE = /\bpayload\s*[:=]\s*\{[^}]*\}/gi;
const KV_TEXT_RE =
  /\b(full_?name|display_?name|guardian_name|guardian_contact|seva_note|sleep|wake)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^\s,;}]+)/gi;
const JSON_TEXT_FIELD_RE =
  /"(full_?name|display_?name|guardian_name|guardian_contact|seva_note|sleep|wake)"\s*:\s*"[^"]*"/gi;
const JSON_CARD_FIELD_RE =
  /"(chanting|reading|sp_lecture|sm_lecture|gs_ns_class|brahmachari_class|seva|preaching|sloka|day_rest|mangal_aarti|narasimha_aarti|tulasi_aarti|guru_puja|morning_class|hearing)"\s*:\s*[^,}\]]+/gi;

/** Scrubs PII, auth secrets, and inline sadhana card values from mobile error strings. */
export function scrubMobileErrorText(raw: string): string {
  return scrubErrorText(raw)
    .replace(PAYLOAD_OBJECT_RE, 'payload=[redacted]')
    .replace(JSON_TEXT_FIELD_RE, '"$1":"[redacted]"')
    .replace(JSON_CARD_FIELD_RE, '"$1":"[redacted]"')
    .replace(KV_TEXT_RE, '$1=[redacted]');
}

function scrubCause(cause: unknown): unknown {
  if (cause instanceof Error) {
    const sanitized = new Error(scrubMobileErrorText(cause.message || ''));
    sanitized.name = scrubMobileErrorText(cause.name || 'Error');
    return sanitized;
  }
  if (typeof cause === 'object' && cause !== null && 'message' in cause) {
    return {
      ...(cause as Record<string, unknown>),
      message: scrubMobileErrorText(String((cause as { message: unknown }).message ?? '')),
    };
  }
  if (typeof cause === 'string') return scrubMobileErrorText(cause);
  return cause;
}

/** Reports a mobile runtime error after stripping PII and card payload values. */
export function reportMobileError(cause: unknown, context: ErrorReportContext = {}): SanitizedErrorReport {
  return reportClientError(scrubCause(cause), context);
}
