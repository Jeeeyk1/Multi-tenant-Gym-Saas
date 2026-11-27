import { addCalendarDays, localDate, startOfLocalDayUtc } from './local-date';

describe('localDate', () => {
  it('returns the date in the given timezone, not UTC', () => {
    // 17:30 UTC on Dec 31 is already Jan 1 in Manila (UTC+8).
    const instant = new Date('2026-12-31T17:30:00Z');
    expect(localDate(instant, 'Asia/Manila')).toBe('2027-01-01');
    expect(localDate(instant, 'UTC')).toBe('2026-12-31');
  });
});

describe('startOfLocalDayUtc', () => {
  it("returns the UTC instant of the gym's local midnight", () => {
    // Manila is UTC+8 all year: 1 Dec starts at 16:00 UTC on 30 Nov.
    expect(startOfLocalDayUtc('2026-12-01', 'Asia/Manila').toISOString()).toBe('2026-11-30T16:00:00.000Z');
    expect(startOfLocalDayUtc('2026-12-01', 'UTC').toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('handles daylight saving time', () => {
    // New York: EDT (UTC-4) in July, EST (UTC-5) in December.
    expect(startOfLocalDayUtc('2026-07-01', 'America/New_York').toISOString()).toBe('2026-07-01T04:00:00.000Z');
    expect(startOfLocalDayUtc('2026-12-01', 'America/New_York').toISOString()).toBe('2026-12-01T05:00:00.000Z');
  });
});

describe('addCalendarDays', () => {
  it('moves across month ends in both directions', () => {
    expect(addCalendarDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addCalendarDays('2026-12-01', -6)).toBe('2026-11-25');
  });
});

