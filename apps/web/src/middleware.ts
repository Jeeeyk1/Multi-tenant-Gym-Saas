import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_OPTS, SESSION_USER_COOKIE } from './lib/session-cookie';
import { cspForRequest, withCspRequestHeaders, type RequestCsp } from './lib/content-security-policy';
import { internalProxyHeaders } from '@gym-saas/utils';

type RefreshedTokens = { accessToken: string; refreshToken: string };

function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const segment = token.split('.')[1];
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return {};
  }
}


function redirectToLogin(request: NextRequest): NextResponse {
  const res = NextResponse.redirect(new URL('/', request.url));
  res.cookies.delete('access_token');
  res.cookies.delete('refresh_token');
  res.cookies.delete(SESSION_USER_COOKIE);
  return res;
}

async function tryRefresh(request: NextRequest, refreshToken: string): Promise<RefreshedTokens | null> {
  try {
    const apiUrl = process.env.API_URL ?? 'http://localhost:9001';
    const res = await fetch(`${apiUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...internalProxyHeaders(request.headers, process.env.INTERNAL_PROXY_SECRET),
      },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    return (await res.json()) as RefreshedTokens;
  } catch {
    return null;
  }
}

/**
 * How long a refresh result is shared. The browser often sends several requests at once with the same expired
 * session (a navigation plus prefetches, parallel server actions). Only the first may rotate the refresh token:
 * the API refuses the rotated one, and treating that refusal as a sign-out deleted the new cookies. So requests
 * carrying the same refresh token share one refresh and all get the new cookies. Kept to a few seconds: within it,
 * the old refresh token also gets the new pair, which the API's reuse check (REFRESH_REUSE_GRACE_MS) can't see.
 */
const SHARED_REFRESH_MS = 3_000;

/** Refreshes in flight or just finished, by a hash of the refresh token (the token itself isn't kept). */
const sharedRefreshes = new Map<string, { result: Promise<RefreshedTokens | null>; until: number }>();

async function tokenKey(refreshToken: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(refreshToken));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function refreshShared(request: NextRequest, refreshToken: string): Promise<RefreshedTokens | null> {
  const now = Date.now();
  for (const [key, entry] of sharedRefreshes) if (entry.until <= now) sharedRefreshes.delete(key);

  const key = await tokenKey(refreshToken);
  const running = sharedRefreshes.get(key);
  if (running) return running.result;

  const result = tryRefresh(request, refreshToken);
  sharedRefreshes.set(key, { result, until: now + SHARED_REFRESH_MS });
  // A failed refresh isn't kept: the next request tries again.
  void result.then((tokens) => {
    if (!tokens) sharedRefreshes.delete(key);
  });
  return result;
}

/** Every page response carries the Content-Security-Policy; auth runs only on /dashboard and /org. */
export async function middleware(request: NextRequest) {
  const csp = cspForRequest(request);
  const response = await authenticate(request, csp);
  response.headers.set(csp.headerName, csp.policy);
  return response;
}

function next(request: NextRequest, csp: RequestCsp, headers: Headers = request.headers): NextResponse {
  return NextResponse.next({ request: { headers: withCspRequestHeaders(headers, csp) } });
}

async function authenticate(request: NextRequest, csp: RequestCsp): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const isDashboard = pathname.startsWith('/dashboard');
  const isOrg = pathname.startsWith('/org');

  if (!isDashboard && !isOrg) return next(request, csp);

  const token = request.cookies.get('access_token')?.value;

  if (!token) return redirectToLogin(request);

  try {
    const payload = decodeJwtPayload(token);
    const exp = (payload.exp as number) ?? 0;

    if (Date.now() / 1000 > exp) {
      const refreshToken = request.cookies.get('refresh_token')?.value;

      if (refreshToken) {
        const newTokens = await refreshShared(request, refreshToken);
        if (newTokens) {
          const preserved = request.cookies
            .getAll()
            .filter((c) => c.name !== 'access_token' && c.name !== 'refresh_token')
            .map((c) => `${c.name}=${c.value}`)
            .join('; ');
          const newCookieHeader = [
            preserved,
            `access_token=${newTokens.accessToken}`,
            `refresh_token=${newTokens.refreshToken}`,
          ]
            .filter(Boolean)
            .join('; ');

          const response = next(
            request,
            csp,
            new Headers({
              ...Object.fromEntries(request.headers),
              cookie: newCookieHeader,
            }),
          );
          response.cookies.set('access_token', newTokens.accessToken, SESSION_COOKIE_OPTS);
          response.cookies.set('refresh_token', newTokens.refreshToken, SESSION_COOKIE_OPTS);
          return response;
        }
      }

      return redirectToLogin(request);
    }

    const tokenType = payload.type as string;

    if (isOrg && tokenType !== 'org') {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }

    if (isDashboard && tokenType === 'org') {
      return NextResponse.redirect(new URL('/org', request.url));
    }

    return next(request, csp);
  } catch {
    return redirectToLogin(request);
  }
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/org/:path*',
    // Every other page, for the CSP. Skips route handlers, build assets and files with an extension.
    '/((?!api/|_next/static|_next/image|.*\\..*).*)',
  ],
};
