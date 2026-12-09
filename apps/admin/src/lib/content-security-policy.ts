import type { NextRequest } from 'next/server';
import { buildContentSecurityPolicy, cspHeaderName, generateNonce, isLocalHost } from '@gym-saas/utils';

export interface RequestCsp {
  nonce: string;
  /** Content-Security-Policy, or the Report-Only variant when CSP_REPORT_ONLY=true. */
  headerName: string;
  policy: string;
}

/**
 * The policy for one page request. The console's browser code only talks to its own route
 * handlers (the API is called server side), so connect-src needs no API origin.
 * CSP_REPORT_ONLY is read at runtime so an environment can switch without a rebuild.
 */
export function cspForRequest(request: NextRequest): RequestCsp {
  const nonce = generateNonce();
  const isDev = process.env.NODE_ENV === 'development';
  const policy = buildContentSecurityPolicy({
    nonce,
    isDev,
    sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    // Gym logos are Cloudinary URLs rendered with <img>; the MFA QR code is a data: URL.
    imgOrigins: ['https://res.cloudinary.com'],
    // The Host header, not nextUrl: behind the proxy nextUrl reports the server's bind address.
    upgradeInsecureRequests: !isDev && !isLocalHost(request.headers.get('host')),
  });
  return { nonce, headerName: cspHeaderName(process.env.CSP_REPORT_ONLY), policy };
}
