import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { cspForRequest } from './lib/content-security-policy';
import { SESSION_COOKIES, isSessionEndedPage } from './lib/session';

/**
 * Sets the Content-Security-Policy on every page. Next.js reads the nonce from the request's
 * CSP header and adds it to its scripts; server components read it from x-nonce.
 * Auth is not handled here (pages and route handlers check the session themselves), except that a session the
 * API refused has its cookies cleared on the way to the sign-in page.
 */
export function middleware(request: NextRequest) {
  const csp = cspForRequest(request);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', csp.nonce);
  requestHeaders.set(csp.headerName, csp.policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(csp.headerName, csp.policy);
  if (isSessionEndedPage(request.nextUrl)) {
    for (const name of SESSION_COOKIES) if (request.cookies.has(name)) response.cookies.delete(name);
  }
  return response;
}

export const config = {
  // Pages only: skips route handlers, build assets and files with an extension.
  matcher: ['/((?!api/|_next/static|_next/image|.*\\..*).*)'],
};
