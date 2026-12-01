import { DeloadErrorCode } from '../constants/enums';
import { spokenDate } from './calendar-dates';
import { formatApiError } from './format-error';
import type { DeloadWeeks } from '../types';

export function deloadExplainer(windowWeeks: number): string {
  return `A lighter week that pauses your overload streak. One every ${windowWeeks} weeks.`;
}

export interface DeloadAction {
  /** The Monday to mark: the view's currentWeek or previousWeek. */
  weekStart: string;
  label: string;
}

/** What the Train card shows. Everything comes from the API's view (what can be marked, the next date, the window). */
export type DeloadCard =
  | { kind: 'thisWeek'; weekStart: string; title: string; detail: string }
  | { kind: 'available'; title: string; detail: string; actions: DeloadAction[] }
  | { kind: 'unavailable'; title: string; detail: string };

export function deloadCard(view: DeloadWeeks): DeloadCard {
  if (view.weeks.includes(view.currentWeek)) {
    return {
      kind: 'thisWeek',
      weekStart: view.currentWeek,
      title: 'This week is a deload week',
      detail: 'Your overload streak is paused this week.',
    };
  }
  const actions: DeloadAction[] = [
    ...(view.canMarkCurrent ? [{ weekStart: view.currentWeek, label: 'Mark this week as deload' }] : []),
    ...(view.canMarkPrevious ? [{ weekStart: view.previousWeek, label: 'Mark last week as deload' }] : []),
  ];
  if (actions.length > 0) {
    return { kind: 'available', title: 'Deload week', detail: deloadExplainer(view.windowWeeks), actions };
  }
  return {
    kind: 'unavailable',
    title: view.weeks.includes(view.previousWeek) ? 'Last week was a deload week' : 'Deload week',
    detail: view.nextAvailableWeek
      ? `Next deload available from ${spokenDate(view.nextAvailableWeek)}`
      : deloadExplainer(view.windowWeeks),
  };
}

/** What to tell the member when marking or unmarking fails. */
export function deloadErrorMessage(err: unknown, fallback: string): string {
  switch ((err as { code?: string } | null)?.code) {
    case DeloadErrorCode.DELOAD_LIMIT_REACHED:
      // The API's message says the window ("You can take one deload week every 4 weeks").
      return formatApiError(err, 'You can only take one deload week in a while.');
    case DeloadErrorCode.DELOAD_WEEK_NOT_FOUND:
      return "That week isn't a deload week any more.";
    case DeloadErrorCode.DELOAD_WEEK_NOT_ALLOWED:
      return "That week can't be changed any more. Here's where things stand now.";
    default:
      return formatApiError(err, fallback);
  }
}
