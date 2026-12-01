/**
 * Deload weeks: weeks (Monday to Sunday, gym timezone) a member marks as a planned lighter week. They pause the
 * progressive-overload streak (badges/domain/streaks.ts). At most one in any window of DELOAD_WINDOW_WEEKS weeks.
 */
export const DELOAD_WINDOW_WEEKS = 4;

const DAY_MS = 86_400_000;
const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The Monday of the week `date` falls in. */
export function mondayOf(date: string): string {
  return addDays(date, -((new Date(toUtc(date)).getUTCDay() + 6) % 7));
}

/** Whether `monday` can be a deload week given the member's other deload weeks (any, including `monday` itself). */
export function deloadAllowed(monday: string, deloadWeeks: string[]): boolean {
  return deloadWeeks.every(
    (w) => w === monday || Math.abs(toUtc(w) - toUtc(monday)) >= DELOAD_WINDOW_WEEKS * 7 * DAY_MS,
  );
}
