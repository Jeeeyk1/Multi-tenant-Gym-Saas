import { SCHEDULE_TIME_PATTERN, scheduleTimeFromDate, scheduleTimeMinutes, scheduleTimeToDate } from './schedule-time';

describe('schedule times', () => {
  it('round-trips HH:MM through the Date Prisma uses for a time column', () => {
    expect(scheduleTimeToDate('06:30').toISOString()).toBe('1970-01-01T06:30:00.000Z');
    for (const time of ['00:00', '06:30', '23:59']) {
      expect(scheduleTimeFromDate(scheduleTimeToDate(time))).toBe(time);
    }
    expect(scheduleTimeFromDate(null)).toBeNull();
  });

  it('accepts 24-hour HH:MM only', () => {
    for (const ok of ['00:00', '09:05', '23:59']) expect(SCHEDULE_TIME_PATTERN.test(ok)).toBe(true);
    for (const bad of ['24:00', '9:00', '09:60', '1970-01-01T00:00:00.000Z', '06:00:00', '']) {
      expect(SCHEDULE_TIME_PATTERN.test(bad)).toBe(false);
    }
  });

  it('gives minutes after midnight', () => {
    expect(scheduleTimeMinutes('00:00')).toBe(0);
    expect(scheduleTimeMinutes('23:59')).toBe(1439);
  });
});
