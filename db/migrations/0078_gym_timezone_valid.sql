-- Migration : 0078_gym_timezone_valid
-- Description: gyms.timezone is read by platform-wide jobs (membership expiry, expiry reminders) and by
--              `AT TIME ZONE`, so a value Postgres can't read would fail them for every gym. The API now only
--              accepts IANA names; this resets any stored value Postgres doesn't know to the default zone.
-- Applied by : db/scripts/apply-migrations.ts (inside a transaction)

UPDATE gyms
SET timezone = 'Asia/Manila', updated_at = now()
WHERE timezone IS NULL
   OR timezone NOT IN (SELECT name FROM pg_timezone_names);
