/**
 * Whether a membership's expiry date has passed: it is valid through its expiry date and lapses the day after.
 * Same comparison as the check-in rule (core-flows §7: expiry_date >= today), so a member staff can make
 * ACTIVE is a member who can also check in.
 */
export function hasMembershipExpired(expiryDate: Date, now: Date = new Date()): boolean {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return new Date(expiryDate) < today;
}
