const allowedPaths = new Set(['/auth/callback', '/auth/confirm', '/reset-password', '/invite']);

export function parseDeepLink(raw: string): { path: string; token: string | null } | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'org.sadhana.app:') return null;
    const path = url.protocol === 'org.sadhana.app:' && !url.pathname ? `/${url.hostname}` : url.pathname;
    if (!allowedPaths.has(path)) return null;
    return { path, token: url.searchParams.get('token') ?? url.searchParams.get('token_hash') };
  } catch {
    return null;
  }
}
