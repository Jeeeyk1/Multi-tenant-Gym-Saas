import type { NextRequest } from 'next/server';
import { buildContentSecurityPolicy, cspHeaderName, generateNonce, isLocalHost } from '@gym-saas/utils';

export interface RequestCsp {
  nonce: string;
  /** Content-Security-Policy, or the Report-Only variant when CSP_REPORT_ONLY=true. */
  headerName: string;
  policy: string;
}

/**
 * The policy for one page request. NEXT_PUBLIC_* values are the ones compiled into the browser
 * bundle; CSP_REPORT_ONLY is read at runtime so an environment can switch without a rebuild.
 */
export function cspForRequest(request: NextRequest): RequestCsp {
  const nonce = generateNonce();
  const isDev = process.env.NODE_ENV === 'development';
  const policy = buildContentSecurityPolicy({
    nonce,
    isDev,
    // Same fallback as lib/api.ts, so `next dev` without an env file still reaches the local API.
    apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:9001/api',
    sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    // Gym logos and photos are Cloudinary URLs rendered with <img>.
    imgOrigins: ['https://res.cloudinary.com'],
    // The Host header, not nextUrl: behind the proxy nextUrl reports the server's bind address.
    upgradeInsecureRequests: !isDev && !isLocalHost(request.headers.get('host')),
  });
  return { nonce, headerName: cspHeaderName(process.env.CSP_REPORT_ONLY), policy };
}

/**
 * Request headers for NextResponse.next(): Next.js reads the nonce from the request's CSP
 * header and adds it to its scripts; server components read it from x-nonce.
 */
export function withCspRequestHeaders(headers: Headers, csp: RequestCsp): Headers {
  const result = new Headers(headers);
  result.set('x-nonce', csp.nonce);
  result.set(csp.headerName, csp.policy);
  return result;
}
