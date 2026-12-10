import { assertValidExpiry } from './announcement-dates';
import { AnnouncementErrorCode } from '../../../common/enums';

const now = new Date('2026-12-11T08:00:00Z');
const hour = 60 * 60 * 1000;
const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);

describe('assertValidExpiry', () => {
  it('accepts no expiry', () => {
    expect(() => assertValidExpiry(undefined, undefined, now)).not.toThrow();
    expect(() => assertValidExpiry(null, at(hour), now)).not.toThrow();
  });

  it('accepts a future expiry with no publish date', () => {
    expect(() => assertValidExpiry(at(hour), undefined, now)).not.toThrow();
  });

  it('refuses an expiry in the past, with a 422 and plain words', () => {
    expect(() => assertValidExpiry(new Date('2020-01-01T00:00:00Z'), undefined, now)).toThrow(
      expect.objectContaining({
        statusCode: 422,
        code: AnnouncementErrorCode.ANNOUNCEMENT_EXPIRY_IN_PAST,
        message: 'The expiry date must be in the future.',
      }),
    );
  });

  it('refuses an expiry of exactly now', () => {
    expect(() => assertValidExpiry(now, undefined, now)).toThrow(
      expect.objectContaining({ code: AnnouncementErrorCode.ANNOUNCEMENT_EXPIRY_IN_PAST }),
    );
  });

  it('refuses an expiry at or before the publish date', () => {
    expect(() => assertValidExpiry(at(2 * hour), at(3 * hour), now)).toThrow(
      expect.objectContaining({ code: AnnouncementErrorCode.ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH }),
    );
    expect(() => assertValidExpiry(at(3 * hour), at(3 * hour), now)).toThrow(
      expect.objectContaining({ code: AnnouncementErrorCode.ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH }),
    );
  });

  it('accepts an expiry after a scheduled publish date', () => {
    expect(() => assertValidExpiry(at(4 * hour), at(3 * hour), now)).not.toThrow();
  });

  it('without now, only checks the order (an unchanged past expiry is left alone)', () => {
    expect(() => assertValidExpiry(at(-hour), at(-2 * hour))).not.toThrow();
    expect(() => assertValidExpiry(at(-2 * hour), at(-hour))).toThrow(
      expect.objectContaining({ code: AnnouncementErrorCode.ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH }),
    );
  });
});
