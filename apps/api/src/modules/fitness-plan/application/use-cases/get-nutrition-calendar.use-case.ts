import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../../common/errors';
import { localDate } from '../../../../common/time/local-date';
import { FitnessPlanRepository } from '../../infrastructure/persistence/fitness-plan.repository';
import type { NutritionDayResult } from '../../domain/nutrition-targets';
import { judgeDays } from '../nutrition-history';

export interface NutritionCalendarDay extends NutritionDayResult {
  /** YYYY-MM-DD in the gym's timezone. */
  date: string;
  entries: number;
  /** Meals with a calorie estimate; `kcal` only counts these. */
  estimatedEntries: number;
  kcal: number;
  /** Grams eaten, to one decimal (e.g. 135.8). */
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
    return {
      month,
      // Gym-timezone today, so the app needn't guess it from the device clock.
      today: localDate(new Date(), timeZone),
      days: judgeDays(days, plans, timeZone),
    };
  }
}
