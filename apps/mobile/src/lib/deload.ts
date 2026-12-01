import { DeloadErrorCode, DeloadWeekChoice } from '../constants/enums';
import { formatApiError } from './format-error';
import { shiftDate, spokenDate } from './calendar-dates';
import type { DeloadWeeks } from '../types';

/**
 * Mirrors DELOAD_WINDOW_WEEKS in apps/api/src/modules/workouts/domain/deload-weeks.ts, for the copy only ("one
 * every 4 weeks", when the next one is possible). The API decides what can be marked (canMarkCurrent/Previous).
 */
export const DELOAD_WINDOW_WEEKS = 4;
const DAYS_PER_WEEK = 7;

export const DELOAD_EXPLAINER = `A lighter week that pauses your overload streak. One every ${DELOAD_WINDOW_WEEKS} weeks.`;

export interface DeloadAction {
  choice: DeloadWeekChoice;
  label: string;
}

/** What the Train card shows for the member's deload weeks. */
export type DeloadCard =
  | { kind: 'thisWeek'; title: string; detail: string }
  | { kind: 'available'; title: string; detail: string; actions: DeloadAction[] }
  | { kind: 'unavailable'; title: string; detail: string };

export function deloadCard(view: DeloadWeeks): DeloadCard {
  if (view.weeks.includes(view.currentWeek)) {
    return { kind: 'thisWeek', title: 'This week is a deload week', detail: 'Your overload streak is paused this week.' };
  }
  const actions: DeloadAction[] = [
    ...(view.canMarkCurrent ? [{ choice: DeloadWeekChoice.CURRENT, label: 'Mark this week as deload' }] : []),
    ...(view.canMarkPrevious ? [{ choice: DeloadWeekChoice.PREVIOUS, label: 'Mark last week as deload' }] : []),
  ];
  if (actions.length > 0) return { kind: 'available', title: 'Deload week', detail: DELOAD_EXPLAINER, actions };

  const latest = [...view.weeks].sort().pop();
  const next = latest ? shiftDate(latest, DELOAD_WINDOW_WEEKS * DAYS_PER_WEEK) : null;
  const lastWeek = view.weeks.includes(view.previousWeek);
  return {
    kind: 'unavailable',
    title: lastWeek ? 'Last week was a deload week' : 'Deload week',
    detail: next ? `Next deload available from ${spokenDate(next)}` : DELOAD_EXPLAINER,
  };
}

/** The Monday of a calendar row (Mon–Sun, nulls outside the month): from the first day in the row. */
export function weekMonday(week: (string | null)[]): string | null {
  const index = week.findIndex((d) => d !== null);
  return index === -1 ? null : shiftDate(week[index]!, -index);
}

/** What to tell the member when marking or unmarking fails. */
export function deloadErrorMessage(err: unknown, fallback: string): string {
  switch ((err as { code?: string } | null)?.code) {
    case DeloadErrorCode.DELOAD_LIMIT_REACHED:
      return `You can take one deload week every ${DELOAD_WINDOW_WEEKS} weeks.`;
    case DeloadErrorCode.DELOAD_WEEK_NOT_FOUND:
      return "This week isn't a deload week any more.";
    default:
      return formatApiError(err, fallback);
  }
}
