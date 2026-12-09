import { NutritionDayStatus } from '../constants/enums';
import { spokenMinutes } from './session-dates';
import type { NutritionCalendarDay, WorkoutCalendarDay } from '../types';

/** How a calendar day is drawn. Each has a label too, so colour is never the only signal. */
export type DayTone = 'good' | 'almost' | 'off' | 'neutral' | 'active';

export interface DayMark {
  tone: DayTone;
  /** A small marker under the number: a neutral day, or a workout day where an exercise beat last time. */
  marker?: 'dot' | 'improved';
  /** Read after the date by screen readers, e.g. "on target". */
  label: string;
}

const NUTRITION_MARKS: Record<NutritionDayStatus, DayMark> = {
  [NutritionDayStatus.ON_TARGET]: { tone: 'good', label: 'on target' },
  [NutritionDayStatus.ALMOST]: { tone: 'almost', label: 'almost on target' },
  [NutritionDayStatus.OFF_TARGET]: { tone: 'off', label: 'off target' },
  [NutritionDayStatus.NO_TARGET]: { tone: 'neutral', marker: 'dot', label: 'meals logged, no plan that day' },
  [NutritionDayStatus.INCOMPLETE]: { tone: 'neutral', marker: 'dot', label: 'meals logged without calories' },
};

export function nutritionMarks(days: NutritionCalendarDay[]): Map<string, DayMark> {
  return new Map(days.map((d) => [d.date, NUTRITION_MARKS[d.status]]));
}

export function workoutMarks(days: WorkoutCalendarDay[]): Map<string, DayMark> {
  return new Map(
    days.map((d) => {
      const sessions = `${d.sessions} ${d.sessions === 1 ? 'workout' : 'workouts'}, ${spokenMinutes(d.minutes)}`;
      return [
        d.date,
        d.improvedExercises > 0
          ? { tone: 'active', marker: 'improved', label: `${sessions}, beat last time` }
          : { tone: 'active', label: sessions },
      ];
    }),
  );
}

/** "On target 12 of 18 logged days": every day with meals counts as logged, judged or not. */
export function nutritionSummary(days: NutritionCalendarDay[]): { logged: number; onTarget: number } {
  return { logged: days.length, onTarget: days.filter((d) => d.status === NutritionDayStatus.ON_TARGET).length };
}

export function workoutSummary(days: WorkoutCalendarDay[]): { sessions: number; minutes: number } {
  return {
    sessions: days.reduce((n, d) => n + d.sessions, 0),
    minutes: days.reduce((n, d) => n + d.minutes, 0),
  };
}
