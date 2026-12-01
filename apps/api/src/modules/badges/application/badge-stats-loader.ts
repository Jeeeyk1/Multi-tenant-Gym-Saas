import { BadgeCriteriaType } from '../../../common/enums';
import { localDate } from '../../../common/time/local-date';
import {
  activeMembershipDays,
  computeCheckinStreak,
  computeWeeklyConsistent,
  countCheckinsByHour,
  daysToMonths,
  type BadgeStats,
} from '../domain/badge-stats';
import {
  addDays,
  NUTRITION_LOOKBACK_MONTHS,
  nutritionMonthStreak,
  OVERLOAD_LOOKBACK_WEEKS,
  overloadWeekStreak,
  previousMonth,
  weekStart,
} from '../domain/streaks';
import type { BadgesRepository } from '../infrastructure/persistence/badges.repository';
import type { NutritionHistory } from '../../fitness-plan/application/nutrition-history';

/**
 * Loads a member's activity and turns it into the numbers badges are judged on.
 * `criteria` limits the nutrition and overload streaks (the costly ones) to when a badge still needs them;
 * omit it to load everything (the collection shows progress on every badge).
 */
export async function loadBadgeStats(
  repo: BadgesRepository,
  nutrition: NutritionHistory,
  memberId: string,
  gymId: string,
  now: Date,
  criteria?: Set<string>,
): Promise<BadgeStats> {
  const needs = (c: BadgeCriteriaType) => !criteria || criteria.has(c);
  const timeZone = await repo.getGymTimezone(gymId);
  const today = localDate(now, timeZone);

  const [sessionCount, workoutTypeCount, checkins, sessions, history, joinPosition, nutritionMonths, overloadWeeks] =
    await Promise.all([
      repo.getSessionCount(memberId),
      repo.getDistinctWorkoutTypeCount(memberId),
      repo.getCheckinTimestamps(memberId),
      repo.getSessionDates(memberId),
      repo.getMembershipHistory(memberId),
      repo.getMemberJoinPosition(gymId, memberId),
      needs(BadgeCriteriaType.NUTRITION_MONTHS) ? loadNutritionMonths(nutrition, memberId, timeZone, today) : 0,
      needs(BadgeCriteriaType.OVERLOAD_WEEKS) ? loadOverloadWeeks(repo, memberId, timeZone, today) : 0,
    ]);
  const { earlyBird, nightOwl } = countCheckinsByHour(checkins, timeZone);
  return {
    sessionCount,
    workoutTypeCount,
    checkinStreak: computeCheckinStreak(checkins, timeZone, now),
    earlyBirdCount: earlyBird,
    nightOwlCount: nightOwl,
    weeklyConsistent: computeWeeklyConsistent(sessions, timeZone),
    activeMonths: history ? daysToMonths(activeMembershipDays(history, now)) : 0,
    joinPosition,
    nutritionMonths,
    overloadWeeks,
  };
}

async function loadNutritionMonths(nutrition: NutritionHistory, memberId: string, timeZone: string, today: string) {
  let since = today.slice(0, 7);
  for (let i = 0; i < NUTRITION_LOOKBACK_MONTHS; i++) since = previousMonth(since);
  return nutritionMonthStreak(await nutrition.onTargetDaysSince(memberId, since, timeZone), today);
}

async function loadOverloadWeeks(repo: BadgesRepository, memberId: string, timeZone: string, today: string) {
  const sinceMonday = addDays(weekStart(today), -7 * OVERLOAD_LOOKBACK_WEEKS);
  // A day before the Monday in UTC covers the start of that week in any gym timezone; the query buckets by local week.
  const since = new Date(`${addDays(sinceMonday, -1)}T00:00:00Z`);
  const [results, deloads] = await Promise.all([
    repo.getOverloadWeekResults(memberId, timeZone, since),
    repo.getDeloadWeeks(memberId, since),
  ]);
  return overloadWeekStreak(results, deloads, today);
}
