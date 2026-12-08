-- Migration : 0069_chat_channels
-- Description: Community chat channels. Each gym keeps its default community conversation ("General", everyone is
--              in it) and staff can add more channels that members browse and join.
--              1. conversations: requires_approval, archived_at, created_by, updated_at. A channel is a COMMUNITY
--                 conversation; General is the one with is_default = true. Channel names are unique per gym,
--                 ignoring case. General can't need approval or be archived.
--              2. The default conversation is renamed to "General", as the product calls it.
--              3. conversation_join_requests: a member asking to join a channel that needs staff approval.
--                 One pending request per person per channel; staff approve or decline it.
-- Applied by : db/scripts/apply-migrations.ts

-- 1. Channel fields ---------------------------------------------------------------------------

ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS requires_approval BOOLEAN      NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_by        UUID         REFERENCES users (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW();

ALTER TABLE conversations
  DROP CONSTRAINT IF EXISTS conversations_default_always_open,
  ADD CONSTRAINT conversations_default_always_open CHECK (NOT is_default OR (requires_approval = false AND archived_at IS NULL)),
  DROP CONSTRAINT IF EXISTS conversations_description_length,
  ADD CONSTRAINT conversations_description_length CHECK (description IS NULL OR char_length(description) <= 200);

-- Channel names are unique per gym, ignoring case. General is left out of the index (the API checks it), so a gym
-- that somehow has two default conversations doesn't stop this migration.
CREATE UNIQUE INDEX IF NOT EXISTS ux_conversations_channel_name
  ON conversations (gym_id, lower(name))
  WHERE type = 'COMMUNITY' AND is_default = false;

-- Listing a gym's channels.
CREATE INDEX IF NOT EXISTS idx_conversations_gym_type ON conversations (gym_id, type);

-- 2. General -------------------------------------------------------------------------------------

UPDATE conversations
SET name = 'General', updated_at = NOW()
WHERE is_default = true AND type = 'COMMUNITY' AND name IS DISTINCT FROM 'General';

-- 3. Join requests -------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS conversation_join_requests (
  id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id           UUID         NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
  conversation_id  UUID         NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  user_id          UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  status           VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
  decided_by       UUID         REFERENCES users (id) ON DELETE SET NULL,
  decided_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  CONSTRAINT conversation_join_requests_status_check CHECK (status IN ('PENDING', 'APPROVED', 'DECLINED')),
  CONSTRAINT conversation_join_requests_decided CHECK ((status = 'PENDING') = (decided_at IS NULL))
);

-- One pending request per person per channel. A declined person may ask again.
CREATE UNIQUE INDEX IF NOT EXISTS ux_conversation_join_requests_pending
  ON conversation_join_requests (conversation_id, user_id)
  WHERE status = 'PENDING';

-- The staff queue: a gym's pending requests, oldest first.
CREATE INDEX IF NOT EXISTS idx_conversation_join_requests_queue
  ON conversation_join_requests (gym_id, status, created_at);

-- A person's latest request per channel (the channel list shows pending or declined).
CREATE INDEX IF NOT EXISTS idx_conversation_join_requests_user
  ON conversation_join_requests (user_id, conversation_id, created_at DESC);
