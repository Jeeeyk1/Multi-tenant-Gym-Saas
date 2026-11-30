/** Calendar date pattern used on the wire: YYYY-MM-DD. */
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Calendar month pattern used on the wire: YYYY-MM, years 1000–9999 (Postgres rejects year 0). */
export const ISO_MONTH_PATTERN = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;

/**
 * The calendar date (YYYY-MM-DD) that `instant` falls on in `timeZone`,
 * e.g. a gym's "today".
 */
export function localDate(instant: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}
