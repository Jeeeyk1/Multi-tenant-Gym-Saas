// Mirrors the API's bounds (apps/api/src/modules/workouts/domain/workout-limits.ts and the routine DTO) so the
// builder can guide the member before saving. The API still enforces them.
export const ROUTINE_LIMITS = {
  maxRoutines: 50,
  nameMaxLength: 80,
  maxExercises: 30,
  maxTargetSets: 20,
  maxRestSeconds: 600,
  defaultRestSeconds: 90,
} as const;
