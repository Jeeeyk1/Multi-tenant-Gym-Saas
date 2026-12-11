import { headers } from 'next/headers';
import { internalProxyHeaders, type HeaderReader } from '@gym-saas/utils';

/**
 * Server-side calls go to the API over the internal network (API_URL), never through the
 * public URL the browser bundle uses. API_URL is the origin without the /api/v1 prefix.
 */
export const SERVER_API_URL = `${process.env.API_URL ?? 'http://localhost:9001'}/api/v1`;

/**
 * Visitor IP and shared secret for a server-side API call (empty when INTERNAL_PROXY_SECRET is
 * unset). Pass the request headers in middleware; elsewhere they are read from the request scope.
 * Server-only: the secret has no NEXT_PUBLIC_ prefix, so it never reaches the browser bundle.
 */
export async function proxyHeaders(requestHeaders?: HeaderReader): Promise<Record<string, string>> {
  let source = requestHeaders;
  if (!source) {
    try {
      source = await headers();
    } catch {
      // Outside a request (build time): no visitor to forward.
      source = undefined;
    }
  }
  return internalProxyHeaders(source, process.env.INTERNAL_PROXY_SECRET);
}
