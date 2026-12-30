import Redis from 'ioredis';
import { Client } from 'pg';
import { integrationTargets } from './test-env';

/** Once per run, after the last file: this run's Redis keys deleted, and its own local database dropped. */
export default async function globalTeardown(): Promise<void> {
  const { databaseUrl, redisUrl, redisKeyPrefix, runDatabase } = integrationTargets();

  const redis = new Redis(redisUrl, { lazyConnect: true });
  await redis.connect();
  try {
    // Only keys under this run's prefix; other runs' keys in db 15 are left alone.
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, 'MATCH', `${redisKeyPrefix}*`, 'COUNT', 1000);
      if (keys.length > 0) await redis.del(...keys);
      cursor = next;
    } while (cursor !== '0');
  } finally {
    await redis.quit();
  }

  if (!runDatabase) return; // CI's TEST_DATABASE_URL: the service container goes away with the job.
  const admin = new URL(databaseUrl);
  const dbName = admin.pathname.slice(1);
  admin.pathname = '/postgres';
  const client = new Client({ connectionString: admin.toString() });
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  } finally {
    await client.end();
  }
}
