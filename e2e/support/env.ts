import * as fs from 'node:fs';
import * as path from 'node:path';
import { parse } from 'dotenv';

export const REPO_ROOT = path.resolve(__dirname, '../..');
/** Written by global setup: the run's throwaway admin sign-in and fixture ids. Gitignored. */
export const STATE_DIR = path.join(REPO_ROOT, 'e2e/.state');

/** The e2e database name must end with this, so a run can never drop someone else's database. */
const DATABASE_SUFFIX = '_e2e';
const DEFAULT_DATABASE = 'gym_saas_e2e';
/** Redis logical database the suite owns. It is flushed when the database is prepared. */
const REDIS_DB = 14;

export interface E2eTargets {
  databaseUrl: string;
  redisUrl: string;
}

/**
 * Where the suite's API keeps its data. CI sets E2E_DATABASE_URL and E2E_REDIS_URL. Locally they default to the
 * shared Postgres and Redis from the root .env, with a database and a Redis db index only this suite uses.
 */
export function e2eTargets(): E2eTargets {
  const rootEnv = readRootEnv();

  const databaseUrl = new URL(process.env.E2E_DATABASE_URL ?? rootEnv.DATABASE_URL ?? '');
  if (!process.env.E2E_DATABASE_URL) databaseUrl.pathname = `/${DEFAULT_DATABASE}`;
  const dbName = databaseUrl.pathname.slice(1);
  if (!dbName.endsWith(DATABASE_SUFFIX)) {
    throw new Error(`E2E database name must end with "${DATABASE_SUFFIX}" (got "${dbName}")`);
  }

  const redisUrl = new URL(process.env.E2E_REDIS_URL ?? rootEnv.REDIS_URL ?? '');
  if (!process.env.E2E_REDIS_URL) redisUrl.pathname = `/${REDIS_DB}`;
  if (redisUrl.pathname !== `/${REDIS_DB}`) {
    throw new Error(`E2E Redis must use db ${REDIS_DB} (got "${redisUrl.pathname}")`);
  }

  return { databaseUrl: databaseUrl.toString(), redisUrl: redisUrl.toString() };
}

/** Ports for the servers the suite starts. Defaults are the enhancements stream's 904x range. */
export const PORTS = {
  api: Number(process.env.E2E_API_PORT ?? 9041),
  web: Number(process.env.E2E_WEB_PORT ?? 9042),
  admin: Number(process.env.E2E_ADMIN_PORT ?? 9043),
};

export const URLS = {
  api: `http://localhost:${PORTS.api}`,
  web: `http://localhost:${PORTS.web}`,
  admin: `http://localhost:${PORTS.admin}`,
};

/** Dev fixture gym (db/seeds/005_dev_fixtures.sql). */
export const DEV_GYM = {
  id: '00000000-0000-0000-0000-000000000002',
  orgId: '00000000-0000-0000-0000-000000000001',
  code: 'DEVGYM',
  conversationId: '00000000-0000-0000-0000-000000000008',
  memberUserId: '00000000-0000-0000-0000-000000000004',
};

export type FixtureRole = 'Owner' | 'Staff' | 'Member';

const FIXTURE_EMAILS: Record<FixtureRole, string> = {
  Owner: 'manager@devgym.com',
  Staff: 'staff@devgym.com',
  Member: 'member@devgym.com',
};

/** Escapes every regex metacharacter, so the value only matches itself. */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * A dev fixture account's sign-in, read from the seed file's header ("--   Owner  : <email>  / <password>"), so the
 * password is never written into a test or printed.
 */
export function fixtureLogin(role: FixtureRole): { email: string; password: string } {
  const email = FIXTURE_EMAILS[role];
  const seed = fs.readFileSync(path.join(REPO_ROOT, 'db/seeds/005_dev_fixtures.sql'), 'utf8');
  const line = seed.split('\n').find((l) => new RegExp(`^--\\s+${escapeRegExp(role)}\\s*:\\s*${escapeRegExp(email)}\\s*/`).test(l));
  const password = line?.split('/')[1]?.trim().split(/\s+/)[0];
  if (!password) throw new Error(`Could not read the ${role} fixture sign-in from 005_dev_fixtures.sql`);
  return { email, password };
}

function readRootEnv(): Record<string, string> {
  const file = path.join(REPO_ROOT, '.env');
  return fs.existsSync(file) ? parse(fs.readFileSync(file)) : {};
}
