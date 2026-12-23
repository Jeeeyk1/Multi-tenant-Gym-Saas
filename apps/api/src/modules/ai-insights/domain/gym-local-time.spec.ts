import { toGymLocalTime } from './gym-local-time';

describe('toGymLocalTime', () => {
  it("gives the gym's date and time, not UTC's, around Manila midnight", () => {
    // 00:10 Thu 24 Dec in Manila is 16:10 Wed 23 Dec UTC.
    expect(toGymLocalTime(new Date('2026-12-23T16:10:00Z'), 'Asia/Manila')).toEqual({
      date: '2026-12-24',
      time: '00:10',
      timeZone: 'Asia/Manila',
    });
    // 23:50 Wed 23 Dec in Manila.
    expect(toGymLocalTime(new Date('2026-12-23T15:50:00Z'), 'Asia/Manila')).toEqual({
      date: '2026-12-23',
      time: '23:50',
      timeZone: 'Asia/Manila',
    });
  });

  it('follows daylight saving time', () => {
    expect(toGymLocalTime(new Date('2026-07-01T16:00:00Z'), 'America/New_York')).toMatchObject({ date: '2026-07-01', time: '12:00' });
    expect(toGymLocalTime(new Date('2026-12-01T16:00:00Z'), 'America/New_York')).toMatchObject({ date: '2026-12-01', time: '11:00' });
  });
});
