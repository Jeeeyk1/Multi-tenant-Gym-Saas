export enum GymStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  PENDING = 'PENDING',
}

export enum MemberStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  EXPIRED = 'EXPIRED',
  SUSPENDED = 'SUSPENDED',
  /** The member deleted their account; kept, anonymised, for the gym's records. */
  DELETED = 'DELETED',
}

export enum StaffRole {
  OWNER = 'OWNER',
  STAFF = 'STAFF',
  TRAINER = 'TRAINER',
}

export enum MembershipPlanStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
}

export enum BadgeCategory {
  CONSISTENCY = 'CONSISTENCY',
  LOYALTY = 'LOYALTY',
  STRENGTH = 'STRENGTH',
}

export enum BadgeTier {
  GOLD = 'GOLD',
  SILVER = 'SILVER',
  BRONZE = 'BRONZE',
}

export enum BadgeRarity {
  EPIC = 'EPIC',
  LEGENDARY = 'LEGENDARY',
}

/** Why a chat message was reported (apps/api/src/common/enums/report-reason.enum.ts). */
export enum ReportReason {
  SPAM = 'SPAM',
  HARASSMENT = 'HARASSMENT',
  HATE = 'HATE',
  SEXUAL = 'SEXUAL',
  VIOLENCE = 'VIOLENCE',
  OTHER = 'OTHER',
}

/** A member's request to join a channel that needs staff approval (apps/api/src/common/enums/join-request-status.enum.ts). */
export enum JoinRequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  DECLINED = 'DECLINED',
}

/** Which part of the renewals-due list to show (apps/api/src/common/enums/renewal-due-range.enum.ts). */
export enum RenewalDueRange {
  ALL = 'ALL',
  NEXT_7_DAYS = 'NEXT_7_DAYS',
  NEXT_14_DAYS = 'NEXT_14_DAYS',
  EXPIRED = 'EXPIRED',
}
