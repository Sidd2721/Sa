export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  APP_KIND?: 'mobile' | 'admin';
}

const securityHeaders: Record<string, string> = {
  'Content-Security-Policy': "default-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com https://accounts.google.com; img-src 'self' data: https://*.googleusercontent.com; font-src 'self' https://fonts.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' https://challenges.cloudflare.com https://accounts.google.com; frame-src 'self' https://challenges.cloudflare.com https://accounts.google.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

function cacheControlFor(pathname: string, status: number): string | undefined {
  if (pathname === '/' || pathname === '/index.html' || pathname === '/sw.js') {
    return 'no-cache, no-store, must-revalidate';
  }
  if (pathname.startsWith('/assets/') && status >= 200 && status < 300) {
    return 'public, max-age=31536000, immutable';
  }
  if (status >= 400) return 'no-store';
  return undefined;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    let response = await env.ASSETS.fetch(request);
    if (
      response.status === 404 &&
      (request.method === 'GET' || request.method === 'HEAD') &&
      !url.pathname.includes('.')
    ) {
      response = await env.ASSETS.fetch(new Request(new URL('/index.html', request.url), request));
    }
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(securityHeaders)) headers.set(key, value);
    if (env.APP_KIND === 'admin') headers.set('X-Robots-Tag', 'noindex, nofollow');
    const cacheControl = cacheControlFor(url.pathname, response.status);
    if (cacheControl) headers.set('Cache-Control', cacheControl);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};
