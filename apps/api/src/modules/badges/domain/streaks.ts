/**
 * The streak rules behind the nutrition and progressive-overload badges. Pure functions over calendar dates
 * (YYYY-MM-DD in the gym's timezone). Weeks run Monday to Sunday.
 *
 * A week or month still in progress never breaks a streak: it counts once it qualifies, otherwise it's skipped.
 */

const DAY_MS = 86_400_000;

/** A nutrition week counts with at least this many on-target days. */
export const ON_TARGET_DAYS_PER_WEEK = 5;
/** A month is consistent when at least this share of the weeks that start in it count (3 of 4, 4 of 5). */
export const CONSISTENT_MONTH_SHARE = 0.75;
/**
 * How far back the streaks look. Enough for the longest badge (6 months, 8 weeks) plus the period in progress and
 * room for pauses; a streak longer than this is reported as the longest it can see, which is still past Gold.
 */
export const NUTRITION_LOOKBACK_MONTHS = 7;
export const OVERLOAD_LOOKBACK_WEEKS = 16;

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** The Monday of the week `date` falls in. */
export function weekStart(date: string): string {
  const weekday = (new Date(toUtc(date)).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(date, -weekday);
}

function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** Mondays of the weeks that start in `month`. */
function weeksStartingIn(month: string): string[] {
  const first = `${month}-01`;
  let monday = weekStart(first);
  if (monday < first) monday = addDays(monday, 7);
  const weeks: string[] = [];
  for (; monthOf(monday) === month; monday = addDays(monday, 7)) weeks.push(monday);
  return weeks;
}

/**
 * Consecutive consistent months, ending with the current month if it already qualifies, else the one before.
 * A month is in progress until its last week has ended.
 */
export function nutritionMonthStreak(onTargetDays: string[], today: string): number {
  const onTarget = new Set(onTargetDays);
  const countedWeek = (monday: string) =>
    Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => onTarget.has(d)).length >=
    ON_TARGET_DAYS_PER_WEEK;

  const earliest = onTargetDays.reduce((min, d) => (d < min ? d : min), today);
  let streak = 0;
  for (let month = monthOf(today); month >= monthOf(earliest); month = previousMonth(month)) {
    const weeks = weeksStartingIn(month);
    const consistent = weeks.filter(countedWeek).length >= Math.ceil(weeks.length * CONSISTENT_MONTH_SHARE);
    const inProgress = addDays(weeks[weeks.length - 1], 6) >= today;
    if (consistent) streak++;
    else if (!inProgress) break;
  }
  return streak;
}

/** One muscle group's results in one week. */
export interface WeekMuscleResult {
  weekStart: string;
  muscleGroup: string;
  /** At least one exercise beat last time. */
  improved: boolean;
  /** At least one exercise had a previous session to compare with (not all BASELINE). */
  comparable: boolean;
}

/**
 * Consecutive weeks of progressive overload, ending with the current week if it already qualifies.
 * A week counts when every muscle group trained that week (with something to compare) improved. A deload week, or a
 * week where every exercise was new, pauses the streak. Any other week — including one with no strength training —
 * breaks it.
 */
export function overloadWeekStreak(results: WeekMuscleResult[], deloadWeeks: string[], today: string): number {
  const byWeek = new Map<string, WeekMuscleResult[]>();
  for (const r of results) byWeek.set(r.weekStart, [...(byWeek.get(r.weekStart) ?? []), r]);
  const deloads = new Set(deloadWeeks);
  const earliest = [...byWeek.keys(), ...deloadWeeks].reduce((min, w) => (w < min ? w : min), weekStart(today));

  let streak = 0;
  for (let monday = weekStart(today); monday >= earliest; monday = addDays(monday, -7)) {
    const isCurrent = monday === weekStart(today);
    const groups = (byWeek.get(monday) ?? []).filter((g) => g.comparable);
    const trainedOnlyNewExercises = (byWeek.get(monday)?.length ?? 0) > 0 && groups.length === 0;
    if (deloads.has(monday) || trainedOnlyNewExercises) continue;
    if (groups.length > 0 && groups.every((g) => g.improved)) streak++;
    else if (!isCurrent) break;
  }
  return streak;
}
