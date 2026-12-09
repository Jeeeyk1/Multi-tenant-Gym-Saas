/** Error codes for logging, editing and deleting meals. Mirrored in apps/mobile/src/constants/enums.ts. */
export enum FoodLogErrorCode {
  FOOD_LOG_DATE_OUT_OF_RANGE = 'FOOD_LOG_DATE_OUT_OF_RANGE',
  FOOD_LOG_TOO_OLD           = 'FOOD_LOG_TOO_OLD',
  FOOD_LOG_NOT_FOUND         = 'FOOD_LOG_NOT_FOUND',
  /** photoUrl is not one of this member's food photo uploads. */
  FOOD_LOG_PHOTO_NOT_ALLOWED = 'FOOD_LOG_PHOTO_NOT_ALLOWED',
}
