-- Migration : 0060_exercise_library_common
-- Description: Mark the exercises most gym-goers know (db/seeds/data/common-exercises.json) and give them a detailed
--              muscle group for the muscle-map clip, e.g. side lateral raise → side_delts instead of "shoulders".
--              is_common exercises are listed first to the AI and, later, in the exercise picker.
--              muscle_group is null for common exercises without a clip (cardio machines) and for every
--              other exercise; the API then maps primary_muscles instead. Filled by pnpm seed:exercises.
-- Applied by : db/scripts/apply-migrations.ts

ALTER TABLE exercise_library
  ADD COLUMN IF NOT EXISTS is_common     BOOLEAN      NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS muscle_group  VARCHAR(30);

ALTER TABLE exercise_library
  DROP CONSTRAINT IF EXISTS exercise_library_muscle_group_check,
  ADD CONSTRAINT exercise_library_muscle_group_check CHECK (muscle_group IN (
    'chest', 'upper_chest', 'shoulders', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps',
    'forearms', 'abdominals', 'obliques', 'lats', 'traps', 'middle_back', 'lower_back', 'glutes', 'abductors',
    'adductors', 'quadriceps', 'hamstrings', 'calves'
  ));
