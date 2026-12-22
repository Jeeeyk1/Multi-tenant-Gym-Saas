import { ValidateBy, type ValidationOptions } from 'class-validator';
import { COMMON_PASSWORDS } from './common-passwords';

/**
 * bcrypt only uses the first 72 bytes, so a longer password would be silently cut. The limit is in characters for
 * people and in UTF-8 bytes for bcrypt: accented letters and emoji take more than one byte each.
 */
export const PASSWORD_MAX_LENGTH = 72;
export const PASSWORD_MAX_BYTES = 72;
export const PASSWORD_MIN_LENGTH = 8;

/** True when `password` is on the bundled common-password list (case-insensitive). */
export function isCommonPassword(password: string): boolean {
  return COMMON_PASSWORDS.has(password.toLowerCase());
}

/** Refuses a password from the common-password list. Use on every DTO that sets a password. */
export function IsNotCommonPassword(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isNotCommonPassword',
      validator: {
        validate: (value: unknown) => typeof value !== 'string' || !isCommonPassword(value),
        defaultMessage: () => 'This password is too common. Choose one that is harder to guess.',
      },
    },
    options,
  );
}

/** Refuses a password longer than bcrypt can use (PASSWORD_MAX_BYTES in UTF-8). Use with MaxLength on every DTO that sets one. */
export function IsWithinPasswordBytes(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isWithinPasswordBytes',
      validator: {
        validate: (value: unknown) => typeof value !== 'string' || Buffer.byteLength(value, 'utf8') <= PASSWORD_MAX_BYTES,
        defaultMessage: () => 'This password is too long. Use fewer characters, or fewer accented letters and emoji.',
      },
    },
    options,
  );
}
