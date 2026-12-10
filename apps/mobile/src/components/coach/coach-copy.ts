import { MemberAiErrorCode } from '../../constants/enums';
import { formatResetDay, memberAiErrorMessage } from '../../lib/member-ai-errors';

/** Mirrors the API's 1,000-character limit, for the counter and maxLength only. */
export const COACH_MESSAGE_MAX_LENGTH = 1000;
/** Shown as a warning once this few messages are left this month. */
export const COACH_LOW_ALLOWANCE = 10;

/** Errors that mean "no more messages for now" (limit, gym pool, membership not active), so the composer pauses. */
const PAUSE_CODES: readonly string[] = [
  MemberAiErrorCode.MEMBER_AI_LIMIT_REACHED,
  MemberAiErrorCode.GYM_AI_ALLOWANCE_EXCEEDED,
  MemberAiErrorCode.MEMBERSHIP_NOT_ACTIVE,
];

export function isCoachLimitError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return Boolean(code && PAUSE_CODES.includes(code));
}

/** The reset time a limit error carries (`details.resetsAt`), if any. */
export function limitResetsAt(err: unknown): string | undefined {
  const resetsAt = (err as { details?: { resetsAt?: unknown } } | null)?.details?.resetsAt;
  return typeof resetsAt === 'string' ? resetsAt : undefined;
}

/** What the failed bubble says when a message couldn't be sent. */
export function coachErrorMessage(err: unknown): string {
  if ((err as { code?: string } | null)?.code === MemberAiErrorCode.MEMBER_AI_LIMIT_REACHED) {
    return allowanceLine(0, limitResetsAt(err)) ?? "You've used this month's coach messages.";
  }
  return memberAiErrorMessage(err, "The coach couldn't answer. Please try again.");
}

/** The allowance line above the composer and on the chat list; null when there's nothing to say yet. */
export function allowanceLine(remaining: number | undefined, resetsAt: string | undefined): string | null {
  if (remaining === undefined) return null;
  const reset = formatResetDay(resetsAt);
  if (remaining === 0) return `You've used this month's coach messages.${reset ? ` They reset on ${reset}.` : ''}`;
  return `${remaining} ${remaining === 1 ? 'message' : 'messages'} left this month`;
}

/** "Today", "Yesterday", or a short date, for the chat list. */
export function chatDayLabel(iso: string, now = new Date()): string {
  const day = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOf(now) - startOf(day)) / 86_400_000);
  if (diffDays === 0) return day.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  if (diffDays === 1) return 'Yesterday';
  return day.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(day.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  });
}

export const COACH_SUGGESTIONS = [
  'What should I eat after training?',
  'How do I break through a plateau?',
  'Am I on track with my goal this week?',
  'Give me a 20-minute workout for today',
];
