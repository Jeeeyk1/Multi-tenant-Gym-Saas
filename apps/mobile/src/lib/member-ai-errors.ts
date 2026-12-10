import { MemberAiErrorCode } from '../constants/enums';
import { formatApiError } from './format-error';

type ErrorLike = { code?: string; details?: { resetsAt?: unknown } } | null | undefined;

/** "Jan 1" from an ISO instant, in the device's time; null when missing or unreadable. */
export function formatResetDay(resetsAt: unknown): string | null {
  if (typeof resetsAt !== 'string') return null;
  const date = new Date(resetsAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/** The membership isn't active (e.g. expired), so the API refuses every member AI feature. */
export function isMembershipInactiveError(err: unknown): boolean {
  return (err as ErrorLike)?.code === MemberAiErrorCode.MEMBERSHIP_NOT_ACTIVE;
}

export const MEMBERSHIP_INACTIVE_AI_MESSAGE =
  'Your membership has expired, so AI features are paused. Renew it at your gym to use them again.';

/**
 * Plain copy for the errors every member AI feature can return (membership, monthly limit, gym pool),
 * with the reset day written by the app; anything else falls back to formatApiError.
 */
export function memberAiErrorMessage(err: unknown, fallback: string): string {
  const e = err as ErrorLike;
  const reset = formatResetDay(e?.details?.resetsAt);
  switch (e?.code) {
    case MemberAiErrorCode.MEMBERSHIP_NOT_ACTIVE:
      return MEMBERSHIP_INACTIVE_AI_MESSAGE;
    case MemberAiErrorCode.MEMBER_AI_LIMIT_REACHED:
      return `You've used this month's limit for this.${reset ? ` It resets on ${reset}.` : ''}`;
    case MemberAiErrorCode.GYM_AI_ALLOWANCE_EXCEEDED:
      return `Your gym's AI features are paused for now.${reset ? ` They come back on ${reset}.` : ''}`;
    default:
      return formatApiError(err, fallback);
  }
}
