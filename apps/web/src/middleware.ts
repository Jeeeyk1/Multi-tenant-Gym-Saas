import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE_OPTS, SESSION_USER_COOKIE } from './lib/session-cookie';
import { cspForRequest, withCspRequestHeaders, type RequestCsp } from './lib/content-security-policy';
import { internalProxyHeaders } from '@gym-saas/utils';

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

async function tryRefresh(
  request: NextRequest,
  refreshToken: string,
): Promise<{ accessToken: string; refreshToken: string } | null> {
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
    return res.json() as Promise<{ accessToken: string; refreshToken: string }>;
  } catch {
    return null;
  }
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
        const newTokens = await tryRefresh(request, refreshToken);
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
