-- Migration : 0067_admin_mfa
-- Description: Authenticator app (TOTP) sign-in for system admins. Every admin enrols on their next sign-in.
--              mfa_secret_encrypted : the TOTP secret, AES-256-GCM with MFA_ENCRYPTION_KEY ("v1:iv:tag:data", base64).
--                                     Set by setup, kept while mfa_enabled_at is null (pending) and after enabling.
--              mfa_enabled_at       : when the admin confirmed their first code. Null = not enrolled.
--              mfa_last_used_step   : 30-second time step of the last accepted code, so a code can't be used twice.
--              system_admin_backup_codes : 10 single-use recovery codes per admin, stored as SHA-256 hex.
-- Applied by : db/scripts/apply-migrations.ts

ALTER TABLE system_admins
  ADD COLUMN IF NOT EXISTS mfa_secret_encrypted TEXT,
  ADD COLUMN IF NOT EXISTS mfa_enabled_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS mfa_last_used_step   INTEGER;

CREATE TABLE IF NOT EXISTS system_admin_backup_codes (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  system_admin_id UUID        NOT NULL REFERENCES system_admins (id) ON DELETE CASCADE,
  code_hash       VARCHAR(64) NOT NULL,
  used_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Also the lookup index: a code is found by (admin, hash).
  CONSTRAINT uq_system_admin_backup_codes_code UNIQUE (system_admin_id, code_hash)
);
