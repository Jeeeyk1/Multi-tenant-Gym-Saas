import { headers } from 'next/headers';
import { internalProxyHeaders } from '@gym-saas/utils';

/** The API over the internal network. API_URL is the origin; paths here start with /v1. */
export const SERVER_API_URL = `${process.env.API_URL ?? 'http://localhost:9001'}/api`;

/**
 * Visitor IP and shared secret for a server-side API call (empty when INTERNAL_PROXY_SECRET is
 * unset). Server-only: the secret has no NEXT_PUBLIC_ prefix, so it never reaches the browser.
 */
export async function proxyHeaders(): Promise<Record<string, string>> {
  let source: Headers | undefined;
  try {
    source = new Headers(await headers());
  } catch {
    // Outside a request (build time): no visitor to forward.
    source = undefined;
  }
  return internalProxyHeaders(source, process.env.INTERNAL_PROXY_SECRET);
}
