export { cn } from '@gym-saas/ui/cn';

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

export function formatNumber(n: number) {
  return new Intl.NumberFormat('en-US').format(n);
}

/** Turns an API enum value into a sentence-case label, e.g. PENDING_PAYMENT → "Pending payment". */
export function enumLabel(value: string): string {
  const text = value.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The API refuses a longer list search (AdminPageQueryDto). */
export const SEARCH_MAX_LENGTH = 100;

/** The page number in ?page=, or 1 when it is missing, not a whole number or below 1. */
export function pageFromParam(value: string | undefined): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 ? page : 1;
}
