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

  it('judges protein on the exact total, not a rounded one (90% of 151 g is 135.9 g)', () => {
    const plan = { kcal: 2000, proteinG: 151 };
    expect(nutritionDayResult({ kcal: 2000, proteinG: 135.8, estimatedEntries: 1 }, plan).proteinHit).toBe(false);
    expect(nutritionDayResult({ kcal: 2000, proteinG: 135.9, estimatedEntries: 1 }, plan).proteinHit).toBe(true);
    expect(nutritionDayResult({ kcal: 2000, proteinG: 136.2, estimatedEntries: 1 }, plan).proteinHit).toBe(true);
  });

  it.each([
    [13, 11.7],
    [21, 18.9],
    [31, 27.9],
    [151, 135.9],
  ])('counts protein at exactly 90%% of a %i g target (%d g) as hit, and 0.1 g less as missed', (target, ninetyPercent) => {
    const plan = { kcal: 2000, proteinG: target };
    expect(nutritionDayResult({ kcal: 2000, proteinG: ninetyPercent, estimatedEntries: 1 }, plan).proteinHit).toBe(true);
    const under = Math.round((ninetyPercent - 0.1) * 10) / 10;
    expect(nutritionDayResult({ kcal: 2000, proteinG: under, estimatedEntries: 1 }, plan).proteinHit).toBe(false);
  });

  it('counts protein at exactly 90% for every whole target from 1 to 500 g', () => {
    for (let target = 1; target <= 500; target++) {
      const ninetyPercent = (target * 9) / 10; // exact to 1 decimal, as a sum of logged meals would be
      const plan = { kcal: 2000, proteinG: target };
      expect(nutritionDayResult({ kcal: 2000, proteinG: Number(ninetyPercent.toFixed(1)), estimatedEntries: 1 }, plan).proteinHit).toBe(true);
    }
  });

  it.each([1530, 1990, 2010, 2470, 3333])('counts calories at exactly ±10%% of %i kcal as hit, and 1 kcal further as missed', (target) => {
    const band = Math.floor(target / 10);
    const plan = { kcal: target, proteinG: 100 };
    const hit = (kcal: number) => nutritionDayResult({ kcal, proteinG: 100, estimatedEntries: 1 }, plan).calorieHit;
    expect(hit(target + band)).toBe(true);
    expect(hit(target - band)).toBe(true);
    expect(hit(target + band + 1)).toBe(false);
    expect(hit(target - band - 1)).toBe(false);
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
