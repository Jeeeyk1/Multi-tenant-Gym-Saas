/**
 * throwaway-member.ts
 *
 * Local QA helper: creates a brand-new DEVGYM member (no profile, so the app starts onboarding; community rules not
 * accepted), runs a command with its sign-in in QA_NEW_EMAIL and QA_NEW_PASSWORD, then removes it. The flows that
 * need a fresh member (onboarding, delete account) use it, so the shared fixture member is never changed or deleted.
 *
 * Usage, from the repo root (quote the command so the variables expand inside it). It nests with
 * with-fixture-env.sh, so one command gets both the fixture accounts and the throwaway:
 *
 *   db/qa/with-fixture-env.sh 'pnpm exec tsx db/qa/throwaway-member.ts '\''cd apps/mobile && maestro test \
 *     .maestro/auth-onboarding -e EMAIL="$QA_EMAIL" -e PASSWORD="$QA_PASSWORD" \
 *     -e ONB_EMAIL="$QA_NEW_EMAIL" -e ONB_PASSWORD="$QA_NEW_PASSWORD" -e GYM_CODE=DEVGYM'\'''
 *
 * The member is qa+throwaway-<random>@example.com, named "QA Throwaway". The password is random and never printed.
 * Afterwards the member is removed; if the app already deleted the account (it anonymises it), or the member left
 * rows that can't be removed (such as chat messages), the login is deactivated instead. Refuses to run against
 * anything that is not a local database.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { randomBytes, randomUUID } from 'crypto';
import * as bcrypt from 'bcrypt';
import { Client } from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const GYM_CODE = process.env.QA_GYM_CODE ?? 'DEVGYM';
const FULL_NAME = 'QA Throwaway';

const out = (line: string) => process.stdout.write(`${line}\n`);

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

async function connect(): Promise<Client> {
  const url = process.env.DATABASE_URL;
  if (!url) fail('DATABASE_URL is not set.');
  // pg lets ?host= / ?hostaddr= override the URL's host, so check those too.
  const parsed = new URL(url);
  const hosts = [parsed.hostname, ...parsed.searchParams.getAll('host'), ...parsed.searchParams.getAll('hostaddr')];
  if (!hosts.every((h) => LOCAL_HOSTS.has(h))) fail('Refusing to run: DATABASE_URL is not a local database.');
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

async function create(client: Client, email: string, password: string): Promise<string> {
  const { rows } = await client.query<{ id: string }>(`SELECT id FROM gyms WHERE code = $1`, [GYM_CODE]);
  const gymId = rows[0]?.id ?? fail(`No gym ${GYM_CODE}. Seed the dev fixtures first.`);
  const plan = await client.query<{ id: string }>(
    `SELECT id FROM membership_plans WHERE gym_id = $1 ORDER BY created_at LIMIT 1`,
    [gymId],
  );
  const userId = randomUUID();
  const suffix = randomBytes(4).toString('hex').toUpperCase();
  await client.query('BEGIN');
  try {
    await client.query(
      `INSERT INTO users (id, email, password_hash, full_name, is_active, email_verified_at)
       VALUES ($1, $2, $3, $4, true, NOW())`,
      [userId, email, await bcrypt.hash(password, 10), FULL_NAME],
    );
    await client.query(
      `INSERT INTO gym_members (gym_id, user_id, membership_plan_id, membership_number, status, expiry_date, qr_code_token)
       VALUES ($1, $2, $3, $4, 'ACTIVE', CURRENT_DATE + 30, $5)`,
      [gymId, userId, plan.rows[0]?.id ?? null, `MBR-QA${suffix}`, randomUUID()],
    );
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  }
  return userId;
}

async function remove(client: Client, userId: string): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.query(`DELETE FROM gym_members WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await client.query('COMMIT');
    out('  throwaway member removed');
  } catch {
    await client.query('ROLLBACK');
    await client.query(`UPDATE users SET is_active = false, updated_at = NOW() WHERE id = $1`, [userId]);
    out('  throwaway member could not be removed (it left rows behind); its login was deactivated');
  }
}

async function main() {
  const command = process.argv[2];
  if (!command) fail("Usage: pnpm exec tsx db/qa/throwaway-member.ts '<command>'");

  const client = await connect();
  const email = `qa+throwaway-${randomBytes(4).toString('hex')}@example.com`;
  const password = randomBytes(12).toString('base64url');
  const userId = await create(client, email, password);
  out(`  created throwaway member ${email} in ${GYM_CODE}`);

  // Ctrl-C reaches the command too; ignoring it here lets the finally below still remove the throwaway account.
  process.on('SIGINT', () => undefined);
  process.on('SIGTERM', () => undefined);

  let status = 1;
  try {
    const result = spawnSync('bash', ['-c', command], {
      stdio: 'inherit',
      env: { ...process.env, QA_NEW_EMAIL: email, QA_NEW_PASSWORD: password },
    });
    status = result.status ?? 1;
  } finally {
    await remove(client, userId);
    await client.end();
  }
  process.exit(status);
}

main().catch((e: unknown) => fail(`throwaway-member failed: ${(e as Error).message}`));
