/**
 * Input limits that mirror the API's DTOs, so forms catch them with a plain message before the API answers with
 * its validation text. The API stays the authority; keep these in step with it.
 */

/** RenewMembershipDto.amountPaid */
export const MAX_RENEWAL_AMOUNT = 10_000_000;

/** InviteStaffDto.fullName */
export const STAFF_NAME_MIN_LENGTH = 2;
export const STAFF_NAME_MAX_LENGTH = 100;

/** RegisterMemberDto.fullName */
export const MEMBER_NAME_MAX_LENGTH = 100;
/** RegisterMemberDto.email and UpdateGymProfileDto.contactEmail */
export const EMAIL_MAX_LENGTH = 255;

/** CreatePlanDto and UpdatePlanDto (the API's plan-limits.ts) */
export const PLAN_NAME_MAX_LENGTH = 100;
export const PLAN_DESCRIPTION_MAX_LENGTH = 2000;
export const MAX_PLAN_PRICE = 10_000_000;
export const MAX_PLAN_DURATION_DAYS = 3660;

/** CreateAnnouncementDto and UpdateAnnouncementDto */
export const ANNOUNCEMENT_TITLE_MAX_LENGTH = 200;
export const ANNOUNCEMENT_CONTENT_MAX_LENGTH = 10_000;

/** UpdateGymProfileDto: the link fields and the description */
export const PROFILE_URL_MAX_LENGTH = 500;
export const GYM_DESCRIPTION_MAX_LENGTH = 2000;

/** The message for a text value over its limit, e.g. "Plan name can be at most 100 characters." */
export function tooLongMessage(label: string, max: number): string {
  return `${label} can be at most ${max.toLocaleString('en-US')} characters.`;
}

/** An http(s) link with its scheme, the same rule as the API's profile DTO. */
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
