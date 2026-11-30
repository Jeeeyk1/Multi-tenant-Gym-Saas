/** How an exercise in a session compares with the member's previous session of the same exercise. */
export enum OverloadResult {
  /** First time the member logged this exercise: nothing to compare, this session sets the baseline. */
  BASELINE     = 'BASELINE',
  IMPROVED     = 'IMPROVED',
  NOT_IMPROVED = 'NOT_IMPROVED',
}

/** What improved, and the unit of the previous/current values stored with the result. */
export enum OverloadKind {
  /** Heaviest weight went up with at least as many reps (kg). */
  WEIGHT   = 'WEIGHT',
  /** Total weight × reps went up (kg). */
  VOLUME   = 'VOLUME',
  /** Bodyweight exercise: total reps went up. */
  REPS     = 'REPS',
  /** Timed exercise: total seconds went up. */
  DURATION = 'DURATION',
}
