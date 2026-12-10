import { ValidationError } from '../../../common/errors';
import { AnnouncementErrorCode } from '../../../common/enums';

/**
 * An expiry must be in the future and after the publish time, or members would never see the post
 * while staff see it listed as published or scheduled. No expiry (undefined or null) is always fine.
 * Without `now` only the order is checked (an edit that leaves an existing expiry as it was).
 */
export function assertValidExpiry(
  expiresAt: Date | null | undefined,
  publishAt: Date | null | undefined,
  now?: Date,
): void {
  if (!expiresAt) return;
  if (now && expiresAt <= now) {
    throw new ValidationError('The expiry date must be in the future.', AnnouncementErrorCode.ANNOUNCEMENT_EXPIRY_IN_PAST);
  }
  if (publishAt && expiresAt <= publishAt) {
    throw new ValidationError(
      'The expiry date must be after the publish date.',
      AnnouncementErrorCode.ANNOUNCEMENT_EXPIRY_BEFORE_PUBLISH,
    );
  }
}
