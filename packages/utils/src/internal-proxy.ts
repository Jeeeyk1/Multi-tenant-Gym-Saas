/**
 * Headers the web and admin servers add to their own calls to the API, so the API can apply
 * per-visitor rate limits to requests that all arrive from the same server. The API trusts the
 * visitor IP only when the shared secret matches. Pure and dependency-free so it runs in the
 * edge runtime (middleware) as well as in Node.
 */

export const CLIENT_IP_HEADER = 'X-FitOps-Client-IP';
export const INTERNAL_SECRET_HEADER = 'X-FitOps-Internal';

/** Anything with a case-insensitive `get`, such as `Headers` or Next's `headers()` result. */
export interface HeaderReader {
  get(name: string): string | null;
}

// IPv4, IPv6 (with an optional zone or embedded IPv4) and nothing else, so a forged header can't
// smuggle other text into the API's logs or rate-limit keys.
const IP_SHAPE = /^[0-9A-Fa-f:.%]{2,45}$/;

function cleanIp(value: string | null | undefined): string | undefined {
  const ip = value?.trim();
  return ip && IP_SHAPE.test(ip) ? ip : undefined;
}

/**
 * The visitor's IP: Cloudflare's header (Cloudflare overwrites it), else undefined. Never the first
 * X-Forwarded-For hop, which the visitor can set to anything. Without it the API counts the request
 * by the address it sees.
 */
export function visitorIp(headers: HeaderReader): string | undefined {
  return cleanIp(headers.get('cf-connecting-ip'));
}

/**
 * The headers to add to a server-side API call made for this request. Empty when the secret is
 * not configured, so environments without it behave as before.
 */
export function internalProxyHeaders(
  headers: HeaderReader | undefined,
  secret: string | undefined,
): Record<string, string> {
  if (!secret?.trim()) return {};
  const ip = headers ? visitorIp(headers) : undefined;
  return {
    [INTERNAL_SECRET_HEADER]: secret.trim(),
    ...(ip ? { [CLIENT_IP_HEADER]: ip } : {}),
  };
}
