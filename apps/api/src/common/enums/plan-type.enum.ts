/** A membership plan's type. Matches membership_plans_type_check (db/migrations/0009_membership_plans.sql). */
export enum PlanType {
  MONTHLY  = 'MONTHLY',
  ANNUAL   = 'ANNUAL',
  STUDENT  = 'STUDENT',
  WALK_IN  = 'WALK_IN',
  DAY_PASS = 'DAY_PASS',
  CUSTOM   = 'CUSTOM',
}
