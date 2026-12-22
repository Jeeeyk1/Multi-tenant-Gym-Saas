import { cn, formatCalendarDate } from '@/lib/utils';
import type { AiUsageView } from '@/types/api';

const WARN_AT_PCT = 80;

export type UsageState = 'ok' | 'warning' | 'paused' | 'unavailable';

export const isPaused = (state: UsageState) => state === 'paused' || state === 'unavailable';

/**
 * Paused when the gym's monthly allowance or this person's daily questions are used up.
 * Unavailable when the gym's plan doesn't include the assistant. Usage that couldn't be
 * loaded (null) doesn't block; a limit error from the API pauses the chat instead.
 */
export function usageState(usage: AiUsageView | null): UsageState {
  if (!usage) return 'ok';
  const a = usage.assistant;
  if (!a) return 'unavailable';
  if (a.pool.usedPct >= 100 || a.today.used >= a.today.limit) return 'paused';
  if (a.pool.usedPct >= WARN_AT_PCT || a.today.limit - a.today.used <= 3) return 'warning';
  return 'ok';
}

/** "1 question left today", "12 questions left today". */
function questionsLeft(left: number): string {
  return `${left} ${left === 1 ? 'question' : 'questions'} left today`;
}

/**
 * The limit staff will hit first, next to the input: today's questions, or this month's allowance once it is
 * past 80%. The bar shows the same limit as the text.
 */
export function UsageMeter({ usage }: { usage: AiUsageView | null }) {
  const state = usageState(usage);
  if (state === 'unavailable') {
    return (
      <p role="status" className="text-xs text-muted-foreground max-w-3xl mx-auto mb-2">
        The AI assistant isn&apos;t included in your gym&apos;s current plan.
      </p>
    );
  }
  const a = usage?.assistant;
  if (!a) return null;
  const showMonth = a.pool.usedPct >= WARN_AT_PCT;
  const todayLeft = Math.max(0, a.today.limit - a.today.used);
  const message =
    a.pool.usedPct >= 100
      ? `This month's AI allowance is used up. It resets on ${formatCalendarDate(a.pool.resetsOn)}.`
      : todayLeft === 0
        ? `You've used today's ${a.today.limit} questions. The assistant is available again tomorrow.`
        : showMonth
          ? `${a.pool.usedPct}% of this month's AI allowance used · Resets ${formatCalendarDate(a.pool.resetsOn)}`
          : questionsLeft(todayLeft);
  const meter = showMonth
    ? { label: 'AI allowance used this month', pct: a.pool.usedPct }
    : { label: 'Questions used today', pct: a.today.limit > 0 ? Math.round((a.today.used / a.today.limit) * 100) : 100 };

  return (
    <div
      role="status"
      className={cn(
        'flex items-center gap-3 text-xs max-w-3xl mx-auto mb-2',
        state === 'ok' && 'text-muted-foreground',
        state === 'warning' && 'text-warning',
        state === 'paused' && 'text-destructive',
      )}
    >
      <div
        className="h-1.5 w-24 shrink-0 rounded-pill bg-border overflow-hidden"
        role="meter"
        aria-label={meter.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={meter.pct}
      >
        <div
          className={cn('h-full', state === 'paused' ? 'bg-destructive' : state === 'warning' ? 'bg-warning-solid' : 'bg-primary')}
          style={{ width: `${Math.min(100, meter.pct)}%` }}
        />
      </div>
      <span>{message}</span>
    </div>
  );
}
