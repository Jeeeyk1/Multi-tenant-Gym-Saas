/**
 * throwaway-member.ts
 *
 * Local QA helper: creates a brand-new DEVGYM member (no profile, so the app starts onboarding; community rules not
 * accepted), runs Maestro from apps/mobile with its sign-in passed as ONB_EMAIL and ONB_PASSWORD, then removes it. The
 * flows that need a fresh member (onboarding, delete account) use it, so the shared fixture member is never changed or
 * deleted.
 *
 * Usage, from the repo root. The arguments go to `maestro` as they are, with no shell; the script adds
 * `-e ONB_EMAIL=... -e ONB_PASSWORD=...` at the end. `--timeout <seconds>` (first) stops Maestro after that long and
 * still removes the member. It nests with with-fixture-env.sh for the fixture accounts:
 *
 *   db/qa/with-fixture-env.sh 'pnpm exec tsx db/qa/throwaway-member.ts --timeout 600 test .maestro/auth-onboarding \
 *     -e EMAIL="$QA_EMAIL" -e PASSWORD="$QA_PASSWORD" -e GYM_CODE=DEVGYM'
 *
 * The member is qa+throwaway-<random>@example.com, named "QA Throwaway". The password is random and never printed.
 * Maestro also gets it in QA_NEW_EMAIL and QA_NEW_PASSWORD.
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
import { localDatabaseUrl } from './local-db';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const GYM_CODE = process.env.QA_GYM_CODE ?? 'DEVGYM';
const FULL_NAME = 'QA Throwaway';

const out = (line: string) => process.stdout.write(`${line}\n`);

/** Maestro runs from the mobile app, so flow paths are relative to it. */
const MOBILE_DIR = path.resolve(__dirname, '../../apps/mobile');
const USAGE = 'Usage: pnpm exec tsx db/qa/throwaway-member.ts [--timeout <seconds>] <maestro arguments...>';
/** Control characters (including newlines) are never part of a Maestro argument. */
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

async function connect(): Promise<Client> {
  let url: string;
  try {
    url = localDatabaseUrl();
  } catch (e) {
    fail((e as Error).message);
  }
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

/** The Maestro arguments and time limit from the command line. Nothing here goes through a shell. */
function parseArgs(argv: string[]): { maestroArgs: string[]; timeoutMs?: number } {
  let args = argv;
  let timeoutMs: number | undefined;
  if (args[0] === '--timeout') {
    const seconds = Number(args[1]);
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 24 * 60 * 60) fail(`--timeout takes whole seconds. ${USAGE}`);
    timeoutMs = seconds * 1000;
    args = args.slice(2);
  }
  if (args.length === 0 || !args.includes('test')) fail(USAGE);
  if (args.some((a) => CONTROL_CHARS.test(a))) fail('Arguments cannot contain newlines or control characters.');
  return { maestroArgs: args, timeoutMs };
}

async function main() {
  const { maestroArgs, timeoutMs } = parseArgs(process.argv.slice(2));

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
    const result = spawnSync('maestro', [...maestroArgs, '-e', `ONB_EMAIL=${email}`, '-e', `ONB_PASSWORD=${password}`], {
      cwd: MOBILE_DIR,
      stdio: 'inherit',
      env: { ...process.env, QA_NEW_EMAIL: email, QA_NEW_PASSWORD: password },
      timeout: timeoutMs,
    });
    if (result.error) out(`  maestro did not run: ${result.error.message}`);
    if (result.signal) out(`  maestro stopped (${result.signal})${timeoutMs ? ' after the time limit' : ''}`);
    status = result.status ?? 1;
  } finally {
    await remove(client, userId);
    await client.end();
  }
  process.exit(status);
}

main().catch((e: unknown) => fail(`throwaway-member failed: ${(e as Error).message}`));
