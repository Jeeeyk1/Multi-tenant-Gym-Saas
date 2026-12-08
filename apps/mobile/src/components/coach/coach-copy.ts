import { AiCoachErrorCode } from '../../constants/enums';

/** Mirrors the API's 1,000-character limit, for the counter and maxLength only. */
export const COACH_MESSAGE_MAX_LENGTH = 1000;
/** Shown as a warning once this few messages are left this month. */
export const COACH_LOW_ALLOWANCE = 10;

/** Errors that mean "no more messages until the allowance resets", so the composer pauses. */
const LIMIT_CODES: readonly string[] = [AiCoachErrorCode.MEMBER_AI_LIMIT_REACHED, AiCoachErrorCode.GYM_AI_ALLOWANCE_EXCEEDED];

export function isCoachLimitError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return Boolean(code && LIMIT_CODES.includes(code));
}

export function formatResetDay(resetsAt: string | undefined): string | null {
  if (!resetsAt) return null;
  return new Date(resetsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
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
