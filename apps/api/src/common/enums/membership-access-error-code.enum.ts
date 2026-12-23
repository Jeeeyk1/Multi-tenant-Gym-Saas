/**
 * The refusal every member write answers when the caller's membership isn't ACTIVE (core-flows §13: an expired
 * membership is read-only). Same code as the chat send gate and member AI. Mirrored in apps/mobile/src/constants/enums.ts.
 */
export enum MembershipAccessErrorCode {
  /** 403: the membership is EXPIRED (also ACTIVE but past its expiry date in the gym's timezone) or otherwise not ACTIVE. */
  MEMBERSHIP_NOT_ACTIVE = 'MEMBERSHIP_NOT_ACTIVE',
}
