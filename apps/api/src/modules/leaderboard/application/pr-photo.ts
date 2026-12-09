import type { Logger } from '@nestjs/common';
import type { StoragePort } from '../../../common/adapters/storage/storage.port';
import { LeaderboardErrorCode } from '../../../common/enums';
import { ValidationError } from '../../../common/errors';

/**
 * Where a person's PR photos are uploaded (POST leaderboard/photos): per uploader, so a submission can only use a
 * photo its submitter uploaded. Inside the gym's leaderboard folder, which account deletion already cleans up.
 */
export function prPhotoFolder(gymId: string, userId: string): string {
  return `gyms/${gymId}/leaderboard/${userId}`;
}

/**
 * The standard URL of a photo the caller uploaded for this gym; anything else is a 422, logged with the host only.
 * Use the returned URL, never the client's string: it drops any query, fragment or userinfo they added.
 */
export function ownPrPhotoUrl(
  storage: StoragePort,
  logger: Logger,
  photoUrl: string,
  ids: { gymId: string; userId: string },
): string {
  const url = storage.ownImageUrl(photoUrl, [prPhotoFolder(ids.gymId, ids.userId)]);
  if (url) return url;
  logger.warn(`PR photo refused, not this user's upload: gym=${ids.gymId} user=${ids.userId} host=${hostOf(photoUrl)}`);
  throw new ValidationError("This photo can't be used. Please upload it again.", LeaderboardErrorCode.PR_PHOTO_NOT_ALLOWED);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'invalid';
  }
}
