/**
 * reset-admin-mfa.ts
 *
 * Recovery for a system admin who lost their authenticator and their backup codes.
 * Clears the admin's authenticator secret and backup codes, so their next sign-in
 * asks them to set up an authenticator again (password still required). Their open admin
 * sessions end too (the session_version trigger from migration 0077).
 *
 * Usage: pnpm db:reset-admin-mfa admin@example.com
 *
 * Run it only after confirming the request really comes from that admin.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import { Client } from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function run(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error('Usage: pnpm db:reset-admin-mfa <admin email>');
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string }>(
      `UPDATE system_admins
          SET mfa_secret_encrypted = NULL, mfa_enabled_at = NULL, mfa_last_used_step = NULL
        WHERE lower(email) = $1
        RETURNING id`,
      [email],
    );
    if (rows.length === 0) {
      await client.query('ROLLBACK');
      console.error(`No system admin with email ${email}.`);
      process.exitCode = 1;
      return;
    }
    const { rowCount } = await client.query('DELETE FROM system_admin_backup_codes WHERE system_admin_id = $1', [rows[0].id]);
    await client.query('COMMIT');
    console.log(`Authenticator cleared for ${email} (${rowCount ?? 0} backup codes removed). They set it up again at next sign-in.`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

run().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
