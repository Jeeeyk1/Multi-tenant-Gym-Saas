import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import Redis from 'ioredis';
import { Client } from 'pg';
import { integrationTargets, REPO_ROOT } from './test-env';

/**
 * Once per run: a fresh database (dropped and created again), every migration and the production seeds
 * applied with the repo's own db scripts, and the suite's Redis db emptied.
 */
export default async function globalSetup(): Promise<void> {
  const { databaseUrl, redisUrl } = integrationTargets();
  const target = new URL(databaseUrl);
  const dbName = target.pathname.slice(1);

  const admin = new URL(databaseUrl);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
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

  const redis = new Redis(redisUrl, { lazyConnect: true });
  await redis.connect();
  try {
    await redis.flushdb(); // only the suite's own logical db (see test-env.ts)
  } finally {
    await redis.quit();
  }
}
