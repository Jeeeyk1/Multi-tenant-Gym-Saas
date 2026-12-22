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
