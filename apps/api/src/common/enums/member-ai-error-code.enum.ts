/** Error codes every member AI feature can return (MemberAiLimitsService.run). Mirrored in apps/mobile/src/constants/enums.ts. */
export enum MemberAiErrorCode {
  /** 403: the membership is EXPIRED (or otherwise not ACTIVE), so member AI is blocked (core-flows §13). */
  MEMBERSHIP_NOT_ACTIVE     = 'MEMBERSHIP_NOT_ACTIVE',
  /** 429: the member used this feature's monthly limit. `details.resetsAt` is when it resets. */
  MEMBER_AI_LIMIT_REACHED   = 'MEMBER_AI_LIMIT_REACHED',
  /** 429: the gym's monthly member AI pool is used up (or the gym has no plan). `details.resetsAt` when known. */
  GYM_AI_ALLOWANCE_EXCEEDED = 'GYM_AI_ALLOWANCE_EXCEEDED',
}
