/**
 * Calendar dates (YYYY-MM-DD) and months (YYYY-MM) as the API sends them: already in the gym's timezone. They're
 * handled as UTC dates only, never through the device's timezone, so a day never shifts.
 */

const MS_PER_DAY = 86_400_000;
const DAYS_PER_WEEK = 7;

function parse(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d ?? 1));
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function shiftDate(date: string, days: number): string {
  return iso(new Date(parse(date).getTime() + days * MS_PER_DAY));
}

/** "Today", "Yesterday", or "Mon, Nov 30". */
export function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === shiftDate(today, -1)) return 'Yesterday';
  return parse(date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** "December 3", for screen readers. */
export function spokenDate(date: string): string {
  return parse(date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

/** A real date as YYYY-MM-DD: "2026-02-30" fails because it reads back as another day. */
export function isIsoDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && iso(parse(value)) === value);
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function shiftMonth(month: string, months: number): string {
  const [y, m] = month.split('-').map(Number);
  return iso(new Date(Date.UTC(y, m - 1 + months, 1))).slice(0, 7);
}

/** "December 2026" */
export function monthLabel(month: string): string {
  return parse(`${month}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10));
}

/**
 * The month as weeks of seven days, Monday first. Days outside the month are null, so the first and last weeks
 * line up under the right weekday.
 */
export function monthWeeks(month: string): (string | null)[][] {
  const first = parse(`${month}-01`);
  const daysInMonth = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const leading = (first.getUTCDay() + 6) % DAYS_PER_WEEK; // Monday = 0
  const cells: (string | null)[] = [
    ...Array.from({ length: leading }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`),
  ];
  while (cells.length % DAYS_PER_WEEK !== 0) cells.push(null);
  return Array.from({ length: cells.length / DAYS_PER_WEEK }, (_, w) => cells.slice(w * DAYS_PER_WEEK, (w + 1) * DAYS_PER_WEEK));
}

/** The Monday-to-Sunday week that holds `date`. */
export function weekOf(date: string): string[] {
  const monday = shiftDate(date, -((parse(date).getUTCDay() + 6) % DAYS_PER_WEEK));
  return Array.from({ length: DAYS_PER_WEEK }, (_, i) => shiftDate(monday, i));
}

/** "Monday", for screen readers. */
export function spokenWeekday(date: string): string {
  return parse(date).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
}

export const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** The Monday of a monthWeeks row (nulls outside the month), from the first day in the row. */
export function weekMonday(week: (string | null)[]): string | null {
  const index = week.findIndex((d) => d !== null);
  const first = index === -1 ? null : week[index];
  return first ? shiftDate(first, -index) : null;
}
