-- Migration : 0072_notification_tokens_gym
-- Description: A push token now records the gym it was registered at (POST /gyms/:gymId/members/me/device-token),
--              so a gym's notifications go only to devices signed in to that gym. Rows registered before this
--              migration keep gym_id NULL and still receive every gym's notifications for that person until the
--              app registers the token again (it does at every sign-in).
-- Applied by : db/scripts/apply-migrations.ts

ALTER TABLE notification_tokens
  ADD COLUMN IF NOT EXISTS gym_id UUID NULL REFERENCES gyms(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_notification_tokens_gym_id ON notification_tokens(gym_id);
