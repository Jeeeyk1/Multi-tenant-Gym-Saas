/**
 * Formats a caught API error for display (Alert.alert, inline error text).
 * Appends a short reference from the server's request-id when present, so a user
 * can quote it and support can grep it server-side — see
 * docs/03-engineering/logging-and-observability.md.
 */
export function formatApiError(err: unknown, fallback: string): string {
  const e = err as { message?: string; requestId?: string } | null | undefined;
  const message = e?.message?.trim() || fallback;
  const requestId = e?.requestId;
  return requestId ? `${message} (Ref: ${requestId.slice(0, 8)})` : message;
}

const REQUEST_TIMEOUT = 408;
const TOO_MANY_REQUESTS = 429;

/** Offline, timeouts, rate limits and server errors can pass on a retry; other 4xx won't. */
export function isRetryableError(err: unknown): boolean {
  const status = (err as { statusCode?: number } | null | undefined)?.statusCode;
  return status === undefined || status >= 500 || status === REQUEST_TIMEOUT || status === TOO_MANY_REQUESTS;
}
