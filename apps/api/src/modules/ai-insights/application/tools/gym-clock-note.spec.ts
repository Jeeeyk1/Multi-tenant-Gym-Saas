import { gymClockNote } from './gym-clock-note';

describe('gymClockNote', () => {
  it("gives the gym's date, weekday, time and zone just after Manila midnight", () => {
    // 16:10 UTC on Wed 23 Dec (the server's date) is 00:10 on Thu 24 Dec in Manila.
    expect(gymClockNote(new Date('2026-12-23T16:10:00Z'), 'Asia/Manila')).toBe(
      "[Gym clock, from the server] It is 00:10 on Thursday 2026-12-24 in the gym's time zone (Asia/Manila). Yesterday was Wednesday 2026-12-23.",
    );
  });

  it('stays on the previous day just before Manila midnight', () => {
    expect(gymClockNote(new Date('2026-12-23T15:59:00Z'), 'Asia/Manila')).toBe(
      "[Gym clock, from the server] It is 23:59 on Wednesday 2026-12-23 in the gym's time zone (Asia/Manila). Yesterday was Tuesday 2026-12-22.",
    );
  });

  it('uses the zone it is given', () => {
    expect(gymClockNote(new Date('2026-12-23T16:10:00Z'), 'UTC')).toContain('16:10 on Wednesday 2026-12-23');
    // Across a month and year end.
    expect(gymClockNote(new Date('2026-12-31T16:30:00Z'), 'Asia/Manila')).toContain('Friday 2027-01-01');
    expect(gymClockNote(new Date('2026-12-31T16:30:00Z'), 'Asia/Manila')).toContain('Yesterday was Thursday 2026-12-31.');
  });
});
