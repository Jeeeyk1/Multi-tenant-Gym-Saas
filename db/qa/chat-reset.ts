/**
 * chat-reset.ts
 *
 * Local QA helper: puts DEVGYM's community chat into the state the chat-community Maestro flows expect.
 *
 *   pnpm exec tsx db/qa/chat-reset.ts
 *
 * - Makes sure two QA channels exist: "QA Open" (anyone can join) and "QA Approval" (staff approve new members).
 * - Takes the fixture member out of both and removes their join requests, so the flows can join and request again.
 * - Removes the fixture member's blocks, so every seeded message shows, and their reports, so reporting is new.
 * - Clears the fixture member's community rules acceptance, so the rules sheet shows before their first post.
 * - Deletes messages starting with "QA " (and deleted ones) that the fixture member or staff posted in earlier runs, so General's latest 50 messages still include the seeded ones from other members.
 *
 * Writes the database directly; the API doesn't need to be running. Refuses to run against anything that is not a
 * local database.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';
import { Client } from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
const GYM_CODE = process.env.QA_GYM_CODE ?? 'DEVGYM';
const MEMBER_EMAIL = process.env.QA_EMAIL ?? 'member@devgym.com';
const STAFF_EMAIL = process.env.QA_STAFF_EMAIL ?? 'staff@devgym.com';
const QA_CHANNELS = [
  { name: 'QA Open', description: 'QA channel anyone can join', requiresApproval: false },
  { name: 'QA Approval', description: 'QA channel where staff approve new members', requiresApproval: true },
];
const QA_MESSAGE_PREFIX = 'QA %';

const out = (line: string) => process.stdout.write(`${line}\n`);

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

async function userId(client: Client, email: string): Promise<string> {
  const { rows } = await client.query<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [email]);
  return rows[0]?.id ?? fail(`No user ${email}. Seed the dev fixtures first.`);
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) fail('DATABASE_URL is not set.');
  if (!LOCAL_HOSTS.has(new URL(url).hostname)) fail('Refusing to run: DATABASE_URL is not a local database.');

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const gym = await client.query<{ id: string }>(`SELECT id FROM gyms WHERE code = $1`, [GYM_CODE]);
    const gymId = gym.rows[0]?.id ?? fail(`No gym ${GYM_CODE}. Seed the dev fixtures first.`);
    const memberId = await userId(client, MEMBER_EMAIL);
    const staffId = await userId(client, STAFF_EMAIL);

    await client.query('BEGIN');
    const channelIds: string[] = [];
    for (const channel of QA_CHANNELS) {
      const existing = await client.query<{ id: string }>(
        `SELECT id FROM conversations WHERE gym_id = $1 AND type = 'COMMUNITY' AND lower(name) = lower($2)`,
        [gymId, channel.name],
      );
      let id = existing.rows[0]?.id;
      if (id) {
        await client.query(
          `UPDATE conversations SET requires_approval = $2, archived_at = NULL, updated_at = NOW() WHERE id = $1`,
          [id, channel.requiresApproval],
        );
      } else {
        const created = await client.query<{ id: string }>(
          `INSERT INTO conversations (gym_id, type, name, description, is_default, requires_approval, created_by)
           VALUES ($1, 'COMMUNITY', $2, $3, false, $4, $5) RETURNING id`,
          [gymId, channel.name, channel.description, channel.requiresApproval, staffId],
        );
        id = created.rows[0].id;
      }
      channelIds.push(id);
    }

    const left = await client.query(
      `DELETE FROM conversation_members WHERE user_id = $1 AND conversation_id = ANY($2)`,
      [memberId, channelIds],
    );
    const requests = await client.query(
      `DELETE FROM conversation_join_requests WHERE user_id = $1 AND conversation_id = ANY($2)`,
      [memberId, channelIds],
    );
    const blocks = await client.query(`DELETE FROM user_blocks WHERE blocker_user_id = $1`, [memberId]);
    const reports = await client.query(`DELETE FROM message_reports WHERE reporter_user_id = $1`, [memberId]);
    await client.query(`UPDATE users SET community_rules_version = NULL, updated_at = NOW() WHERE id = $1`, [memberId]);
    const qaMessages = `SELECT m.id FROM messages m JOIN conversations c ON c.id = m.conversation_id
                         WHERE c.gym_id = $1 AND m.sender_id = ANY($2) AND (m.content LIKE $3 OR m.is_deleted)`;
    const params = [gymId, [memberId, staffId], QA_MESSAGE_PREFIX];
    // Reports, reactions and reads go with the message (ON DELETE CASCADE); replies keep a null reply_to_id.
    const messages = await client.query(`DELETE FROM messages WHERE id IN (${qaMessages})`, params);
    await client.query('COMMIT');

    out(
      `  chat reset: QA channels ready, left ${left.rowCount}, ${requests.rowCount} join requests, ` +
        `${blocks.rowCount} blocks, ${reports.rowCount} reports and ${messages.rowCount} QA messages removed, community rules not accepted`,
    );
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    fail(`chat-reset failed: ${(e as Error).message}`);
  } finally {
    await client.end();
  }
}

void main();
