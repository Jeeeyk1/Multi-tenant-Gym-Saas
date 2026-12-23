import { effectiveMemberStatus, expiryCalendarDate, hasMembershipExpired, planExpiryDate } from './membership-expiry';

/** How Prisma reads a DATE column: UTC midnight of the stored date. */
const date = (iso: string) => new Date(`${iso}T00:00:00Z`);
const MANILA = 'Asia/Manila';

describe('hasMembershipExpired (gym timezone)', () => {
  // expiry_date 2026-12-22; Manila is UTC+8 (no DST).
  const expiry = date('2026-12-22');

  it('is valid all through the expiry day in the gym, from 00:00 to 23:59 Manila', () => {
    expect(hasMembershipExpired(expiry, MANILA, new Date('2026-12-21T16:00:00Z'))).toBe(false); // 00:00 Manila
    expect(hasMembershipExpired(expiry, MANILA, new Date('2026-12-22T15:59:59Z'))).toBe(false); // 23:59:59 Manila
  });

  it("has expired from the gym's midnight after the expiry day, though the UTC date is still the expiry day", () => {
    // 00:00, 03:00 and 07:59 Manila on Dec 23 are still Dec 22 in UTC (the server's zone in production).
    expect(hasMembershipExpired(expiry, MANILA, new Date('2026-12-22T16:00:00Z'))).toBe(true);
    expect(hasMembershipExpired(expiry, MANILA, new Date('2026-12-22T19:00:00Z'))).toBe(true);
    expect(hasMembershipExpired(expiry, MANILA, new Date('2026-12-22T23:59:59Z'))).toBe(true);
    expect(hasMembershipExpired(expiry, MANILA, new Date('2026-12-23T00:00:00Z'))).toBe(true); // 08:00 Manila
  });

  it('is not expired before the expiry date', () => {
    expect(hasMembershipExpired(date('2027-01-10'), MANILA, new Date('2026-12-23T03:00:00Z'))).toBe(false);
  });

  it("follows the gym's zone, not Manila's: a gym behind UTC is still on the expiry day", () => {
    // 2026-12-23T03:00Z is Dec 22 22:00 in New York.
    expect(hasMembershipExpired(expiry, 'America/New_York', new Date('2026-12-23T03:00:00Z'))).toBe(false);
    expect(hasMembershipExpired(expiry, 'America/New_York', new Date('2026-12-23T05:00:00Z'))).toBe(true);
  });
});

describe('effectiveMemberStatus', () => {
  const lateNightAfterExpiry = new Date('2026-12-22T18:00:00Z'); // 02:00 Manila, Dec 23

  it('reads an ACTIVE membership past its expiry date as EXPIRED', () => {
    expect(effectiveMemberStatus({ status: 'ACTIVE', expiryDate: date('2026-12-22') }, MANILA, lateNightAfterExpiry))
      .toBe('EXPIRED');
  });

  it('keeps ACTIVE on the expiry day itself', () => {
    expect(effectiveMemberStatus({ status: 'ACTIVE', expiryDate: date('2026-12-23') }, MANILA, lateNightAfterExpiry))
      .toBe('ACTIVE');
  });

  it('leaves the other statuses as they are', () => {
    for (const status of ['EXPIRED', 'SUSPENDED', 'DELETED']) {
      expect(effectiveMemberStatus({ status, expiryDate: date('2020-01-01') }, MANILA, lateNightAfterExpiry)).toBe(status);
    }
  });
});

describe('expiry dates', () => {
  it('reads the stored calendar date', () => {
    expect(expiryCalendarDate(date('2026-12-22'))).toBe('2026-12-22');
  });

  it('adds a plan to a start date as a DATE value', () => {
    expect(planExpiryDate('2026-12-23', 30)).toEqual(date('2027-01-22'));
  });
});
