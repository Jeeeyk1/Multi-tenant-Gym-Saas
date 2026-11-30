-- Migration : 0063_workout_exercise_results
-- Description: Progressive overload results. When a session is saved, the API compares each exercise with the
--              member's previous session of that exercise and stores one row per exercise: BASELINE (first time),
--              IMPROVED or NOT_IMPROVED, what was compared, and the before/after values. History shows these, and
--              the overload badges count IMPROVED rows per muscle group per week, so the rule runs once, on save.
--              muscle_group is the clip key at save time (e.g. side_delts), so later re-mapping doesn't rewrite
--              past weeks. performed_at is the session's start, so a workout saved late (offline retry) still
--              counts in the week it was done. exercise_position is where the exercise first appears in the
--              session, to return results in workout order. Values are NUMERIC(14,2): a session can hold
--              30 x 20 sets of up to 1000 reps x 1000 kg.
-- Applied by : db/scripts/apply-migrations.ts

CREATE TABLE IF NOT EXISTS workout_exercise_results (
  id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      UUID          NOT NULL REFERENCES workout_sessions (id) ON DELETE CASCADE,
  member_id       UUID          NOT NULL REFERENCES gym_members (id) ON DELETE CASCADE,
  exercise_id     UUID          NOT NULL REFERENCES exercise_library (id),
  exercise_position SMALLINT    NOT NULL,
  muscle_group    VARCHAR(30),
  result          VARCHAR(20)   NOT NULL,
  kind            VARCHAR(20),
  previous_value  NUMERIC(14, 2),
  current_value   NUMERIC(14, 2),
  performed_at    TIMESTAMPTZ   NOT NULL,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  CONSTRAINT workout_exercise_results_result_check CHECK (result IN ('BASELINE', 'IMPROVED', 'NOT_IMPROVED')),
  CONSTRAINT workout_exercise_results_kind_check CHECK (kind IN ('WEIGHT', 'VOLUME', 'REPS', 'DURATION')),
  CONSTRAINT workout_exercise_results_once UNIQUE (session_id, exercise_id)
);

-- Overload badges: a member's results by week (of performed_at) and muscle group.
CREATE INDEX IF NOT EXISTS idx_workout_exercise_results_member ON workout_exercise_results (member_id, performed_at DESC);
