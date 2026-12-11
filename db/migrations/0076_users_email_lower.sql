-- Migration : 0076_users_email_lower
-- Description: One account per email, whatever its case. The API stores and looks up emails trimmed and
--              lower-cased; this migration brings existing rows in line and enforces it.
--              1. Stops with a clear message if two users have the same email apart from case or
--                 surrounding spaces. Nothing is changed or deleted: an operator decides which account
--                 to keep (merge or rename by hand), then runs the migrations again.
--              2. Stores every user email trimmed and lower-cased (such accounts could not sign in,
--                 because sign-in looks up the lower-cased email).
--              3. Unique index on lower(email), so a mixed-case duplicate can never be inserted again.
--              Prisma can't declare an expression index; schema.prisma keeps `@unique` on email and a
--              comment pointing here.
-- Applied by : db/scripts/apply-migrations.ts (inside a transaction)

DO $$
DECLARE
  duplicate_count INTEGER;
BEGIN
  SELECT count(*) INTO duplicate_count
    FROM (
      SELECT lower(btrim(email))
        FROM users
       GROUP BY lower(btrim(email))
      HAVING count(*) > 1
    ) AS duplicates;

  IF duplicate_count > 0 THEN
    RAISE EXCEPTION
      '0076_users_email_lower: % email(s) belong to more than one user when case and spaces are ignored. '
      'Nothing was changed. List them with: SELECT lower(btrim(email)) AS email, array_agg(id) AS user_ids '
      'FROM users GROUP BY 1 HAVING count(*) > 1; then merge or rename those users and migrate again.',
      duplicate_count;
  END IF;
END
$$;

UPDATE users
   SET email = lower(btrim(email)),
       updated_at = now()
 WHERE email <> lower(btrim(email));

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key ON users (lower(email));
