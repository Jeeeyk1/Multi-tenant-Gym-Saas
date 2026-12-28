import { isValidTimeZone } from './time-zone';

describe('isValidTimeZone', () => {
  it.each(['Asia/Manila', 'America/New_York', 'UTC', 'America/Argentina/Buenos_Aires', 'Etc/GMT-8'])('accepts %s', (tz) => {
    expect(isValidTimeZone(tz)).toBe(true);
  });

  it.each(['', 'Garbage', 'Asia/Nowhere', 'UTC+8', 'GMT-5', "Asia/Manila'; --", 'a'.repeat(65), 42, null])(
    'refuses %p',
    (tz) => {
      expect(isValidTimeZone(tz)).toBe(false);
    },
  );
});
