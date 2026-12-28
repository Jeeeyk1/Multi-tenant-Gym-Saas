/** Bounds on what one member can store, so a buggy or hostile client can't grow these tables without limit. */
export const MAX_ROUTINES_PER_MEMBER = 50;
export const MAX_EXERCISES_PER_WORKOUT = 30;
export const MAX_SETS_PER_EXERCISE = 20;
/** Rest between sets when a routine exercise doesn't set one. */
export const DEFAULT_REST_SECONDS = 90;

/** How far back a workout can be saved (a session saved late, e.g. after being offline). */
export const MAX_WORKOUT_AGE_DAYS = 30;
/** A phone clock a little ahead of the server's is not a workout in the future. */
export const WORKOUT_CLOCK_SKEW_MS = 5 * 60 * 1000;
/** Workouts one member can save per hour and per day. Far above real use; stops badge and streak farming. */
export const WORKOUTS_PER_HOUR = 10;
export const WORKOUTS_PER_DAY = 30;

export type WorkoutTimeProblem = 'WORKOUT_IN_FUTURE' | 'WORKOUT_TOO_OLD';

/** Why a workout's times can't be saved, or null when they can. */
export function workoutTimeProblem(startedAt: Date, endedAt: Date, now: Date): WorkoutTimeProblem | null {
  if (endedAt.getTime() > now.getTime() + WORKOUT_CLOCK_SKEW_MS) return 'WORKOUT_IN_FUTURE';
  if (startedAt.getTime() < now.getTime() - MAX_WORKOUT_AGE_DAYS * 24 * 60 * 60 * 1000) return 'WORKOUT_TOO_OLD';
  return null;
}
