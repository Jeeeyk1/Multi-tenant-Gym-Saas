import { Transform } from 'class-transformer';

/**
 * The one spelling of an email the API stores and looks up: trimmed and lower-cased. Emails are
 * unique on lower(email) in the database, so `Ana@Gym.com` and `ana@gym.com` are one account.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** DTO field transform: normalises an email before it is validated (non-strings pass through to the validator). */
export const NormalizeEmail = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? normalizeEmail(value) : value));
