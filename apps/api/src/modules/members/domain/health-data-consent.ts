/**
 * Whether the member agreed to let us use their health data (age, sex, body measurements, injuries, the
 * health flag and anything calculated from them). Every feature that would send those fields to an AI
 * provider or calculate with them checks this one rule: the fitness plan, the coach, and meal and workout
 * suggestions. Consent is `member_profiles.health_data_consent_at`; withdrawing it clears that column.
 */
export function hasHealthDataConsent<T extends { healthDataConsentAt: Date | null }>(
  profile: T | null | undefined,
): profile is T & { healthDataConsentAt: Date } {
  return Boolean(profile?.healthDataConsentAt);
}
