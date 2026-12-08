-- Migration : 0071_ai_coach_chat
-- Description: Member AI coach chat with saved history.
--              1. ai_coach_conversations: one row per chat, owned by a gym member. The title is the member's first
--                 message, shortened. last_message_at drives the list order and the 90-day retention sweep.
--              2. ai_coach_messages: the member's messages and the coach's replies. Tokens and cost are not stored
--                 here: every reply is costed in ai_usage_log (feature_key 'coach_chat').
--              Rows are deleted with the member's account (members.repository anonymiseMember) and by the daily
--              retention job (AiCoachRetentionJob).
-- Applied by : db/scripts/apply-migrations.ts

-- 1. Conversations -------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ai_coach_conversations (
  id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id           UUID         NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
  member_id        UUID         NOT NULL REFERENCES gym_members (id) ON DELETE CASCADE,
  title            VARCHAR(80)  NOT NULL,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  last_message_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  CONSTRAINT ai_coach_conversations_title_length CHECK (char_length(btrim(title)) BETWEEN 1 AND 80)
);

-- A member's chats, newest first (keyset paging on last_message_at, id).
CREATE INDEX IF NOT EXISTS idx_ai_coach_conversations_member
  ON ai_coach_conversations (member_id, last_message_at DESC, id DESC);

-- The retention sweep: chats whose last message is older than 90 days.
CREATE INDEX IF NOT EXISTS idx_ai_coach_conversations_last_message
  ON ai_coach_conversations (last_message_at);

-- 2. Messages ------------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS ai_coach_messages (
  id               UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  UUID         NOT NULL REFERENCES ai_coach_conversations (id) ON DELETE CASCADE,
  role             VARCHAR(20)  NOT NULL,
  content          TEXT         NOT NULL,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  CONSTRAINT ai_coach_messages_role_check CHECK (role IN ('USER', 'ASSISTANT')),
  -- Members send at most 1,000 characters; replies are capped by output tokens. 8,000 is a backstop.
  CONSTRAINT ai_coach_messages_content_length CHECK (char_length(content) BETWEEN 1 AND 8000)
);

-- A chat's messages, newest first (keyset paging and "the last 10 messages" for the model).
CREATE INDEX IF NOT EXISTS idx_ai_coach_messages_conversation
  ON ai_coach_messages (conversation_id, created_at DESC, id DESC);
