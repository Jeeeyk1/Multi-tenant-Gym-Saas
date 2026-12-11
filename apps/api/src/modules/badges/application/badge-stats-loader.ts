import { BadgeCriteriaType } from '../../../common/enums';
import { addDays, localDate, mondayOf } from '../../../common/time/local-date';
import {
  activeMembershipDays,
  computeCheckinStreak,
  computeWeeklyConsistent,
  countCheckinsByHour,
  daysToMonths,
  type BadgeStats,
} from '../domain/badge-stats';
import {
  NUTRITION_LOOKBACK_MONTHS,
  nutritionMonthStreak,
  OVERLOAD_LOOKBACK_WEEKS,
  overloadWeekStreak,
  previousMonth,
} from '../domain/streaks';
import type { BadgesRepository } from '../infrastructure/persistence/badges.repository';
import type { NutritionHistory } from '../../fitness-plan/application/nutrition-history';

/** A join position that never earns FOUNDING_MEMBER, used when that badge isn't being judged. */
const NOT_FOUNDING = Number.MAX_SAFE_INTEGER;

/**
 * Loads a member's activity and turns it into the numbers badges are judged on.
 * `criteria` limits loading to what the pending badges need (a meal only needs the nutrition streak); omit it to load
 * everything (the collection shows progress on every badge). Stats not loaded are 0 / never earned.
 */
export async function loadBadgeStats(
  repo: BadgesRepository,
  nutrition: NutritionHistory,
  memberId: string,
  gymId: string,
  now: Date,
  criteria?: Set<string>,
): Promise<BadgeStats> {
  const needs = (...c: BadgeCriteriaType[]) => !criteria || c.some((x) => criteria.has(x));
  const timeZone = repo.getGymTimezone(gymId);
  const today = timeZone.then((tz) => localDate(now, tz));

  const [tz, sessionCount, workoutTypeCount, checkins, sessions, history, joinPosition, nutritionMonths, overloadWeeks] =
    await Promise.all([
      timeZone,
      needs(BadgeCriteriaType.SESSION_COUNT) ? repo.getSessionCount(memberId) : 0,
      needs(BadgeCriteriaType.WORKOUT_VARIETY) ? repo.getDistinctWorkoutTypeCount(memberId) : 0,
      needs(BadgeCriteriaType.CHECKIN_STREAK, BadgeCriteriaType.EARLY_BIRD, BadgeCriteriaType.NIGHT_OWL)
        ? repo.getCheckinTimestamps(memberId)
        : [],
      needs(BadgeCriteriaType.WEEKLY_CONSISTENT) ? repo.getSessionDates(memberId) : [],
      needs(BadgeCriteriaType.MEMBERSHIP_MONTHS) ? repo.getMembershipHistory(memberId) : null,
      needs(BadgeCriteriaType.FOUNDING_MEMBER) ? repo.getMemberJoinPosition(gymId, memberId) : NOT_FOUNDING,
      needs(BadgeCriteriaType.NUTRITION_MONTHS)
        ? Promise.all([timeZone, today]).then(([z, d]) => loadNutritionMonths(nutrition, memberId, z, d))
        : 0,
      needs(BadgeCriteriaType.OVERLOAD_WEEKS)
        ? Promise.all([timeZone, today]).then(([z, d]) => loadOverloadWeeks(repo, memberId, z, d))
        : 0,
    ]);
  const { earlyBird, nightOwl } = countCheckinsByHour(checkins, tz);
  return {
    sessionCount,
    workoutTypeCount,
    checkinStreak: computeCheckinStreak(checkins, tz, now),
    earlyBirdCount: earlyBird,
    nightOwlCount: nightOwl,
    weeklyConsistent: computeWeeklyConsistent(sessions, tz),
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

/** Reads only: also used by BadgesService.overloadWeekStreak, which shows the streak without judging badges. */
export async function loadOverloadWeeks(repo: BadgesRepository, memberId: string, timeZone: string, today: string) {
  const sinceMonday = addDays(mondayOf(today), -7 * OVERLOAD_LOOKBACK_WEEKS);
  // A day before the Monday in UTC covers the start of that week in any gym timezone; the query buckets by local week.
  const since = new Date(`${addDays(sinceMonday, -1)}T00:00:00Z`);
  const [results, deloads] = await Promise.all([
    repo.getOverloadWeekResults(memberId, timeZone, since),
    repo.getDeloadWeeks(memberId, sinceMonday),
  ]);
  return overloadWeekStreak(results, deloads, today);
}
