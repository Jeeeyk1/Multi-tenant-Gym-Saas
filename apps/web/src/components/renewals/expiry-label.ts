import type { StatusTone } from '@gym-saas/ui';
import { daysBetween } from '@/components/members/calendar-date';

/** "Ends in 3 days", "Ends today", "Expired yesterday"…, counted from the gym's today. */
export function expiryLabel(expiryDate: string, today: string): { text: string; tone: StatusTone } {
  const days = daysBetween(today, expiryDate);
  if (days > 1) return { text: `Ends in ${days} days`, tone: 'warning' };
  if (days === 1) return { text: 'Ends tomorrow', tone: 'warning' };
  if (days === 0) return { text: 'Ends today', tone: 'danger' };
  if (days === -1) return { text: 'Expired yesterday', tone: 'danger' };
  return { text: `Expired ${-days} days ago`, tone: 'danger' };
}
