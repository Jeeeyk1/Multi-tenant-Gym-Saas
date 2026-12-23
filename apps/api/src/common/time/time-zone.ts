import { ValidateBy, type ValidationOptions } from 'class-validator';

/** Longest IANA zone name we accept (the longest real one is about 32 characters). */
export const TIME_ZONE_MAX_LENGTH = 64;

/**
 * Whether `value` is an IANA time zone that Intl understands, e.g. "Asia/Manila". A gym's zone is used by
 * platform-wide jobs (expiry, push) and SQL `AT TIME ZONE`, so a value neither can read must never be stored.
 * POSIX-style strings such as "UTC+8" are refused: Intl rejects them and Postgres reads their sign backwards.
 */
export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > TIME_ZONE_MAX_LENGTH) return false;
  // Characters only (a flat class, no nesting, so the check is linear); Intl below decides what is a real zone.
  if (!/^[A-Za-z][A-Za-z0-9/_+-]*$/.test(value) || /^(UTC|GMT)[+-]/i.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** DTO check: an IANA time zone name (see isValidTimeZone). */
export function IsTimeZone(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isTimeZone',
      validator: {
        validate: (value: unknown) => isValidTimeZone(value),
        defaultMessage: () => 'Choose a time zone such as Asia/Manila.',
      },
    },
    options,
  );
}

/** The zone a gym gets when none is given, and the platform's business zone by default. */
export const DEFAULT_TIME_ZONE = 'Asia/Manila';
