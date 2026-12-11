/**
 * staff_invitations.status (migration 0075). Must match `staff_invitations_status_check`.
 * EXPIRED is written when a new invite replaces one that ran out; until then an expired invite stays PENDING
 * and `expires_at` says it can no longer be accepted.
 */
export enum StaffInvitationStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}
