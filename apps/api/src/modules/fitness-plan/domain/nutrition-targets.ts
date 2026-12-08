import { NutritionDayStatus } from '../../../common/enums';

/**
 * When a day counts as hitting its targets. Used by the progress calendar, and meant for the C12 nutrition badges so
 * they always agree. Calories: within ±10% of the target (eating far over is a miss too). Protein: at least 90% of the target,
 * with no upper limit.
 */
export const CALORIE_TOLERANCE_PERCENT = 10;
export const PROTEIN_MIN_PERCENT = 90;

/** Whole hundredths: the food log columns hold 2 decimals, so this is exact, and integer maths has no float error. */
const hundredths = (n: number) => Math.round(n * 100);

export interface DayTotals {
  kcal: number;
  proteinG: number;
}

export interface EatenDay extends DayTotals {
  /** Meals that day with a calorie estimate. Meals without one add nothing to `kcal`. */
  estimatedEntries: number;
}

export interface NutritionDayResult {
  calorieHit: boolean;
  proteinHit: boolean;
  status: NutritionDayStatus;
}

export function nutritionDayResult(eaten: EatenDay, targets: DayTotals | null): NutritionDayResult {
  if (!targets) return { calorieHit: false, proteinHit: false, status: NutritionDayStatus.NO_TARGET };
  if (eaten.estimatedEntries === 0) return { calorieHit: false, proteinHit: false, status: NutritionDayStatus.INCOMPLETE };

  // In integers, so exactly ±10% or 90% counts (31 g × 0.9 is 27.900000000000002 in floating point).
  const calorieHit =
    Math.abs(hundredths(eaten.kcal) - hundredths(targets.kcal)) * 100 <= hundredths(targets.kcal) * CALORIE_TOLERANCE_PERCENT;
  const proteinHit = hundredths(eaten.proteinG) * 100 >= hundredths(targets.proteinG) * PROTEIN_MIN_PERCENT;
  const status =
    calorieHit && proteinHit
      ? NutritionDayStatus.ON_TARGET
      : calorieHit || proteinHit
        ? NutritionDayStatus.ALMOST
        : NutritionDayStatus.OFF_TARGET;
  return { calorieHit, proteinHit, status };
}
