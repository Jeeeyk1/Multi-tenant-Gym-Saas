import type { Logger } from '@nestjs/common';
import type { StoragePort } from '../../../common/adapters/storage/storage.port';
import { FoodLogErrorCode } from '../../../common/enums';
import { ValidationError } from '../../../common/errors';

/** Where a member's food photos are uploaded (POST ai/food-photo). */
export function foodPhotoFolder(memberId: string): string {
  return `members/${memberId}/food-logs`;
}

/**
 * The standard URL of a photo the member uploaded through POST ai/food-photo; anything else is a 422, logged with the
 * host only. Use the returned URL, never the client's string: it drops any query, fragment or userinfo they added.
 */
export function ownFoodPhotoUrl(
  storage: StoragePort,
  logger: Logger,
  photoUrl: string,
  ids: { memberId: string; gymId: string },
): string {
  const url = storage.ownImageUrl(photoUrl, [foodPhotoFolder(ids.memberId)]);
  if (url) return url;
  logger.warn(`Meal photo refused, not this member's upload: gym=${ids.gymId} member=${ids.memberId} host=${hostOf(photoUrl)}`);
  throw new ValidationError("This photo can't be used. Please upload it again.", FoodLogErrorCode.FOOD_LOG_PHOTO_NOT_ALLOWED);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'invalid';
  }
}
