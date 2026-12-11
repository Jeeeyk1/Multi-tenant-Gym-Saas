/** Error codes for requests sent with an Idempotency-Key header. */
export enum IdempotencyErrorCode {
  /** The key isn't 8–128 letters, digits, "-" or "_". */
  IDEMPOTENCY_KEY_INVALID = 'IDEMPOTENCY_KEY_INVALID',
  /** The first request with this key is still running; the client should wait and retry. */
  IDEMPOTENCY_REQUEST_IN_PROGRESS = 'IDEMPOTENCY_REQUEST_IN_PROGRESS',
}
