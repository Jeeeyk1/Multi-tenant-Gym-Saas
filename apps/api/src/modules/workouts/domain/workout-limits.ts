/** Bounds on what one member can store, so a buggy or hostile client can't grow these tables without limit. */
export const MAX_ROUTINES_PER_MEMBER = 50;
export const MAX_EXERCISES_PER_WORKOUT = 30;
export const MAX_SETS_PER_EXERCISE = 20;
/** Rest between sets when a routine exercise doesn't set one. */
export const DEFAULT_REST_SECONDS = 90;
