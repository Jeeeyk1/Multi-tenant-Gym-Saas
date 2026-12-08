-- Migration : 0066_user_tokens_hashed
-- Description: One-time tokens (invite / activation and password reset links) are stored as a SHA-256 hash,
--              like refresh tokens. The raw value only exists in memory and in the email that carries it.
--              Existing rows are converted in place, so links that were already emailed keep working: the API
--              hashes the token from the link (UTF-8, SHA-256, lower-case hex) and looks up token_hash.
--              The raw column is dropped in the same migration rather than kept nullable, so there is no window
--              where both exist and no later clean-up migration to forget.
--              The bulk-invite outbox keeps the raw link only until its email is sent; sent rows are cleared.
-- Applied by : db/scripts/apply-migrations.ts

ALTER TABLE user_tokens ADD COLUMN token_hash VARCHAR(64);

UPDATE user_tokens SET token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex');

ALTER TABLE user_tokens ALTER COLUMN token_hash SET NOT NULL;
ALTER TABLE user_tokens ADD CONSTRAINT user_tokens_token_hash_unique UNIQUE (token_hash);

-- The unique constraint indexes token_hash, which replaces the partial lookup index on the raw column.
DROP INDEX IF EXISTS idx_user_tokens_lookup;
ALTER TABLE user_tokens DROP CONSTRAINT IF EXISTS user_tokens_token_unique;
ALTER TABLE user_tokens DROP COLUMN token;

ALTER TABLE member_invite_outbox ALTER COLUMN token DROP NOT NULL;
UPDATE member_invite_outbox SET token = NULL WHERE sent_at IS NOT NULL;
