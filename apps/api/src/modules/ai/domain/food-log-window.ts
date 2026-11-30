/**
 * Members can add, edit or delete meals for today and the 30 days before it (in the gym's timezone), so a
 * forgotten day can be filled in without rewriting old history. Older days are read-only.
 */
export const FOOD_LOG_EDIT_WINDOW_DAYS = 30;

/** Whole days from `date` to `today`, both YYYY-MM-DD. Negative when `date` is in the future. */
export function daysBefore(today: string, date: string): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((toUtc(today) - toUtc(date)) / 86_400_000);
}

export function isEditableFoodLogDate(today: string, date: string): boolean {
  const days = daysBefore(today, date);
  return days >= 0 && days <= FOOD_LOG_EDIT_WINDOW_DAYS;
}
