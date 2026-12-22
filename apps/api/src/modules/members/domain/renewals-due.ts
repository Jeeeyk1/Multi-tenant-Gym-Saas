import { RenewalDueRange } from '../../../common/enums';
import { addDays } from '../../../common/time/local-date';

/** How far ahead the due list looks by default. */
export const DUE_AHEAD_DAYS = 14;
/** How long an expired membership stays on the due list. After that it's a lapsed member, not a renewal. */
export const DUE_LAPSED_DAYS = 30;

const AHEAD_DAYS: Partial<Record<RenewalDueRange, number>> = {
  [RenewalDueRange.ALL]: DUE_AHEAD_DAYS,
  [RenewalDueRange.NEXT_7_DAYS]: 7,
  [RenewalDueRange.NEXT_14_DAYS]: DUE_AHEAD_DAYS,
};

/** Inclusive YYYY-MM-DD bounds. */
export interface DateWindow {
  from: string;
  to: string;
}

export interface DueWindows {
  /** Active memberships ending in this window, today included. */
  expiring?: DateWindow;
  /** Memberships whose expiry fell in this window, before today. */
  expired?: DateWindow;
}

/**
 * The expiry-date windows a range covers, from the gym's local `today`. "Next 7 days" is the same window as the
 * dashboard's "Expiring in 7 days" count (GET members/expiring).
 */
export function dueWindows(range: RenewalDueRange, today: string): DueWindows {
  const ahead = AHEAD_DAYS[range];
  const withExpired = range === RenewalDueRange.ALL || range === RenewalDueRange.EXPIRED;
  return {
    ...(ahead && { expiring: { from: today, to: addDays(today, ahead - 1) } }),
    ...(withExpired && { expired: { from: addDays(today, -DUE_LAPSED_DAYS), to: addDays(today, -1) } }),
  };
}
