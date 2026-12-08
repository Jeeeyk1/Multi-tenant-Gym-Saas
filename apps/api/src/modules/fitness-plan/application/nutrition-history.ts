import { Injectable } from '@nestjs/common';
import { localDate } from '../../../common/time/local-date';
import { FitnessPlanRepository, type FoodDayRow, type PlanTargetRow } from '../infrastructure/persistence/fitness-plan.repository';
import { nutritionDayResult, type NutritionDayResult } from '../domain/nutrition-targets';

/** Judges each logged day against the targets of the plan active that day (gym timezone). */
export function judgeDays(days: FoodDayRow[], plans: PlanTargetRow[], timeZone: string) {
  // A plan saved during a day applies to that whole day, as on the daily view.
  const planDays = plans.map((p) => ({ from: localDate(p.createdAt, timeZone), kcal: p.targetKcal, proteinG: p.proteinG }));
  return days.map((day) => {
    const plan = planDays.filter((p) => p.from <= day.date).at(-1) ?? null;
    // Judged on the exact protein total; returned to one decimal, as meals are logged, so 135.8 g never shows as 136.
    const result: NutritionDayResult = nutritionDayResult(day, plan);
    return {
      ...day,
      proteinG: Math.round(day.proteinG * 10) / 10,
      targetKcal: plan?.kcal ?? null,
      targetProteinG: plan?.proteinG ?? null,
      ...result,
    };
  });
}

/** A member's on-target days, for the nutrition badges. Exported so badges use the calendar's exact rule. */
@Injectable()
export class NutritionHistory {
  constructor(private readonly repo: FitnessPlanRepository) {}

  /** YYYY-MM-DD of every on-target day from the start of `sinceMonth` (gym timezone) until now. */
  async onTargetDaysSince(memberId: string, sinceMonth: string, timeZone: string): Promise<string[]> {
    const [days, plans] = await Promise.all([
      this.repo.sumFoodLogsByDaySince(memberId, sinceMonth, timeZone),
      this.repo.listPlanTargetsSince(memberId, sinceMonth, timeZone),
    ]);
    return judgeDays(days, plans, timeZone)
      .filter((d) => d.calorieHit && d.proteinHit)
      .map((d) => d.date);
  }
}
