-- Migration : 0075_staff_invitations
-- Description: Staff invitations. Inviting someone to a gym's team no longer creates their staff record right away:
--              the gym gets a pending invitation and the person gets an emailed link. They become staff
--              (gym_staff + the invited role) only when they accept it. A person who already has a FitOps
--              account keeps it; a new person sets a password when accepting.
--              - email, full_name, phone: what the inviter typed. The staff list shows these until the person
--                accepts, never what another gym or the person stored on the account.
--              - role: the role given on acceptance (StaffRole enum in apps/api/src/common/enums), optional.
--              - token_hash: SHA-256 hex of the emailed token; the raw token is never stored.
--              - status: PENDING, ACCEPTED, CANCELLED (by the gym) or EXPIRED (replaced by a new invite after it
--                ran out). StaffInvitationStatus enum in apps/api/src/common/enums.
--              One open (PENDING) invitation per gym and email.
-- Applied by : db/scripts/apply-migrations.ts

CREATE TABLE IF NOT EXISTS staff_invitations (
  id                UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  gym_id            UUID          NOT NULL REFERENCES gyms (id) ON DELETE CASCADE,
  email             VARCHAR(255)  NOT NULL,
  full_name         VARCHAR(100)  NOT NULL,
  phone             VARCHAR(20),
  role              VARCHAR(20),
  token_hash        VARCHAR(64)   NOT NULL,
  expires_at        TIMESTAMPTZ   NOT NULL,
  status            VARCHAR(20)   NOT NULL DEFAULT 'PENDING',
  invited_by        UUID          REFERENCES users (id) ON DELETE SET NULL,
  accepted_user_id  UUID          REFERENCES users (id) ON DELETE SET NULL,
  closed_at         TIMESTAMPTZ,
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),

  CONSTRAINT staff_invitations_token_hash_key UNIQUE (token_hash),
  CONSTRAINT staff_invitations_email_lowercase CHECK (email = lower(email)),
  CONSTRAINT staff_invitations_status_check CHECK (status IN ('PENDING', 'ACCEPTED', 'CANCELLED', 'EXPIRED')),
  CONSTRAINT staff_invitations_role_check CHECK (role IS NULL OR role IN ('OWNER', 'STAFF', 'TRAINER')),
  CONSTRAINT staff_invitations_closed CHECK ((status = 'PENDING') = (closed_at IS NULL)),
  CONSTRAINT staff_invitations_accepted_user CHECK (status = 'ACCEPTED' OR accepted_user_id IS NULL)
);

-- One open invitation per person per gym. A cancelled, expired or accepted one doesn't block a new invite.
CREATE UNIQUE INDEX IF NOT EXISTS ux_staff_invitations_open
  ON staff_invitations (gym_id, email)
  WHERE status = 'PENDING';

-- The staff list: a gym's open invitations, oldest first.
CREATE INDEX IF NOT EXISTS idx_staff_invitations_gym_status
  ON staff_invitations (gym_id, status, created_at);
