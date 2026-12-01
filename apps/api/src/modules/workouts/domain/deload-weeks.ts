/**
 * Deload weeks: weeks (Monday to Sunday, gym timezone) a member marks as a planned lighter week. They pause the
 * progressive-overload streak (badges/domain/streaks.ts). At most one in any window of DELOAD_WINDOW_WEEKS weeks.
 */
export const DELOAD_WINDOW_WEEKS = 4;

const WEEK_MS = 7 * 86_400_000;

/** Whether `monday` can be a deload week given the member's other deload weeks (any, including `monday` itself). */
export function deloadAllowed(monday: string, deloadWeeks: string[]): boolean {
  return deloadWeeks.every(
    (w) => w === monday || Math.abs(Date.parse(`${w}T00:00:00Z`) - Date.parse(`${monday}T00:00:00Z`)) >= DELOAD_WINDOW_WEEKS * WEEK_MS,
  );
}
