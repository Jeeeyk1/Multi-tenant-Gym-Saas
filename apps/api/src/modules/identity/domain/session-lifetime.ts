/**
 * A session (one sign-in and every refresh token rotated from it) ends this long after the sign-in,
 * however often it is refreshed. The person signs in again.
 */
export const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** When the session that `startedAt` began must end. */
export function sessionEndsAt(startedAt: Date): Date {
  return new Date(startedAt.getTime() + SESSION_MAX_AGE_MS);
}

/** The refresh token's expiry: its normal life, but never past the end of the session. */
export function refreshExpiry(normalExpiry: Date, startedAt: Date): Date {
  const end = sessionEndsAt(startedAt);
  return normalExpiry.getTime() < end.getTime() ? normalExpiry : end;
}
