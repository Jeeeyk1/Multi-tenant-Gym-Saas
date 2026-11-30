import { NutritionDayStatus } from '../../../common/enums';

/**
 * When a day counts as hitting its targets. Used by the progress calendar and the nutrition badges, so they always
 * agree. Calories: within ±10% of the target (eating far over is a miss too). Protein: at least 90% of the target,
 * with no upper limit.
 */
export const CALORIE_TOLERANCE = 0.1;
export const PROTEIN_MIN_SHARE = 0.9;

export interface DayTotals {
  kcal: number;
  proteinG: number;
}

export interface NutritionDayResult {
  calorieHit: boolean;
  proteinHit: boolean;
  status: NutritionDayStatus;
}

export function nutritionDayResult(eaten: DayTotals, targets: DayTotals | null): NutritionDayResult {
  if (!targets) return { calorieHit: false, proteinHit: false, status: NutritionDayStatus.NO_TARGET };

  const calorieHit = Math.abs(eaten.kcal - targets.kcal) <= targets.kcal * CALORIE_TOLERANCE;
  const proteinHit = eaten.proteinG >= targets.proteinG * PROTEIN_MIN_SHARE;
  const status =
    calorieHit && proteinHit
      ? NutritionDayStatus.ON_TARGET
      : calorieHit || proteinHit
        ? NutritionDayStatus.ALMOST
        : NutritionDayStatus.OFF_TARGET;
  return { calorieHit, proteinHit, status };
}
