-- Migration : 0074_chat_announcements_fixes
-- Description: 1. One default community conversation (General) per gym. A gym that already has more than one keeps
--                 the one with the most members (the oldest on a tie). The others become archived channels named
--                 "General (old <id>)": nothing is deleted, moderators can still read them, and members stop
--                 seeing two Generals. Everyone is enrolled in the kept General the first time they open it.
--                 Then a partial unique index stops a second default from being added.
--              2. announcements.publish_at is the time an announcement went (or goes) live. Announcements
--                 published straight away used to leave it null; they get their created_at, which is when
--                 they were published. The API now stores the publish time itself.
-- Applied by : db/scripts/apply-migrations.ts

-- 1. One General per gym ------------------------------------------------------------------------

WITH ranked AS (
  SELECT
    c.id,
    row_number() OVER (
      PARTITION BY c.gym_id
      ORDER BY (SELECT count(*) FROM conversation_members m WHERE m.conversation_id = c.id) DESC, c.created_at, c.id
    ) AS rank
  FROM conversations c
  WHERE c.is_default = true
)
UPDATE conversations c
SET is_default  = false,
    archived_at = NOW(),
    name        = 'General (old ' || left(c.id::text, 8) || ')',
    updated_at  = NOW()
FROM ranked
WHERE ranked.id = c.id AND ranked.rank > 1;

CREATE UNIQUE INDEX IF NOT EXISTS ux_conversations_one_default
  ON conversations (gym_id)
  WHERE is_default = true;

-- 2. publish_at for announcements published straight away ------------------------------------------

UPDATE announcements
SET publish_at = created_at
WHERE publish_at IS NULL AND status <> 'DRAFT';
