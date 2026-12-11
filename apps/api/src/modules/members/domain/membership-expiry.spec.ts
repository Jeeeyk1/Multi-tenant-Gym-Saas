import { hasMembershipExpired } from './membership-expiry';

describe('hasMembershipExpired', () => {
  const now = new Date(2026, 11, 11, 15, 30);

  it('is not expired on the expiry date itself', () => {
    expect(hasMembershipExpired(new Date(2026, 11, 11), now)).toBe(false);
  });

  it('is not expired before the expiry date', () => {
    expect(hasMembershipExpired(new Date(2027, 0, 10), now)).toBe(false);
  });

  it('is expired the day after the expiry date', () => {
    expect(hasMembershipExpired(new Date(2026, 11, 10), now)).toBe(true);
  });
});
