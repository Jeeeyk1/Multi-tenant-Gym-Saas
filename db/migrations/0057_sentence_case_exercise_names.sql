-- Migration : 0057_sentence_case_exercise_names
-- Description: UI text uses sentence case. The global exercise library (seed 006) used title case
--              ("Barbell Curl"); rename it to sentence case ("Barbell curl"). "Romanian" keeps its capital.
--              Only global exercises (gym_id IS NULL) change; exercises a gym created are its own data.
--              No stored badge copies the exercise name: ladder badge names are built from it when shown.
-- Applied by : db/scripts/apply-migrations.ts

UPDATE exercises e
SET name = r.new_name
FROM (VALUES
  ('Bench Press', 'Bench press'),
  ('Incline Bench Press', 'Incline bench press'),
  ('Dumbbell Bench Press', 'Dumbbell bench press'),
  ('Conventional Deadlift', 'Conventional deadlift'),
  ('Sumo Deadlift', 'Sumo deadlift'),
  ('Barbell Row', 'Barbell row'),
  ('Weighted Pull-up', 'Weighted pull-up'),
  ('Lat Pulldown', 'Lat pulldown'),
  ('Back Squat', 'Back squat'),
  ('Front Squat', 'Front squat'),
  ('Leg Press', 'Leg press'),
  ('Romanian Deadlift', 'Romanian deadlift'),
  ('Leg Curl', 'Leg curl'),
  ('Leg Extension', 'Leg extension'),
  ('Overhead Press', 'Overhead press'),
  ('Seated Dumbbell Press', 'Seated dumbbell press'),
  ('Barbell Curl', 'Barbell curl'),
  ('Tricep Pushdown', 'Tricep pushdown')
) AS r(old_name, new_name)
WHERE e.gym_id IS NULL
  AND e.name = r.old_name;
