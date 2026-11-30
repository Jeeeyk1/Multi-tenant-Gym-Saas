-- Migration : 0061_workout_logging
-- Description: Exercise-by-exercise workout logging.
--              1. workout_routines: a member's saved workouts (e.g. "Push Day"), reusable on any workout day.
--                 Called routines in code so they aren't confused with the AI weekly plan (member_workout_plans).
--              2. workout_routine_exercises: the exercises in a routine, in order, with a default rest and sets.
--              3. workout_sessions.routine_id: the routine a session was started from, if any.
--              4. workout_sets: every logged set. A set is reps OR a duration (plank), with optional weight in kg.
--                 member_id is copied from the session so "last time you did this exercise" is one indexed query.
--              Exercises reference exercise_library, whose ids stay stable across re-seeds.
--              Account deletion removes routines and sets with the member's other workout data.
-- Applied by : db/scripts/apply-migrations.ts

-- 1. Routines ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS workout_routines (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id      UUID         NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
  member_id   UUID         NOT NULL REFERENCES gym_members (id) ON DELETE CASCADE,
  name        VARCHAR(80)  NOT NULL,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workout_routines_member ON workout_routines (member_id, updated_at DESC);

-- 2. Routine exercises ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS workout_routine_exercises (
  id            UUID      PRIMARY KEY DEFAULT gen_random_uuid(),
  routine_id    UUID      NOT NULL REFERENCES workout_routines (id) ON DELETE CASCADE,
  exercise_id   UUID      NOT NULL REFERENCES exercise_library (id),
  position      SMALLINT  NOT NULL,
  rest_seconds  SMALLINT  NOT NULL DEFAULT 90,
  target_sets   SMALLINT,

  CONSTRAINT workout_routine_exercises_position_check CHECK (position >= 0),
  CONSTRAINT workout_routine_exercises_rest_check CHECK (rest_seconds BETWEEN 0 AND 600),
  CONSTRAINT workout_routine_exercises_sets_check CHECK (target_sets BETWEEN 1 AND 20),
  CONSTRAINT workout_routine_exercises_position_unique UNIQUE (routine_id, position)
);

-- 3. Sessions started from a routine -------------------------------------------------------

ALTER TABLE workout_sessions
  ADD COLUMN IF NOT EXISTS routine_id UUID REFERENCES workout_routines (id) ON DELETE SET NULL;

-- 4. Sets ----------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS workout_sets (
  id                 UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id         UUID          NOT NULL REFERENCES workout_sessions (id) ON DELETE CASCADE,
  member_id          UUID          NOT NULL REFERENCES gym_members (id) ON DELETE CASCADE,
  exercise_id        UUID          NOT NULL REFERENCES exercise_library (id),
  -- Order of the exercise within the session, then of the set within the exercise.
  exercise_position  SMALLINT      NOT NULL,
  set_number         SMALLINT      NOT NULL,
  reps               SMALLINT,
  duration_seconds   INTEGER,
  weight_kg          NUMERIC(6, 2),
  created_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  CONSTRAINT workout_sets_reps_or_duration CHECK ((reps IS NULL) <> (duration_seconds IS NULL)),
  CONSTRAINT workout_sets_reps_check CHECK (reps BETWEEN 1 AND 1000),
  CONSTRAINT workout_sets_duration_check CHECK (duration_seconds BETWEEN 1 AND 36000),
  CONSTRAINT workout_sets_weight_check CHECK (weight_kg BETWEEN 0 AND 1000),
  CONSTRAINT workout_sets_order_unique UNIQUE (session_id, exercise_position, set_number)
);

-- "Last time you did this exercise": the member's sets for one exercise, newest session first.
CREATE INDEX IF NOT EXISTS idx_workout_sets_member_exercise ON workout_sets (member_id, exercise_id, created_at DESC);
