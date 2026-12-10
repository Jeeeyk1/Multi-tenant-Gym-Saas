// Field bounds from the API's session DTO (apps/api/src/modules/workouts/presentation/dto/log-workout-session.dto.ts),
// used only to shape inputs and the request. The API enforces them.
export const WORKOUT_LIMITS = {
  maxExercises: 30,
  maxSetsPerExercise: 20,
  maxReps: 1000,
  maxDurationSeconds: 36_000,
  maxWeightKg: 1000,
  maxDurationMinutes: 480,
} as const;

// Bounds from the API's SubmitPrDto (apps/api/src/modules/leaderboard/presentation/dto/submit-pr.dto.ts), checked
// before the photo uploads so a bad number doesn't cost an upload. The API enforces them.
export const PR_LIMITS = {
  minWeightKg: 1,
  maxWeightKg: 999,
  minReps: 1,
  maxReps: 60,
} as const;

/** Sets a new exercise starts with when nothing says otherwise (no target sets in the routine or plan). */
export const DEFAULT_SET_COUNT = 3;

/** A workout untouched for this long is treated as forgotten when the app next opens. */
export const STALE_WORKOUT_HOURS = 4;

/** Close to the API's 480-minute cap, a workout is treated as forgotten too. */
export const STALE_WORKOUT_MAX_HOURS = 7.5;

/** Session type sent for a set-by-set workout. One of the timer flow's workout types. */
export const STRENGTH_WORKOUT_TYPE = 'Strength';
