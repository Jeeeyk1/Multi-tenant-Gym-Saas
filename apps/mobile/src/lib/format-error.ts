import { SessionErrorCode } from '../constants/enums';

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
/** 4xx codes the API sends when the same request will succeed shortly. */
const RETRY_SHORTLY_CODES: readonly string[] = [SessionErrorCode.SESSION_SAVE_CONFLICT];

/** Offline, timeouts, rate limits, server errors and "retry shortly" codes can pass on a retry; other 4xx won't. */
export function isRetryableError(err: unknown): boolean {
  const e = err as { statusCode?: number; code?: string } | null | undefined;
  const status = e?.statusCode;
  if (e?.code && RETRY_SHORTLY_CODES.includes(e.code)) return true;
  return status === undefined || status >= 500 || status === REQUEST_TIMEOUT || status === TOO_MANY_REQUESTS;
}
