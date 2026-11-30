import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { localDate } from '../../../../common/time/local-date';
import { FitnessPlanRepository } from '../../infrastructure/persistence/fitness-plan.repository';
import { nutritionDayResult, type NutritionDayResult } from '../../domain/nutrition-targets';

export interface NutritionCalendarDay extends NutritionDayResult {
  /** YYYY-MM-DD in the gym's timezone. */
  date: string;
  entries: number;
  /** Meals with a calorie estimate; `kcal` only counts these. */
  estimatedEntries: number;
  kcal: number;
  proteinG: number;
  /** The targets of the plan active that day; null when there was none. */
  targetKcal: number | null;
  targetProteinG: number | null;
}

/** For each day of a month the member logged meals: what they ate against that day's targets, and whether they hit. */
@Injectable()
export class GetNutritionCalendarUseCase {
  constructor(private readonly repo: FitnessPlanRepository) {}

  async execute(
    gymId: string,
    memberId: string,
    month: string,
  ): Promise<{ month: string; today: string; days: NutritionCalendarDay[] }> {
    const member = await this.repo.findMember(memberId, gymId);
    if (!member) throw new NotFoundError('Member not found', 'MEMBER_NOT_FOUND');
    const timeZone = member.timezone;

    const [days, plans] = await Promise.all([
      this.repo.sumFoodLogsByDay(memberId, month, timeZone),
      this.repo.listPlanTargetsForMonth(memberId, month, timeZone),
    ]);
    // A plan saved during a day applies to that whole day, as on the daily view.
    const planDays = plans.map((p) => ({ from: localDate(p.createdAt, timeZone), kcal: p.targetKcal, proteinG: p.proteinG }));

    return {
      month,
      // Gym-timezone today, so the app needn't guess it from the device clock.
      today: localDate(new Date(), timeZone),
      days: days.map((day) => {
        const plan = planDays.filter((p) => p.from <= day.date).at(-1) ?? null;
        return {
          ...day,
          targetKcal: plan?.kcal ?? null,
          targetProteinG: plan?.proteinG ?? null,
          ...nutritionDayResult(day, plan),
        };
      }),
    };
  }
}
