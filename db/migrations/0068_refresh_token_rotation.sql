-- Migration : 0068_refresh_token_rotation
-- Description: Refresh-token rotation with reuse detection.
--              replaced_at is set when a refresh token is rotated (revoked because a newer one was issued in its
--              place). A rotated token presented again later is treated as copied: all of that user's refresh
--              tokens are revoked. Tokens revoked for other reasons (sign-out, password reset, deactivation) keep
--              replaced_at null and are simply refused.
--              The partial index serves "revoke every active refresh token of this user".
-- Applied by : db/scripts/apply-migrations.ts

ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS replaced_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_active
  ON refresh_tokens (user_id)
  WHERE is_revoked = false;
