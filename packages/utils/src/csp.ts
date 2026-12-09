/**
 * Content-Security-Policy builder shared by the Next.js apps. Pure and dependency-free so it
 * runs in the edge runtime (middleware) as well as in Node.
 *
 * Scripts are allowed by a per-request nonce plus 'strict-dynamic': Next.js puts the nonce on
 * its own inline and chunk scripts, and scripts those load are trusted transitively. Styles
 * keep 'unsafe-inline' because React `style` attributes (and next/image) cannot carry a nonce.
 */

export interface CspOptions {
  /** Base64 nonce for this request. */
  nonce: string;
  /** `next dev`: React Refresh needs 'unsafe-eval'. */
  isDev: boolean;
  /** Browser-facing API URL (any path). Its origin and ws(s) equivalent go in connect-src. */
  apiUrl?: string;
  /** Browser Sentry DSN. Its ingest origin goes in connect-src and violation reports go to it. */
  sentryDsn?: string;
  /** Extra origins for img-src (URLs are reduced to their origin). */
  imgOrigins?: string[];
  /** Who may frame the app. Default: nobody. */
  frameAncestors?: string[];
  /** Add `upgrade-insecure-requests` (deployed environments only, never plain-http localhost). */
  upgradeInsecureRequests?: boolean;
}

export const CSP_HEADER = 'Content-Security-Policy';
export const CSP_REPORT_ONLY_HEADER = 'Content-Security-Policy-Report-Only';

/** The header to send: report-only when the flag is the string "true" (any case). */
export function cspHeaderName(reportOnlyFlag: string | undefined): string {
  return reportOnlyFlag?.trim().toLowerCase() === 'true' ? CSP_REPORT_ONLY_HEADER : CSP_HEADER;
}

/** 16 random bytes, base64. Uses Web Crypto, available in Node 20+ and the edge runtime. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}

/** `https://host[:port]` of a URL, or undefined when it is not an absolute http(s)/ws(s) URL. */
export function originOf(url: string | undefined): string | undefined {
  if (!url?.trim()) return undefined;
  try {
    const parsed = new URL(url.trim());
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(parsed.protocol)) return undefined;
    return parsed.origin;
  } catch {
    return undefined;
  }
}

/** ws:// for http://, wss:// for https:// (Socket.IO upgrades to a WebSocket on the same host). */
export function websocketOriginOf(origin: string): string {
  return origin.replace(/^http(s?):/, 'ws$1:');
}

/**
 * Sentry's CSP report endpoint for a DSN (`https://<key>@<host>/<project>`), or undefined
 * when the DSN does not parse.
 */
export function sentryCspReportUri(dsn: string | undefined): string | undefined {
  if (!dsn?.trim()) return undefined;
  try {
    const parsed = new URL(dsn.trim());
    const projectId = parsed.pathname.split('/').filter(Boolean).pop();
    if (!parsed.username || !projectId) return undefined;
    return `${parsed.origin}/api/${projectId}/security/?sentry_key=${parsed.username}`;
  } catch {
    return undefined;
  }
}

function unique(values: (string | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))];
}

export function buildContentSecurityPolicy(options: CspOptions): string {
  const apiOrigin = originOf(options.apiUrl);
  const sentryOrigin = originOf(options.sentryDsn);
  const reportUri = sentryCspReportUri(options.sentryDsn);

  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    [
      'script-src',
      unique(["'self'", `'nonce-${options.nonce}'`, "'strict-dynamic'", options.isDev ? "'unsafe-eval'" : undefined]),
    ],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', unique(["'self'", 'data:', 'blob:', ...(options.imgOrigins ?? []).map(originOf)])],
    ['font-src', ["'self'", 'data:']],
    ['connect-src', unique(["'self'", apiOrigin, apiOrigin && websocketOriginOf(apiOrigin), sentryOrigin])],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', options.frameAncestors?.length ? options.frameAncestors : ["'none'"]],
  ];
  if (options.upgradeInsecureRequests) directives.push(['upgrade-insecure-requests', []]);
  if (reportUri) directives.push(['report-uri', [reportUri]]);

  return directives.map(([name, values]) => [name, ...values].join(' ')).join('; ');
}

/**
 * True when a Host header value (`name[:port]`) is a local address, where a production build
 * is served over plain http and https upgrades would break it. A missing header counts as local.
 */
export function isLocalHost(hostHeader: string | null | undefined): boolean {
  const host = hostHeader?.trim().toLowerCase();
  if (!host) return true;
  const name = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0];
  return name === 'localhost' || name === '127.0.0.1' || name === '[::1]' || name.endsWith('.localhost');
}
