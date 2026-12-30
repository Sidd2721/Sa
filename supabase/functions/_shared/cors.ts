export type CorsEvaluation = Readonly<{
  origin: string;
  hasOrigin: boolean;
  allowed: boolean;
  headers: Record<string, string>;
}>;

const DEFAULT_ALLOWED_ORIGINS = ['https://localhost'] as const;

export function parseAllowedOrigins(env: Record<string, string | undefined>): Set<string> {
  const configuredRaw = env.ALLOWED_WEB_ORIGINS ?? env.ALLOWED_ORIGINS ?? '';
  const configured = configuredRaw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return new Set<string>([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
}

export function isOriginAllowed(
  origin: string,
  env: Record<string, string | undefined> = {},
): boolean {
  if (!origin) return false;
  const allowList = parseAllowedOrigins(env);
  return allowList.has(origin);
}

export function buildCorsHeaders(
  request: Request,
  env: Record<string, string | undefined> = {},
  extraAllowHeaders: readonly string[] = [],
): CorsEvaluation {
  const origin = (request.headers.get('Origin') ?? '').trim();
  const hasOrigin = origin.length > 0;
  const allowed = hasOrigin ? isOriginAllowed(origin, env) : true;
  const allowHeaders = [
    'authorization',
    'x-client-info',
    'apikey',
    'content-type',
    ...extraAllowHeaders,
  ].join(', ');

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': allowHeaders,
    'Vary': 'Origin',
  };

  if (hasOrigin && allowed) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return { origin, hasOrigin, allowed, headers };
}

export function denoEnvObject(): Record<string, string | undefined> {
  const denoGlobal = (globalThis as { Deno?: { env?: { toObject?: () => Record<string, string> } } }).Deno;
  return denoGlobal?.env?.toObject?.() ?? {};
}
