import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { Client } from 'pg';
import { integrationTargets, REPO_ROOT, runDatabasePid, startRun } from './test-env';

/**
 * Once per run: a fresh database (this run's own locally, dropped and created in CI), every migration and the
 * production seeds applied with the repo's own db scripts. Redis is not flushed: other runs may be using db 15
 * right now, and this run's keys start with its own prefix, which no earlier run used.
 */
export default async function globalSetup(): Promise<void> {
  startRun();
  const { databaseUrl, runDatabase } = integrationTargets();
  const dbName = new URL(databaseUrl).pathname.slice(1);

  const admin = new URL(databaseUrl);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    if (runDatabase) await dropAbandonedRunDatabases(client);
    await client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await client.end();
  }

  const tsx = path.join(REPO_ROOT, 'node_modules/.bin/tsx');
  const run = (script: string, extraEnv: Record<string, string> = {}) =>
    execFileSync(tsx, [script], {
      cwd: REPO_ROOT,
      env: { ...process.env, DATABASE_URL: databaseUrl, ...extraEnv },
      stdio: 'pipe',
    });
  run('db/scripts/apply-migrations.ts');
  // NODE_ENV=production: the seeds a real deployment gets (roles, permissions, plans, exercises), no dev fixtures.
  run('db/scripts/apply-seeds.ts', { NODE_ENV: 'production' });
}

/**
 * Run databases left behind by runs that were killed before their teardown (Ctrl+C, a crash). Only names of the
 * run pattern whose process is gone; a run that is still going keeps its database.
 */
async function dropAbandonedRunDatabases(client: Client): Promise<void> {
  const { rows } = await client.query<{ datname: string }>(
    "SELECT datname FROM pg_database WHERE datname LIKE 'gym_saas_run_%_inttest'",
  );
  for (const { datname } of rows) {
    const pid = runDatabasePid(datname);
    if (pid === null || isAlive(pid)) continue;
    await client.query(`DROP DATABASE IF EXISTS "${datname}" WITH (FORCE)`);
  }
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // EPERM: the process exists but belongs to someone else.
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}
