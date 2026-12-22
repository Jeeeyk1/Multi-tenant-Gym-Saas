/**
 * Opening hours travel as "HH:MM" (24-hour, the gym's local time) and are stored in `time` columns, which
 * Prisma reads and writes as a Date on 1970-01-01 UTC.
 */
export const SCHEDULE_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "HH:MM" → the Date Prisma stores in a `time` column. */
export function scheduleTimeToDate(time: string): Date {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(Date.UTC(1970, 0, 1, hours, minutes));
}

/** A `time` column's Date → "HH:MM"; null stays null. */
export function scheduleTimeFromDate(value: Date | null): string | null {
  return value ? value.toISOString().slice(11, 16) : null;
}

/** Minutes after midnight of an "HH:MM" time, for comparing an opening and a closing time. */
export function scheduleTimeMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}
