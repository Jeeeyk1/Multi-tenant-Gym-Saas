const DAY_MS = 86_400_000;

/**
 * A calendar date (YYYY-MM-DD, or an ISO timestamp at UTC midnight, as expiry dates arrive) as "Dec 22, 2026",
 * without shifting it into the viewer's or the server's timezone.
 */
export function formatCalendarDate(isoDate: string, month: 'short' | 'long' = 'short'): string {
  return new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', {
    month,
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Whole calendar days from `from` to `to` (both YYYY-MM-DD): negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY_MS);
}
