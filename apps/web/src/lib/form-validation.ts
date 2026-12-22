/**
 * Input limits that mirror the API's DTOs, so forms catch them with a plain message before the API answers with
 * its validation text. The API stays the authority; keep these in step with it.
 */

/** RenewMembershipDto.amountPaid */
export const MAX_RENEWAL_AMOUNT = 10_000_000;

/** InviteStaffDto.fullName */
export const STAFF_NAME_MIN_LENGTH = 2;
export const STAFF_NAME_MAX_LENGTH = 100;

/** An http(s) link. The API's IsUrl check also rejects other schemes, such as javascript:. */
export function isWebUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * A phone number: digits with optional spaces, dashes or brackets, and a leading +. For the input's `pattern`
 * attribute, which browsers compile with the `v` flag, so the class characters are escaped.
 */
export const PHONE_PATTERN = '\\+?[0-9 \\(\\)\\-]{7,19}';
/** InviteStaffDto.phone */
export const PHONE_MAX_LENGTH = 20;
export const PHONE_HINT = 'Use digits, spaces or dashes, for example +63 912 345 6789';

const PHONE_REGEX = new RegExp(`^(?:${PHONE_PATTERN})$`, 'u');

export function isPhone(value: string): boolean {
  return PHONE_REGEX.test(value);
}
