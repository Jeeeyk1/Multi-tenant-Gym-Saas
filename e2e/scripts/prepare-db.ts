/**
 * Gives the e2e suite a fresh database: drops and creates it, applies every migration and every seed
 * (including the dev fixtures, whose gym and accounts the tests sign in with) with the repo's own db scripts,
 * and checks schema.prisma still matches. Global setup empties the suite's Redis db at the start of each run.
 *
 * Run before `playwright test` (the package's `test:full` does both). Refuses any database whose name doesn't
 * end in _e2e and any Redis db other than 14 (see support/env.ts).
 */
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { Client } from 'pg';
import { e2eTargets, REPO_ROOT } from '../support/env';

async function main(): Promise<void> {
  const { databaseUrl } = e2eTargets();
  const dbName = new URL(databaseUrl).pathname.slice(1);

  const server = new URL(databaseUrl);
  server.pathname = '/postgres';
  const client = new Client({ connectionString: server.toString() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await client.end();
  }
  console.log(`Created database ${dbName}`);

  const tsx = path.join(REPO_ROOT, 'node_modules/.bin/tsx');
  const run = (script: string) =>
    execFileSync(tsx, [script], {
      cwd: REPO_ROOT,
      // NODE_ENV=development so apply-seeds loads the dev fixtures.
      env: { ...process.env, DATABASE_URL: databaseUrl, NODE_ENV: 'development' },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
  run('db/scripts/apply-migrations.ts');
  run('db/scripts/apply-seeds.ts');
  run('db/scripts/check-schema-drift.ts');
  console.log('Migrations, seeds and drift check done');
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exit(1);
});
