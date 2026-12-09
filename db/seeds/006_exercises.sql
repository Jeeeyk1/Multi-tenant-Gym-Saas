-- Seed: 006_exercises
-- Description: Global exercise library for leaderboards
-- Idempotent: uses INSERT ... ON CONFLICT DO NOTHING

INSERT INTO exercises (name, category, gym_id) VALUES
  -- Chest
  ('Bench press',           'CHEST',     NULL),
  ('Incline bench press',   'CHEST',     NULL),
  ('Dumbbell bench press',  'CHEST',     NULL),

  -- Back
  ('Conventional deadlift', 'BACK',      NULL),
  ('Sumo deadlift',         'BACK',      NULL),
  ('Barbell row',           'BACK',      NULL),
  ('Weighted pull-up',      'BACK',      NULL),
  ('Lat pulldown',          'BACK',      NULL),

  -- Legs
  ('Back squat',            'LEGS',      NULL),
  ('Front squat',           'LEGS',      NULL),
  ('Leg press',             'LEGS',      NULL),
  ('Romanian deadlift',     'LEGS',      NULL),
  ('Leg curl',              'LEGS',      NULL),
  ('Leg extension',         'LEGS',      NULL),

  -- Shoulders
  ('Overhead press',        'SHOULDERS', NULL),
  ('Seated dumbbell press', 'SHOULDERS', NULL),

  -- Arms
  ('Barbell curl',          'ARMS',      NULL),
  ('Tricep pushdown',       'ARMS',      NULL)

ON CONFLICT (name, gym_id) DO NOTHING;
