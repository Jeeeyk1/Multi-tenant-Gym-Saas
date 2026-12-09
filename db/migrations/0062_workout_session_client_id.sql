-- Migration : 0062_workout_session_client_id
-- Description: Makes saving a workout safe to retry. The app gives each workout a random id when it starts and
--              sends it with the save; if the response is lost on a bad gym connection and the app retries, the
--              API returns the session it already saved instead of creating a duplicate.
--              Null for timer-only sessions from older app versions, which don't send one.
-- Applied by : db/scripts/apply-migrations.ts

ALTER TABLE workout_sessions ADD COLUMN IF NOT EXISTS client_session_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS uq_workout_sessions_member_client_id
  ON workout_sessions (member_id, client_session_id)
  WHERE client_session_id IS NOT NULL;
