/**
 * How long an emailed invite or activation link stays valid. One value for every invite
 * (members, staff, gym owners, organisation owners) so the emails and the docs can't drift.
 */
export const INVITE_EXPIRY_DAYS = 7;

export function inviteExpiresAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + INVITE_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
}
