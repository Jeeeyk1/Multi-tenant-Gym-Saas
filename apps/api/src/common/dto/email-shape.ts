import { isEmail } from 'class-validator';

/**
 * Whether a value has the shape of an email address: one `@`, no whitespace, something before the `@`,
 * and a domain with a dot that has characters on both sides. Same rule as `^[^\s@]+@[^\s@]+\.[^\s@]+$`,
 * checked without a backtracking pattern so the cost stays linear in the input length.
 */
export function looksLikeEmail(value: string): boolean {
  const at = value.indexOf('@');
  if (at < 1 || at !== value.lastIndexOf('@')) return false;
  if (/\s/.test(value)) return false;
  const domain = value.slice(at + 1);
  // The first dot after the domain's first character, which must not be its last character.
  const dot = domain.indexOf('.', 1);
  return dot !== -1 && dot < domain.length - 1;
}

/** The longest email a member, staff or user row can hold (users.email is varchar(255)). */
export const EMAIL_MAX_LENGTH = 255;

/**
 * Whether a value is an email the API will store: the same check as `@IsEmail()` on the register DTO, and no longer
 * than the column. The length is checked first, so the full check only ever sees short input. Use this wherever
 * emails arrive outside a DTO (bulk invite rows, assistant actions).
 */
export function isAcceptableEmail(value: string): boolean {
  return value.length <= EMAIL_MAX_LENGTH && looksLikeEmail(value) && isEmail(value);
}
