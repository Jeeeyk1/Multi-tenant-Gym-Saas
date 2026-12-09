import { FoodLogErrorCode } from '../constants/enums';
import { FOOD_LOG_EDIT_WINDOW_DAYS } from '../constants/nutrition-limits';
import { formatApiError } from './format-error';

/** What to tell the member when adding, editing or deleting a meal fails. */
export function foodLogErrorMessage(err: unknown, fallback: string): string {
  switch ((err as { code?: string } | null)?.code) {
    case FoodLogErrorCode.FOOD_LOG_DATE_OUT_OF_RANGE:
      return `Meals can only be added for today and the last ${FOOD_LOG_EDIT_WINDOW_DAYS} days.`;
    case FoodLogErrorCode.FOOD_LOG_TOO_OLD:
      return `This meal is more than ${FOOD_LOG_EDIT_WINDOW_DAYS} days old, so it can't be changed.`;
    case FoodLogErrorCode.FOOD_LOG_NOT_FOUND:
      return 'This meal has already been removed.';
    default:
      return formatApiError(err, fallback);
  }
}

export function isFoodLogGone(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === FoodLogErrorCode.FOOD_LOG_NOT_FOUND;
}
