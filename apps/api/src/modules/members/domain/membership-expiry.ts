import { MemberStatus } from '../../../common/enums';
import { addDays, localDate } from '../../../common/time/local-date';

/**
 * Membership dates are calendar dates in the gym's timezone (`gyms.timezone`), never the server's: production runs
 * in UTC while the gyms are in Manila, so a server-local midnight is 8 hours off.
 */

/**
 * The calendar date (YYYY-MM-DD) of an `expiry_date`. Prisma reads a DATE column as UTC midnight of that date,
 * so the UTC date is the stored date, whatever the server's zone.
 */
export function expiryCalendarDate(expiryDate: Date): string {
  return new Date(expiryDate).toISOString().slice(0, 10);
}

/** A calendar date (YYYY-MM-DD) as the Date Prisma writes to a DATE column (UTC midnight). */
export function expiryDateValue(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

/**
 * Whether a membership's expiry date has passed: it is valid through its expiry date and lapses at the start of
 * the next day in the gym's timezone. Same comparison as the check-in rule (core-flows §7: expiry_date >= today,
 * today in the gym's timezone), so a member staff can make ACTIVE is a member who can also check in.
 */
export function hasMembershipExpired(expiryDate: Date, timeZone: string, now: Date = new Date()): boolean {
  return expiryCalendarDate(expiryDate) < localDate(now, timeZone);
}

/**
 * The status a membership has right now. The nightly expiry job writes EXPIRED some time after the gym's
 * midnight; until then an ACTIVE row whose expiry date has passed is already expired (core-flows §13), so access
 * checks and the status the apps show use this rather than the stored status.
 */
export function effectiveMemberStatus(
  member: { status: string; expiryDate: Date },
  timeZone: string,
  now: Date = new Date(),
): string {
  if (member.status === MemberStatus.ACTIVE && hasMembershipExpired(member.expiryDate, timeZone, now)) {
    return MemberStatus.EXPIRED;
  }
  return member.status;
}

/**
 * The expiry date of a plan of `durationDays` that starts on `startDate` (YYYY-MM-DD): the start date plus the
 * duration, as the DATE value to store.
 */
export function planExpiryDate(startDate: string, durationDays: number): Date {
  return expiryDateValue(addDays(startDate, durationDays));
}
