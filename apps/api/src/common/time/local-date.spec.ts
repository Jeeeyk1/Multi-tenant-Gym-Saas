import { addDays, addMonths, firstOfMonth, localDate, localTime, startOfLocalDayUtc, weekdayOf } from './local-date';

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

describe('addDays', () => {
  it('moves across month ends in both directions', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-01', -6)).toBe('2026-11-25');
  });
});


describe('firstOfMonth', () => {
  it('returns the first day of the month', () => {
    expect(firstOfMonth('2026-12-24')).toBe('2026-12-01');
    expect(firstOfMonth('2027-01-01')).toBe('2027-01-01');
  });
});

describe('addMonths', () => {
  it('moves by calendar months across years', () => {
    expect(addMonths('2026-12-24', -3)).toBe('2026-09-24');
    expect(addMonths('2027-01-15', -1)).toBe('2026-12-15');
    expect(addMonths('2026-11-30', 2)).toBe('2027-01-30');
  });

  it("uses the target month's last day when it has no such day", () => {
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(addMonths('2028-05-31', -3)).toBe('2028-02-29');
  });
});

describe('localTime', () => {
  it('returns the 24-hour wall-clock time in the given zone', () => {
    // 16:10 UTC is 00:10 the next day in Manila; 19:00 UTC is 03:00.
    expect(localTime(new Date('2026-12-23T16:10:00Z'), 'Asia/Manila')).toBe('00:10');
    expect(localTime(new Date('2026-12-23T19:00:00Z'), 'Asia/Manila')).toBe('03:00');
    expect(localTime(new Date('2026-12-23T16:10:00Z'), 'UTC')).toBe('16:10');
  });
});

describe('weekdayOf', () => {
  it('names the weekday of a calendar date', () => {
    expect(weekdayOf('2026-12-24')).toBe('Thursday');
    expect(weekdayOf('2026-12-21')).toBe('Monday');
    expect(weekdayOf('2026-12-27')).toBe('Sunday');
  });
});
