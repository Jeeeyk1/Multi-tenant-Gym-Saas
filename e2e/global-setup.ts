import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomBytes, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import Redis from 'ioredis';
import { Client } from 'pg';
import { DEV_GYM, e2eTargets, STATE_DIR } from './support/env';

/** What global setup made for this run. Tests read it with readFixtures(). */
export interface Fixtures {
  tag: string;
  admin: { email: string; password: string };
  /** Reported chat messages: one to dismiss, one to remove. */
  reports: { dismiss: string; remove: string };
  /** An open invoice the web billing page lists, and one with a submitted payment for the admin to verify. */
  invoices: { open: string; awaitingVerification: string };
  /** A membership plan with a random id. The seeded plan's fixed id fails the API's UUID check. */
  plan: { name: string; label: string };
}

export const FIXTURES_FILE = path.join(STATE_DIR, 'fixtures.json');

// The 24 extra dev members (005_dev_fixtures_members.sql): ids 00000000-0000-0000-0001-0000000000NN.
const REPORTED_SENDER = '00000000-0000-0000-0001-000000000024';

/**
 * Adds what the flows need on top of the dev fixtures, tagged per run so a rerun without a fresh database still
 * finds its own records: a system admin with a random password and no authenticator yet, two reported chat
 * messages, two invoices and a membership plan. The admin's password only lives in the gitignored .state folder.
 *
 * Then empties the suite's Redis db: the API caches some reads (membership plans), and a cache from an earlier
 * run would hide the rows added here. It also resets the sign-in rate limits.
 */
export default async function globalSetup(): Promise<void> {
  const { databaseUrl, redisUrl } = e2eTargets();
  const tag = randomBytes(3).toString('hex').toUpperCase();
  const admin = { email: `e2e-admin-${tag.toLowerCase()}@e2e.test`, password: randomBytes(18).toString('base64url') };

  const db = new Client({ connectionString: databaseUrl });
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query('INSERT INTO system_admins (email, password_hash) VALUES ($1, $2)', [
      admin.email,
      await bcrypt.hash(admin.password, 10),
    ]);

    const reportOn = async (content: string, reason: string): Promise<void> => {
      const messageId = randomUUID();
      await db.query(
        `INSERT INTO messages (id, conversation_id, sender_id, type, content) VALUES ($1, $2, $3, 'TEXT', $4)`,
        [messageId, DEV_GYM.conversationId, REPORTED_SENDER, content],
      );
      await db.query(
        `INSERT INTO message_reports (gym_id, message_id, reporter_user_id, reason) VALUES ($1, $2, $3, $4)`,
        [DEV_GYM.id, messageId, DEV_GYM.memberUserId, reason],
      );
    };
    const reports = { dismiss: `E2E ${tag} message to keep`, remove: `E2E ${tag} message to remove` };
    await reportOn(reports.dismiss, 'OTHER');
    await reportOn(reports.remove, 'SPAM');

    // The label as the register form shows it (the portal's formatPeso). Written out rather than imported, so the
    // suite also catches an unintended change to how prices are shown.
    const plan = { name: `E2E Monthly ${tag}`, label: `E2E Monthly ${tag} · 30d · ₱1,000.00` };
    await db.query(
      `INSERT INTO membership_plans (gym_id, name, type, price, duration_days, is_active)
       VALUES ($1, $2, 'MONTHLY', 1000, 30, true)`,
      [DEV_GYM.id, plan.name],
    );

    const invoices = { open: `INV-E2E-${tag}-OPEN`, awaitingVerification: `INV-E2E-${tag}-PAID` };
    const subscription = await db.query<{ id: string }>(
      'SELECT id FROM subscriptions WHERE organization_id = $1 ORDER BY created_at LIMIT 1',
      [DEV_GYM.orgId],
    );
    const subscriptionId = subscription.rows[0]?.id ?? null;
    await db.query(
      `INSERT INTO invoices (organization_id, subscription_id, invoice_number, status, amount, due_at)
       VALUES ($1, $2, $3, 'OPEN', 1299, now() + interval '7 days')`,
      [DEV_GYM.orgId, subscriptionId, invoices.open],
    );
    await db.query(
      `INSERT INTO invoices (organization_id, subscription_id, invoice_number, status, amount, due_at,
                             payment_method, payment_reference, payment_submitted_at)
       VALUES ($1, $2, $3, 'AWAITING_VERIFICATION', 1299, now() + interval '7 days', 'GCASH', $4, now())`,
      [DEV_GYM.orgId, subscriptionId, invoices.awaitingVerification, `E2E-REF-${tag}`],
    );
    await db.query('COMMIT');

    const fixtures: Fixtures = { tag, admin, reports, invoices, plan };
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(FIXTURES_FILE, JSON.stringify(fixtures, null, 2), { mode: 0o600 });
  } catch (err) {
    await db.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    await db.end();
  }

  const redis = new Redis(redisUrl, { lazyConnect: true });
  await redis.connect();
  try {
    await redis.flushdb(); // only the suite's own logical db (see support/env.ts)
  } finally {
    await redis.quit();
  }
}

export function readFixtures(): Fixtures {
  return JSON.parse(fs.readFileSync(FIXTURES_FILE, 'utf8')) as Fixtures;
}
