/** Which part of the renewals-due list to show (`GET /gyms/:gymId/members/renewals-due?range=`). */
export enum RenewalDueRange {
  /** Expiring in the next 14 days or expired in the last 30. */
  ALL          = 'ALL',
  NEXT_7_DAYS  = 'NEXT_7_DAYS',
  NEXT_14_DAYS = 'NEXT_14_DAYS',
  /** Expired in the last 30 days. */
  EXPIRED      = 'EXPIRED',
}
