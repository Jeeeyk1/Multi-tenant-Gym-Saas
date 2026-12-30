import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import { parse } from 'dotenv';

export const REPO_ROOT = path.resolve(__dirname, '../../../../..');

/** The integration database name must end with this, so the suite can never drop someone else's database. */
const DATABASE_SUFFIX = '_inttest';
/** Local runs get a database of their own: gym_saas_run_<pid>_<random>_inttest. */
const RUN_DATABASE_PATTERN = /^gym_saas_run_(\d+)_[0-9a-f]+_inttest$/;
/** Redis logical database the suite uses. Runs share it, each under its own key prefix. */
const REDIS_DB = 15;
/** Set by global-setup.ts for the whole run (Jest passes it on to the test files). */
const RUN_ID_ENV = 'INTTEST_RUN_ID';

export interface IntegrationTargets {
  databaseUrl: string;
  redisUrl: string;
  /** Every Redis key this run writes starts with this (REDIS_KEY_PREFIX in the app). */
  redisKeyPrefix: string;
  /** True when the database is this run's own (local default), so the run drops it when it ends. */
  runDatabase: boolean;
}

/** Called once by global-setup.ts: an id for this run, `<pid>_<random>`. */
export function startRun(): string {
  const id = `${process.pid}_${randomBytes(4).toString('hex')}`;
  process.env[RUN_ID_ENV] = id;
  return id;
}

function runId(): string {
  const id = process.env[RUN_ID_ENV];
  if (!id || !/^\d+_[0-9a-f]+$/.test(id)) {
    throw new Error(`${RUN_ID_ENV} is not set: run the suite with "pnpm --filter @gym-saas/api test:int"`);
  }
  return id;
}

/**
 * Where the suite runs. CI sets TEST_DATABASE_URL and TEST_REDIS_URL. Locally they default to the shared
 * Postgres and Redis from the root .env. Every local run creates its own database, and every run (local or CI)
 * keeps its Redis keys under its own prefix in db 15, so suites running at the same time (two terminals,
 * several worktrees) never drop each other's database or touch each other's counters.
 */
export function integrationTargets(): IntegrationTargets {
  const rootEnv = readRootEnv();
  const id = runId();

  const databaseUrl = new URL(process.env.TEST_DATABASE_URL ?? rootEnv.DATABASE_URL ?? '');
  const runDatabase = !process.env.TEST_DATABASE_URL;
  if (runDatabase) databaseUrl.pathname = `/gym_saas_run_${id}${DATABASE_SUFFIX}`;
  const dbName = databaseUrl.pathname.slice(1);
  if (!dbName.endsWith(DATABASE_SUFFIX)) {
    throw new Error(`Integration database name must end with "${DATABASE_SUFFIX}" (got "${dbName}")`);
  }

  const redisUrl = new URL(process.env.TEST_REDIS_URL ?? rootEnv.REDIS_URL ?? '');
  if (!process.env.TEST_REDIS_URL) redisUrl.pathname = `/${REDIS_DB}`;
  if (redisUrl.pathname !== `/${REDIS_DB}`) {
    throw new Error(`Integration Redis must use db ${REDIS_DB} (got "${redisUrl.pathname}")`);
  }

  return {
    databaseUrl: databaseUrl.toString(),
    redisUrl: redisUrl.toString(),
    redisKeyPrefix: `inttest:${id}:`,
    runDatabase,
  };
}

/** The pid that created a local run database, or null for any other name. */
export function runDatabasePid(dbName: string): number | null {
  const match = RUN_DATABASE_PATTERN.exec(dbName);
  return match ? Number(match[1]) : null;
}

function readRootEnv(): Record<string, string> {
  const file = path.join(REPO_ROOT, '.env');
  return fs.existsSync(file) ? parse(fs.readFileSync(file)) : {};
}
