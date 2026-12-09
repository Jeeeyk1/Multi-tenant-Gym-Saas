/**
 * bootstrap-roles.ts
 *
 * Creates the least-privilege Postgres roles and their grants (infrastructure-security.md §4):
 *
 *   gym_migrator  owns the database, the public schema and every app object; runs migrations and seeds
 *   gym_app       the API at runtime: SELECT/INSERT/UPDATE/DELETE on tables, USAGE/SELECT on sequences,
 *                 no DDL, statement_timeout 30s
 *   gym_backup    read-only (SELECT on tables and sequences) for pg_dump; read-only sessions
 *
 * Run as the cluster superuser. Idempotent: it runs before `migrate` on every deploy
 * (docker-compose.prod.yml `db-roles`), so it also
 *   - sets the passwords from the environment (rotate one by changing it in compose.env and redeploying),
 *   - moves objects created by another role (e.g. by the superuser before these roles existed) to gym_migrator,
 *   - re-applies grants on existing objects. ALTER DEFAULT PRIVILEGES covers objects that future migrations
 *     create as gym_migrator.
 *
 * Usage (manual installs; compose runs the bundled JS):
 *   DATABASE_ADMIN_URL=postgresql://postgres:...@localhost:5432/gym_saas \
 *   GYM_MIGRATOR_PASSWORD=... GYM_APP_PASSWORD=... GYM_BACKUP_PASSWORD=... pnpm db:bootstrap-roles
 *
 * Local development does not use it: the single dev user owns everything.
 */

import { Client } from 'pg';

const MIGRATOR = 'gym_migrator';
const APP = 'gym_app';
const BACKUP = 'gym_backup';
const APP_STATEMENT_TIMEOUT = '30s';
const MIN_PASSWORD_LENGTH = 24;

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is not set.`);
    process.exit(1);
  }
  return value;
}

function password(name: string): string {
  const value = required(name);
  // The passwords end up inside connection URLs built by compose, so keep them URL-safe.
  if (value.length < MIN_PASSWORD_LENGTH || !/^[A-Za-z0-9_-]+$/.test(value)) {
    console.error(`${name} must be at least ${MIN_PASSWORD_LENGTH} URL-safe characters (use openssl rand -hex 32).`);
    process.exit(1);
  }
  return value;
}

const ADMIN_URL = required('DATABASE_ADMIN_URL');
const passwords = {
  [MIGRATOR]: password('GYM_MIGRATOR_PASSWORD'),
  [APP]: password('GYM_APP_PASSWORD'),
  [BACKUP]: password('GYM_BACKUP_PASSWORD'),
};

// Gives every object in the public schema that isn't owned by gym_migrator (and isn't part of an
// extension) to gym_migrator. Sequences that belong to a column move with their table.
const TRANSFER_OWNERSHIP = `
DO $$
DECLARE
  obj record;
BEGIN
  FOR obj IN
    SELECT c.oid, c.relkind, format('%I.%I', n.nspname, c.relname) AS name
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
      AND c.relowner <> '${MIGRATOR}'::regrole
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
      AND NOT (c.relkind = 'S' AND EXISTS (
        SELECT 1 FROM pg_depend d
        WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid
          AND d.refclassid = 'pg_class'::regclass AND d.deptype IN ('a', 'i')))
  LOOP
    IF obj.relkind = 'S' THEN
      EXECUTE format('ALTER SEQUENCE %s OWNER TO ${MIGRATOR}', obj.name);
    ELSIF obj.relkind = 'v' THEN
      EXECUTE format('ALTER VIEW %s OWNER TO ${MIGRATOR}', obj.name);
    ELSIF obj.relkind = 'm' THEN
      EXECUTE format('ALTER MATERIALIZED VIEW %s OWNER TO ${MIGRATOR}', obj.name);
    ELSIF obj.relkind = 'f' THEN
      EXECUTE format('ALTER FOREIGN TABLE %s OWNER TO ${MIGRATOR}', obj.name);
    ELSE
      EXECUTE format('ALTER TABLE %s OWNER TO ${MIGRATOR}', obj.name);
    END IF;
  END LOOP;

  FOR obj IN
    SELECT p.oid::regprocedure AS sig, p.prokind
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind IN ('f', 'p')
      AND p.proowner <> '${MIGRATOR}'::regrole
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
  LOOP
    IF obj.prokind = 'p' THEN
      EXECUTE format('ALTER PROCEDURE %s OWNER TO ${MIGRATOR}', obj.sig);
    ELSE
      EXECUTE format('ALTER FUNCTION %s OWNER TO ${MIGRATOR}', obj.sig);
    END IF;
  END LOOP;

  FOR obj IN
    SELECT t.oid::regtype AS name
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typtype IN ('e', 'd')
      AND t.typowner <> '${MIGRATOR}'::regrole
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER TYPE %s OWNER TO ${MIGRATOR}', obj.name);
  END LOOP;
END
$$;
`;

async function run(): Promise<void> {
  const client = new Client({ connectionString: ADMIN_URL });
  await client.connect();

  try {
    const { rows } = await client.query<{ db: string; superuser: boolean }>(
      `SELECT current_database() AS db, rolsuper AS superuser FROM pg_roles WHERE rolname = current_user`,
    );
    const { db, superuser } = rows[0];
    if (!superuser) throw new Error('DATABASE_ADMIN_URL must connect as a superuser.');
    const database = client.escapeIdentifier(db);

    await client.query('BEGIN');

    for (const [role, secret] of Object.entries(passwords)) {
      await client.query(
        `DO $$ BEGIN
           IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${role}') THEN CREATE ROLE ${role}; END IF;
         END $$`,
      );
      // ALTER ROLE can't take bind parameters; the value is validated above and escaped here.
      await client.query(
        `ALTER ROLE ${role} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS INHERIT
         PASSWORD ${client.escapeLiteral(secret)}`,
      );
    }
    await client.query(`ALTER ROLE ${APP} SET statement_timeout = '${APP_STATEMENT_TIMEOUT}'`);
    await client.query(`ALTER ROLE ${BACKUP} SET default_transaction_read_only = on`);

    // Database and schema: gym_migrator owns them (and so may create the trusted extensions the
    // first migration needs); nobody else may create anything.
    await client.query(`ALTER DATABASE ${database} OWNER TO ${MIGRATOR}`);
    await client.query(`REVOKE ALL ON DATABASE ${database} FROM PUBLIC`);
    await client.query(`GRANT CONNECT ON DATABASE ${database} TO ${APP}, ${BACKUP}`);
    await client.query(`ALTER SCHEMA public OWNER TO ${MIGRATOR}`);
    await client.query(`REVOKE CREATE ON SCHEMA public FROM PUBLIC`);
    await client.query(`GRANT USAGE ON SCHEMA public TO ${APP}, ${BACKUP}`);

    await client.query(TRANSFER_OWNERSHIP);

    // Existing objects.
    await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP}`);
    await client.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${APP}`);
    await client.query(`GRANT SELECT ON ALL TABLES IN SCHEMA public TO ${BACKUP}`);
    await client.query(`GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO ${BACKUP}`);

    // Objects future migrations create (as gym_migrator).
    const defaults = `ALTER DEFAULT PRIVILEGES FOR ROLE ${MIGRATOR} IN SCHEMA public`;
    await client.query(`${defaults} GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${APP}`);
    await client.query(`${defaults} GRANT USAGE, SELECT ON SEQUENCES TO ${APP}`);
    await client.query(`${defaults} GRANT SELECT ON TABLES TO ${BACKUP}`);
    await client.query(`${defaults} GRANT SELECT ON SEQUENCES TO ${BACKUP}`);

    await client.query('COMMIT');
    console.log(`Roles ready on ${db}: ${MIGRATOR} (owner), ${APP} (read/write), ${BACKUP} (read-only)`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    await client.end();
  }
}

run().catch((err: Error) => {
  console.error('\nRole bootstrap error:', err.message);
  process.exit(1);
});
