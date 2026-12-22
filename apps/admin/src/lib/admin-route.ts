import axios, { type Method } from 'axios';
import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import { originOf } from '@gym-saas/utils';
import { SERVER_API_URL, proxyHeaders } from './internal-api';
import { API_UNREACHABLE_CODE } from './format-error';

/**
 * Shared plumbing for the console's route handlers under /api/admin: they forward a browser call
 * to the API with the admin's token, which lives in an httpOnly cookie the browser can't read.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every id the console passes in a path (gyms, plans, invoices, sign-up requests) is a UUID. */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}

export function invalidId(): NextResponse {
  return NextResponse.json({ message: 'Not found' }, { status: 404 });
}

/**
 * True when the request comes from the console's own pages. ADMIN_URL pins the public origin;
 * without it the Origin must match the host the request was sent to (as Next.js does for server
 * actions). Cross-site pages can't send a matching Origin or set X-Forwarded-Host.
 */
function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  const configured = originOf(process.env.ADMIN_URL);
  if (configured) return originOf(origin) === configured;
  const host = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ?? req.headers.get('host');
  try {
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}

function isJson(req: NextRequest): boolean {
  const type = req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  return type === 'application/json';
}

interface ForwardOptions {
  /** The handler expects a JSON body from the browser and passes it on. */
  body?: boolean;
}

/**
 * Checks the request, then sends it to the API as the signed-in admin and returns the API's
 * status and body. `path` starts with /v1 and must only contain ids already checked by isUuid.
 */
export async function forwardToApi(
  req: NextRequest,
  method: Method,
  path: string,
  options: ForwardOptions = {},
): Promise<NextResponse> {
  if (method !== 'GET' && !isSameOrigin(req)) {
    return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
  }
  if (options.body && !isJson(req)) {
    return NextResponse.json({ message: 'Expected a JSON body' }, { status: 415 });
  }

  const store = await cookies();
  const token = store.get('admin_token')?.value;
  if (!token) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

  let body: unknown;
  if (options.body) {
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 });
    }
  } else if (method !== 'GET' && method !== 'DELETE') {
    body = {};
  }

  try {
    const { data, status } = await axios.request({
      method,
      url: `${SERVER_API_URL}${path}`,
      data: body,
      headers: { ...(await proxyHeaders()), Authorization: `Bearer ${token}` },
    });
    return toResponse(data, status);
  } catch (err) {
    if (axios.isAxiosError(err) && err.response) return toResponse(err.response.data, err.response.status);
    return NextResponse.json({ message: 'Could not reach the server', code: API_UNREACHABLE_CODE }, { status: 502 });
  }
}

function toResponse(data: unknown, status: number): NextResponse {
  if (status === 204 || data === undefined || data === '') return new NextResponse(null, { status });
  return NextResponse.json(data, { status });
}
