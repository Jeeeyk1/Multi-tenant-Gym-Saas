/**
 * admin-qa.ts
 *
 * Local QA helper: a dedicated system admin for testing the admin console, with its authenticator already on.
 *
 *   pnpm exec tsx db/qa/admin-qa.ts create   # creates qa-admin@example.test, or resets it if it exists
 *   pnpm exec tsx db/qa/admin-qa.ts delete   # removes it and its backup codes, and deletes the local file
 *
 * `create` generates a random password and a random TOTP secret and stores them the way the API expects (bcrypt
 * cost 12; the secret AES-256-GCM encrypted with MFA_ENCRYPTION_KEY, "v1:iv:tag:data"). The sign-in goes to
 * db/qa/.admin-qa.env (gitignored, mode 600) as QA_ADMIN_EMAIL, QA_ADMIN_PASSWORD and QA_ADMIN_TOTP_SECRET, which
 * db/qa/with-fixture-env.sh exports to the command it runs. Nothing secret is printed. Each reset also gives a new
 * password and secret. Refuses to run against anything that is not a local database.
 *
 * DATABASE_URL and MFA_ENCRYPTION_KEY come from the environment or the repo's .env. The key must be the one the
 * local API runs with, or the API can't read the secret.
 */

import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { createCipheriv, randomBytes } from 'crypto';
import * as bcrypt from 'bcrypt';
import { Client } from 'pg';
import { localDatabaseUrl } from './local-db';
import { createTotpSecret } from './totp';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const QA_ADMIN_EMAIL = 'qa-admin@example.test';
const ENV_FILE = path.join(__dirname, '.admin-qa.env');
/** Same cost as real admin passwords (see the API's password check). */
const BCRYPT_COST = 12;

const out = (line: string) => process.stdout.write(`${line}\n`);

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

/** Same format as the API's MfaSecretCipher.encrypt. */
function encryptMfaSecret(plain: string): string {
  const key = Buffer.from(process.env.MFA_ENCRYPTION_KEY ?? '', 'base64');
  if (key.length !== 32) fail('MFA_ENCRYPTION_KEY is not set or is not 32 bytes, base64 encoded.');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
}

/** Writes the env file with mode 600 from the start: a temp file is created 600, then renamed over the old one. */
function writeEnvFile(values: Record<string, string>): void {
  const tmp = `${ENV_FILE}.${process.pid}.tmp`;
  const body = Object.entries(values).map(([k, v]) => `${k}=${v}\n`).join('');
  try {
    fs.writeFileSync(tmp, body, { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, ENV_FILE);
    fs.chmodSync(ENV_FILE, 0o600);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

async function create(client: Client): Promise<void> {
  // base64url and base32 only, so the file is safe to source in a shell. 32 characters, under bcrypt's 72.
  const password = randomBytes(24).toString('base64url');
  const secret = createTotpSecret();
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const secretEncrypted = encryptMfaSecret(secret);

  await client.query('BEGIN');
  try {
    const { rows } = await client.query<{ id: string; inserted: boolean }>(
      `INSERT INTO system_admins (email, password_hash, mfa_secret_encrypted, mfa_enabled_at, mfa_last_used_step)
       VALUES ($1, $2, $3, NOW(), NULL)
       ON CONFLICT (email) DO UPDATE
         SET password_hash = EXCLUDED.password_hash,
             mfa_secret_encrypted = EXCLUDED.mfa_secret_encrypted,
             mfa_enabled_at = EXCLUDED.mfa_enabled_at,
             mfa_last_used_step = NULL
       RETURNING id, (xmax = 0) AS inserted`,
      [QA_ADMIN_EMAIL, passwordHash, secretEncrypted],
    );
    // Old backup codes belong to the old secret.
    await client.query(`DELETE FROM system_admin_backup_codes WHERE system_admin_id = $1`, [rows[0].id]);
    // Written inside the transaction: if the file can't be written, the database keeps the old sign-in too.
    writeEnvFile({ QA_ADMIN_EMAIL, QA_ADMIN_PASSWORD: password, QA_ADMIN_TOTP_SECRET: secret });
    await client.query('COMMIT');
    out(`${rows[0].inserted ? 'created' : 'reset'} ${QA_ADMIN_EMAIL}`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  }
}

async function remove(client: Client): Promise<void> {
  // Backup codes go with it (ON DELETE CASCADE). Admin sign-ins are stateless tokens, so no session rows exist.
  const { rowCount } = await client.query(`DELETE FROM system_admins WHERE email = $1`, [QA_ADMIN_EMAIL]);
  fs.rmSync(ENV_FILE, { force: true });
  out(rowCount ? `deleted ${QA_ADMIN_EMAIL}` : `${QA_ADMIN_EMAIL} did not exist; local file removed if present`);
}

async function main() {
  const command = process.argv[2];
  if (command !== 'create' && command !== 'delete') fail('Usage: pnpm exec tsx db/qa/admin-qa.ts create|delete');

  let url: string;
  try {
    url = localDatabaseUrl();
  } catch (e) {
    fail((e as Error).message);
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  // An interrupted run ends the connection, which rolls an open transaction back.
  process.on('SIGINT', () => {
    void client.end().finally(() => fail('Interrupted. Run create again to be sure the file and the database match.'));
  });
  try {
    if (command === 'create') await create(client);
    else await remove(client);
  } finally {
    await client.end();
  }
}

main().catch((e: unknown) => fail(`admin-qa failed: ${(e as Error).message}`));
