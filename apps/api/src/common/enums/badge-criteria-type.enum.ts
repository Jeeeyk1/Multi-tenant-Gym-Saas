export enum BadgeCriteriaType {
  SESSION_COUNT       = 'SESSION_COUNT',
  CHECKIN_STREAK      = 'CHECKIN_STREAK',
  WORKOUT_VARIETY     = 'WORKOUT_VARIETY',
  EARLY_BIRD          = 'EARLY_BIRD',
  NIGHT_OWL           = 'NIGHT_OWL',
  WEEKLY_CONSISTENT   = 'WEEKLY_CONSISTENT',
  FOUNDING_MEMBER     = 'FOUNDING_MEMBER',
  /** Months with an active membership (gaps between renewals don't count). */
  MEMBERSHIP_MONTHS   = 'MEMBERSHIP_MONTHS',
  /** Consecutive consistent months of hitting nutrition targets (badges/domain/streaks.ts). */
  NUTRITION_MONTHS    = 'NUTRITION_MONTHS',
  /** Consecutive weeks of progressive overload; deload weeks pause it (badges/domain/streaks.ts). */
  OVERLOAD_WEEKS      = 'OVERLOAD_WEEKS',
  MANUAL              = 'MANUAL',
}
