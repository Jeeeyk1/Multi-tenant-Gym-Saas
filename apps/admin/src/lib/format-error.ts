import type { ApiError } from './client-api';

/**
 * The API's codes for a request it refused because a value is invalid, too long or too large: DTO validation
 * (VALIDATION_FAILED) or a value that doesn't fit its column (VALUE_TOO_LARGE). Their text names DTO fields, so
 * it's never shown as is. Same as the staff portal's lib/format-error.ts.
 */
const INVALID_INPUT_CODES = new Set(['VALIDATION_FAILED', 'VALUE_TOO_LARGE']);

/** The console's route handlers answer 502 with this code when the API can't be reached (lib/admin-route.ts). */
export const API_UNREACHABLE_CODE = 'API_UNREACHABLE';

const INVALID_INPUT_MESSAGE = 'Some of the details are too long, too large or not valid. Check them and try again.';
const UNREACHABLE_MESSAGE = 'Couldn’t reach the server. Check your connection and try again.';
const SERVER_FAILED_MESSAGE = 'Something went wrong on the server. Try again in a moment.';

/**
 * Formats a caught API error for display (toast, inline error text). Appends a short reference from the
 * server's request id when present, so it can be quoted to support and found in the API logs.
 */
export function formatApiError(err: unknown, fallback: string): string {
  const e = err as Partial<ApiError> | null | undefined;
  if (e?.code && INVALID_INPUT_CODES.has(e.code)) return INVALID_INPUT_MESSAGE;
  if (e?.code === API_UNREACHABLE_CODE || (e && e.statusCode === undefined && e.message)) return UNREACHABLE_MESSAGE;

  const message = e?.statusCode !== undefined && e.statusCode >= 500 ? SERVER_FAILED_MESSAGE : e?.message?.trim() || fallback;
  return e?.requestId ? `${message} (Ref: ${e.requestId.slice(0, 8)})` : message;
}
