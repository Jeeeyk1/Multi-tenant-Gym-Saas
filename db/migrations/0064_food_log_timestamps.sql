-- Migration : 0064_food_log_timestamps
-- Description: created_at and updated_at on member_food_logs, now that meals can be added to earlier days and edited.
--              logged_at stays "when the meal counts as eaten" (midday for a backdated meal); created_at is when it
--              was entered, which also orders meals with the same logged_at; updated_at is the last edit.
--              Existing rows get the migration time for both.
-- Applied by : db/scripts/apply-migrations.ts

ALTER TABLE member_food_logs
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
