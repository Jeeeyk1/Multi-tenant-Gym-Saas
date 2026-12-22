/**
 * The API's codes for a request it refused because a value is invalid, too long or too large: DTO validation
 * (VALIDATION_FAILED) or a value that doesn't fit its column (VALUE_TOO_LARGE). Their text names DTO fields, so
 * it's never shown as is.
 */
const INVALID_INPUT_CODES = new Set(['VALIDATION_FAILED', 'VALUE_TOO_LARGE']);

const INVALID_INPUT_MESSAGE = 'Some of the details are too long, too large or not valid. Check them and try again.';

/**
 * Formats a caught API error for display (toast, inline error text).
 * Appends a short reference from the server's request-id when present, so a user
 * can quote it and support can grep it server-side — see
 * docs/03-engineering/logging-and-observability.md.
 */
export function formatApiError(err: unknown, fallback: string): string {
  const e = err as { message?: string; code?: string; requestId?: string } | null | undefined;
  if (e?.code && INVALID_INPUT_CODES.has(e.code)) return INVALID_INPUT_MESSAGE;
  const message = e?.message?.trim() || fallback;
  const requestId = e?.requestId;
  return requestId ? `${message} (Ref: ${requestId.slice(0, 8)})` : message;
}
