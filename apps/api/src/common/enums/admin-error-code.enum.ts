/** Error codes for admin console lookups by id. */
export enum AdminErrorCode {
  /** No gym has this id. */
  GYM_NOT_FOUND = 'GYM_NOT_FOUND',
  /** No subscription plan (landing page plan or billing plan) has this id. */
  PLAN_NOT_FOUND = 'PLAN_NOT_FOUND',
}
