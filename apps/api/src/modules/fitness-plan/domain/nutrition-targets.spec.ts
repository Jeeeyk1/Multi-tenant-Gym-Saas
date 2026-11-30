import { NutritionDayStatus } from '../../../common/enums';
import { nutritionDayResult } from './nutrition-targets';

const targets = { kcal: 2000, proteinG: 120 };

describe('nutritionDayResult', () => {
  it.each([
    ['exactly on target', { kcal: 2000, proteinG: 120 }, true, true, NutritionDayStatus.ON_TARGET],
    ['calories at the edges of ±10%', { kcal: 2200, proteinG: 108 }, true, true, NutritionDayStatus.ON_TARGET],
    ['calories just under the band', { kcal: 1799, proteinG: 130 }, false, true, NutritionDayStatus.ALMOST],
    ['calories far over the target', { kcal: 2600, proteinG: 150 }, false, true, NutritionDayStatus.ALMOST],
    ['protein just under 90%', { kcal: 2000, proteinG: 107 }, true, false, NutritionDayStatus.ALMOST],
    ['both missed', { kcal: 1200, proteinG: 40 }, false, false, NutritionDayStatus.OFF_TARGET],
  ])('%s', (_label, eaten, calorieHit, proteinHit, status) => {
    expect(nutritionDayResult({ ...eaten, estimatedEntries: 1 }, targets)).toEqual({ calorieHit, proteinHit, status });
  });

  it('has nothing to compare with when no plan was active', () => {
    expect(nutritionDayResult({ kcal: 1500, proteinG: 90, estimatedEntries: 2 }, null).status).toBe(
      NutritionDayStatus.NO_TARGET,
    );
  });

  it("can't judge a day whose meals have no calorie estimates", () => {
    expect(nutritionDayResult({ kcal: 0, proteinG: 40, estimatedEntries: 0 }, targets).status).toBe(
      NutritionDayStatus.INCOMPLETE,
    );
  });
});
