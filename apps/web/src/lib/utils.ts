export { cn } from '@gym-saas/ui/cn';

/** The API refuses a longer list search (members and check-in history query DTOs). */
export const SEARCH_MAX_LENGTH = 100;

export function decodeJwt(token: string): Record<string, unknown> {
  const segment = token.split('.')[1];
  if (!segment) return {};
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  try {
    // Works in both Node (Buffer) and Edge (atob)
    const json =
      typeof Buffer !== 'undefined'
        ? Buffer.from(base64, 'base64').toString('utf-8')
        : atob(base64);
    return JSON.parse(json);
  } catch {
    return {};
  }
}

export function isStaffToken(payload: Record<string, unknown>): boolean {
  const roles = (payload.roles as string[]) ?? [];
  return !roles.every((r) => r === 'MEMBER');
}

/*
 * One way to show dates and times across the portal: "Nov 26, 2027", "4:42 PM", "1 h 5 min". Lists leave out the
 * year for dates in the current year ("Nov 26").
 */

/** "Nov 26, 2027". */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function sameYear(date: Date): boolean {
  return date.getFullYear() === new Date().getFullYear();
}

/** For lists: "Nov 26" this year, "Nov 26, 2027" otherwise. */
export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: sameYear(date) ? undefined : 'numeric' });
}

/**
 * A calendar date the API sends as YYYY-MM-DD (an expiry, a gym-local day). Read as UTC so it isn't shifted a day
 * by the browser's timezone. Leaves out the current year, like `formatShortDate`.
 */
export function formatCalendarDate(day: string): string {
  const date = new Date(`${day.slice(0, 10)}T00:00:00Z`);
  const year = date.getUTCFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year, timeZone: 'UTC' });
}

/** "4:42 PM". */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** For lists: "Nov 26, 4:42 PM" this year, "Nov 26, 2027, 4:42 PM" otherwise. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: sameYear(date) ? undefined : 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** "Under 1 min", "15 min", "2 h", "1 h 5 min". */
export function formatDuration(minutes: number): string {
  if (minutes < 1) return 'Under 1 min';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/**
 * Peso amount with thousands separators and two decimals, e.g. ₱1,500.00. Takes a string too: the API sends
 * Decimal columns (prices, amounts paid) as strings.
 */
export function formatPeso(amount: number | string): string {
  return `₱${Number(amount).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Turns an API enum value into a sentence-case label, e.g. PENDING_PAYMENT → "Pending payment". */
export function enumLabel(value: string): string {
  const text = value.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
