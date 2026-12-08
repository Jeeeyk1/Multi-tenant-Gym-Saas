import { FoodLogErrorCode } from '../constants/enums';
import { FOOD_LOG_EDIT_WINDOW_DAYS, MAX_MEAL_CALORIES, MAX_MEAL_MACRO_G } from '../constants/nutrition-limits';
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
    case FoodLogErrorCode.FOOD_LOG_PHOTO_NOT_ALLOWED:
      return "This photo can't be attached. Please upload it again.";
    default:
      return formatApiError(err, fallback);
  }
}

export function isFoodLogGone(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === FoodLogErrorCode.FOOD_LOG_NOT_FOUND;
}

/** Inline message for a meal's calories over the limit; null when they're fine. */
export function caloriesLimitError(calories: number | null): string | null {
  return calories !== null && calories > MAX_MEAL_CALORIES
    ? `Up to ${MAX_MEAL_CALORIES.toLocaleString()} kcal per meal.`
    : null;
}

/** Inline message for a meal's protein, carbs or fat over the limit; null when it's fine. */
export function macroLimitError(grams: number | null): string | null {
  return grams !== null && grams > MAX_MEAL_MACRO_G ? `Up to ${MAX_MEAL_MACRO_G.toLocaleString()} g per meal.` : null;
}

/** For a meal from an AI estimate or a recent one, where the numbers aren't typed field by field. */
export function mealLimitError(meal: {
  calories: number;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
}): string | null {
  if (caloriesLimitError(meal.calories)) {
    return `A meal can be up to ${MAX_MEAL_CALORIES.toLocaleString()} kcal. Try a smaller portion.`;
  }
  if ([meal.proteinG, meal.carbsG, meal.fatG].some((g) => macroLimitError(g))) {
    const grams = MAX_MEAL_MACRO_G.toLocaleString();
    return `A meal can have up to ${grams} g of protein, carbs or fat. Try a smaller portion.`;
  }
  return null;
}
