import { hasHealthDataConsent } from './health-data-consent';

describe('hasHealthDataConsent', () => {
  it('is true only when a consent time is recorded', () => {
    expect(hasHealthDataConsent({ healthDataConsentAt: new Date('2026-12-01T00:00:00Z') })).toBe(true);
    expect(hasHealthDataConsent({ healthDataConsentAt: null })).toBe(false);
    expect(hasHealthDataConsent(null)).toBe(false);
    expect(hasHealthDataConsent(undefined)).toBe(false);
  });
});
