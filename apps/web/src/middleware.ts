import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_OPTS, SESSION_USER_COOKIE } from './lib/session-cookie';
import { cspForRequest, withCspRequestHeaders, type RequestCsp } from './lib/content-security-policy';
import { internalProxyHeaders } from '@gym-saas/utils';

type RefreshedTokens = { accessToken: string; refreshToken: string };
/** The token was rotated a moment ago by a parallel request; the browser gets the newer one from that response. */
const SUPERSEDED = 'superseded';
type RefreshResult = RefreshedTokens | typeof SUPERSEDED | null;

/** Counts retries after TOKEN_SUPERSEDED, so the browser can't loop: after the last one it signs out. */
const REFRESH_RETRY_COOKIE = 'refresh_retry';
const SUPERSEDED_MAX_RETRIES = 3;
/** Gives the parallel request's response time to reach the browser before the retry. */
const SUPERSEDED_RETRY_DELAY_MS = 500;

function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const segment = token.split('.')[1];
    const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64));
  } catch {
    return {};
  }
}


const SESSION_COOKIES = ['access_token', 'refresh_token', SESSION_USER_COOKIE, REFRESH_RETRY_COOKIE];

function redirectToLogin(request: NextRequest): NextResponse {
  const res = NextResponse.redirect(new URL('/', request.url));
  res.cookies.delete('access_token');
  res.cookies.delete('refresh_token');
  res.cookies.delete(SESSION_USER_COOKIE);
  res.cookies.delete(REFRESH_RETRY_COOKIE);
  return res;
}

/**
 * A server action whose session has ended: it runs with the session cookies stripped (and deleted in the browser),
 * so the action itself answers "Your session has ended" instead of the browser getting a redirect it can't show.
 * Every action takes its gym from the session and calls the API with the session's token, so without them it
 * changes nothing.
 */
function sessionEndedForAction(request: NextRequest, csp: RequestCsp): NextResponse {
  const headers = new Headers(request.headers);
  const kept = request.cookies
    .getAll()
    .filter((c) => !SESSION_COOKIES.includes(c.name))
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
  if (kept) headers.set('cookie', kept);
  else headers.delete('cookie');
  const res = next(request, csp, headers);
  for (const name of SESSION_COOKIES) res.cookies.delete(name);
  return res;
}

/** The session ended: pages go to sign-in, server actions run without the session (see sessionEndedForAction). */
function signedOut(request: NextRequest, csp: RequestCsp): NextResponse {
  return request.headers.has('next-action') ? sessionEndedForAction(request, csp) : redirectToLogin(request);
}

/** Sends the browser back to the same URL with its cookies untouched; by then it holds the rotated tokens. */
async function retryWithNewerTokens(request: NextRequest, attempt: number): Promise<NextResponse> {
  await new Promise((resolve) => setTimeout(resolve, SUPERSEDED_RETRY_DELAY_MS));
  const res = NextResponse.redirect(request.nextUrl, 307);
  res.cookies.set(REFRESH_RETRY_COOKIE, String(attempt), { ...SESSION_COOKIE_OPTS, maxAge: 30 });
  return res;
}

async function tryRefresh(request: NextRequest, refreshToken: string): Promise<RefreshResult> {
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
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { code?: string } | null;
      return body?.code === 'TOKEN_SUPERSEDED' ? SUPERSEDED : null;
    }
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
const sharedRefreshes = new Map<string, { result: Promise<RefreshResult>; until: number }>();

async function tokenKey(refreshToken: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(refreshToken));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function refreshShared(request: NextRequest, refreshToken: string): Promise<RefreshResult> {
  const now = Date.now();
  for (const [key, entry] of sharedRefreshes) if (entry.until <= now) sharedRefreshes.delete(key);

  const key = await tokenKey(refreshToken);
  const running = sharedRefreshes.get(key);
  if (running) return running.result;

  const result = tryRefresh(request, refreshToken);
  sharedRefreshes.set(key, { result, until: now + SHARED_REFRESH_MS });
  // Only new tokens are shared; after a refusal the next request asks the API again.
  void result.then((tokens) => {
    if (!tokens || tokens === SUPERSEDED) sharedRefreshes.delete(key);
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

  if (!token) return signedOut(request, csp);

  try {
    const payload = decodeJwtPayload(token);
    const exp = (payload.exp as number) ?? 0;

    if (Date.now() / 1000 > exp) {
      const refreshToken = request.cookies.get('refresh_token')?.value;

      if (refreshToken) {
        const newTokens = await refreshShared(request, refreshToken);
        // Another process or tab refreshed first. Retry with the cookies its response sets; if they never arrive
        // (that response was cancelled), sign out as before.
        if (newTokens === SUPERSEDED) {
          const retries = Number(request.cookies.get(REFRESH_RETRY_COOKIE)?.value ?? 0) || 0;
          if (retries >= SUPERSEDED_MAX_RETRIES) return signedOut(request, csp);
          return retryWithNewerTokens(request, retries + 1);
        }
        if (newTokens) {
          const preserved = request.cookies
            .getAll()
            .filter((c) => c.name !== 'access_token' && c.name !== 'refresh_token' && c.name !== REFRESH_RETRY_COOKIE)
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
          response.cookies.delete(REFRESH_RETRY_COOKIE);
          return response;
        }
      }

      return signedOut(request, csp);
    }

    const tokenType = payload.type as string;

    if (isOrg && tokenType !== 'org') {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }

    if (isDashboard && tokenType === 'org') {
      return NextResponse.redirect(new URL('/org', request.url));
    }

    const response = next(request, csp);
    if (request.cookies.has(REFRESH_RETRY_COOKIE)) response.cookies.delete(REFRESH_RETRY_COOKIE);
    return response;
  } catch {
    return signedOut(request, csp);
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
