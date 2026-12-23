-- Migration : 0077_system_admin_sessions
-- Description: Admin access tokens stop working as soon as the admin is removed, deactivated, or has
--              their password or authenticator changed, instead of when they expire.
--              is_active       : false = the admin can't sign in and every admin route refuses their tokens.
--              session_version : copied into every admin token (and the MFA step token) at sign-in. The
--                                admin guard refuses a token whose version differs from the row's, and a
--                                token whose admin row no longer exists.
--              trg_system_admins_session_version : adds 1 to session_version whenever is_active,
--                                password_hash or email changes, or an enrolled authenticator is reset or
--                                replaced. Admins are managed with SQL and db/scripts, not through the API,
--                                so the database is the one place that sees every such change.
--                                Enrolling for the first time (mfa_enabled_at null before) and recording a
--                                used code step don't change it.
--              Existing admin tokens carry no version and are refused once this ships; admins sign in again.
-- Applied by : db/scripts/apply-migrations.ts (inside a transaction)

ALTER TABLE system_admins
  ADD COLUMN IF NOT EXISTS is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION system_admins_bump_session_version() RETURNS trigger AS $$
BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active
     OR NEW.password_hash IS DISTINCT FROM OLD.password_hash
     OR NEW.email IS DISTINCT FROM OLD.email
     OR (OLD.mfa_enabled_at IS NOT NULL
         AND (NEW.mfa_enabled_at IS DISTINCT FROM OLD.mfa_enabled_at
              OR NEW.mfa_secret_encrypted IS DISTINCT FROM OLD.mfa_secret_encrypted)) THEN
    NEW.session_version := OLD.session_version + 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_system_admins_session_version ON system_admins;
CREATE TRIGGER trg_system_admins_session_version
  BEFORE UPDATE ON system_admins
  FOR EACH ROW
  EXECUTE FUNCTION system_admins_bump_session_version();
