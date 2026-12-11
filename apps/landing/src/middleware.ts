import { NextResponse, type NextRequest } from 'next/server';
import { buildContentSecurityPolicy, cspHeaderName, generateNonce, isLocalHost } from '@gym-saas/utils';

/**
 * Sets the Content-Security-Policy on every page with a fresh script nonce. Next.js reads the
 * nonce from the request's CSP header and adds it to its own scripts; the root layout reads it
 * from x-nonce for the inline script it renders.
 */
export function middleware(request: NextRequest) {
  const nonce = generateNonce();
  const isDev = process.env.NODE_ENV === 'development';
  const policy = buildContentSecurityPolicy({
    nonce,
    isDev,
    // The trial form and chat widget call the API from the browser.
    apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:9001',
    // The Host header, not nextUrl: behind a proxy nextUrl reports the server's bind address.
    upgradeInsecureRequests: !isDev && !isLocalHost(request.headers.get('host')),
  });
  const headerName = cspHeaderName(process.env.CSP_REPORT_ONLY);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set(headerName, policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(headerName, policy);
  return response;
}

export const config = {
  // Pages only: skips build assets and files with an extension.
  matcher: ['/((?!_next/static|_next/image|.*\\..*).*)'],
};
