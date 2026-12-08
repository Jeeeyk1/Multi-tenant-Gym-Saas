import * as fs from 'node:fs';
import * as path from 'node:path';
import { parse } from 'dotenv';

export const REPO_ROOT = path.resolve(__dirname, '../../../../..');

/** The integration database name must end with this, so the suite can never drop someone else's database. */
const DATABASE_SUFFIX = '_inttest';
const DEFAULT_DATABASE = 'gym_saas_inttest';
/** Redis logical database the suite owns. It is flushed at the start of a run. */
const REDIS_DB = 15;

export interface IntegrationTargets {
  databaseUrl: string;
  redisUrl: string;
}

/**
 * Where the suite runs. CI sets TEST_DATABASE_URL and TEST_REDIS_URL. Locally they default to the shared
 * Postgres and Redis from the root .env, with a database and a Redis db index that only this suite uses.
 */
export function integrationTargets(): IntegrationTargets {
  const rootEnv = readRootEnv();

  const databaseUrl = new URL(process.env.TEST_DATABASE_URL ?? rootEnv.DATABASE_URL ?? '');
  if (!process.env.TEST_DATABASE_URL) databaseUrl.pathname = `/${DEFAULT_DATABASE}`;
  const dbName = databaseUrl.pathname.slice(1);
  if (!dbName.endsWith(DATABASE_SUFFIX)) {
    throw new Error(`Integration database name must end with "${DATABASE_SUFFIX}" (got "${dbName}")`);
  }

  const redisUrl = new URL(process.env.TEST_REDIS_URL ?? rootEnv.REDIS_URL ?? '');
  if (!process.env.TEST_REDIS_URL) redisUrl.pathname = `/${REDIS_DB}`;
  if (redisUrl.pathname !== `/${REDIS_DB}`) {
    throw new Error(`Integration Redis must use db ${REDIS_DB} (got "${redisUrl.pathname}")`);
  }

  return { databaseUrl: databaseUrl.toString(), redisUrl: redisUrl.toString() };
}

function readRootEnv(): Record<string, string> {
  const file = path.join(REPO_ROOT, '.env');
  return fs.existsSync(file) ? parse(fs.readFileSync(file)) : {};
}
