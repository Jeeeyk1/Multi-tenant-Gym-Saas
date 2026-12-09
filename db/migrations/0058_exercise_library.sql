-- Migration : 0058_exercise_library
-- Description: The exercise library: one list of exercises for AI workout plans and, later, custom workout plans
--              and set logging. Loaded from free-exercise-db (public domain) by db/seeds/seed-exercises.ts.
--              Replaces exercise_media (see 0059). The leaderboard's `exercises` table stays separate: staff
--              pick a few main lifts there.
-- Applied by : db/scripts/apply-migrations.ts

CREATE TABLE IF NOT EXISTS exercise_library (
  id                 UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  -- free-exercise-db id, e.g. "Barbell_Bench_Press_-_Medium_Grip". Re-seeding matches on it.
  source_id          VARCHAR(100)  NOT NULL UNIQUE,
  name               VARCHAR(150)  NOT NULL,
  -- Lowercased, trimmed name, for lookups by the name an AI plan stored.
  normalized_name    VARCHAR(150)  NOT NULL UNIQUE,
  category           VARCHAR(30)   NOT NULL,
  level              VARCHAR(20)   NOT NULL,
  equipment          VARCHAR(30),
  force              VARCHAR(10),
  mechanic           VARCHAR(20),
  -- Dataset muscle names, e.g. {"middle back"}. The API maps the first one to a muscle-map clip.
  primary_muscles    TEXT[]        NOT NULL,
  secondary_muscles  TEXT[]        NOT NULL DEFAULT '{}',
  instructions       TEXT[]        NOT NULL DEFAULT '{}',
  -- Paths inside the dataset's exercises/ folder, e.g. {"Barbell_Bench_Press_-_Medium_Grip/0.jpg", …}.
  image_paths        TEXT[]        NOT NULL DEFAULT '{}',
  created_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  CONSTRAINT exercise_library_category_check CHECK (category IN (
    'STRENGTH', 'STRETCHING', 'PLYOMETRICS', 'POWERLIFTING', 'OLYMPIC_WEIGHTLIFTING', 'STRONGMAN', 'CARDIO'
  )),
  CONSTRAINT exercise_library_level_check CHECK (level IN ('BEGINNER', 'INTERMEDIATE', 'EXPERT'))
);
