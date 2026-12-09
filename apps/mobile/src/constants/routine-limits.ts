// Field bounds from the routine DTO and workout-limits.ts in the API, used only to shape the builder's inputs
// (input length, stepper ranges, how many exercises the picker offers). The API enforces every rule, including
// how many workouts a member can save; the app shows its ROUTINE_LIMIT_REACHED message.
export const ROUTINE_LIMITS = {
  nameMaxLength: 80,
  maxExercises: 30,
  maxTargetSets: 20,
  maxRestSeconds: 600,
  defaultRestSeconds: 90,
} as const;

/** Rest choices offered in the builder and during a workout; 0 is "No rest". */
export const REST_PRESETS_SECONDS = [0, 30, 60, 90, 120, 180] as const;
