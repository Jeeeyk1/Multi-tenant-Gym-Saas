-- Migration : 0079_admin_audit_log
-- Description: Append-only record of every change a system admin makes through the admin API.
--              - admin_id    : the signed-in system admin (from the admin token, never from a request body).
--                              No foreign key, so an entry outlives the admin row.
--              - action      : what was done (AdminAuditAction enum in apps/api/src/common/enums).
--              - target_type : the kind of record changed (AdminAuditTargetType enum); target_id its id.
--              - before/after: the fields that changed, as JSON. Ids, statuses, dates and amounts only: never
--                              secrets, tokens or personal data such as names, emails or free-text notes.
--              - ip_subject  : the client's IPv4 address or IPv6 /64, as the rate limits count it.
--              - request_id  : the request's correlation id (X-Request-Id), to match logs.
--              Rows are never updated or deleted: a trigger refuses UPDATE, DELETE and TRUNCATE.
-- Applied by : db/scripts/apply-migrations.ts

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id           UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id     UUID          NOT NULL,
  action       VARCHAR(40)   NOT NULL,
  target_type  VARCHAR(30)   NOT NULL,
  target_id    UUID,
  before       JSONB,
  after        JSONB,
  ip_subject   VARCHAR(64),
  request_id   VARCHAR(200),
  created_at   TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- The admin console lists newest first; filtering by target finds one record's history.
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_created_at ON admin_audit_log (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_target ON admin_audit_log (target_type, target_id, created_at DESC);

CREATE OR REPLACE FUNCTION admin_audit_log_append_only() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'admin_audit_log is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_admin_audit_log_no_update ON admin_audit_log;
CREATE TRIGGER trg_admin_audit_log_no_update
  BEFORE UPDATE OR DELETE ON admin_audit_log
  FOR EACH ROW
  EXECUTE FUNCTION admin_audit_log_append_only();

DROP TRIGGER IF EXISTS trg_admin_audit_log_no_truncate ON admin_audit_log;
CREATE TRIGGER trg_admin_audit_log_no_truncate
  BEFORE TRUNCATE ON admin_audit_log
  FOR EACH STATEMENT
  EXECUTE FUNCTION admin_audit_log_append_only();
