import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { randomBytes } from 'node:crypto';

/** Deletes the lock only while it still holds the caller's token. */
const RELEASE_LOCK_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client!: Redis;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const url = this.configService.getOrThrow<string>('redis.url');

    this.client = new Redis(url, {
      // Applied by ioredis to every key argument (including Lua KEYS), not to KEYS/SCAN patterns.
      keyPrefix: this.configService.get<string>('redis.keyPrefix') || undefined,
      // Retry connection up to 3 times before giving up on startup
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });

    this.client.on('error', (err) => {
      this.logger.error('Redis connection error', err.message);
    });

    await this.client.connect();
    this.logger.log('Redis connection established');
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit();
  }

  getClient(): Redis {
    return this.client;
  }

  /**
   * Acquire a distributed lock using Redis SET NX EX with a random owner token.
   * Returns the token if the lock was acquired (pass it to releaseLock), null if already held.
   *
   * Used by cron jobs to prevent duplicate execution across instances.
   *
   * @param key   Lock key — use format 'lock:cron:<job-name>'
   * @param ttl   Lock TTL in seconds (must exceed max expected job duration)
   */
  async acquireLock(key: string, ttl: number): Promise<string | null> {
    const token = randomBytes(16).toString('hex');
    const result = await this.client.set(key, token, 'EX', ttl, 'NX');
    return result === 'OK' ? token : null;
  }

  /**
   * Release a distributed lock, only if `token` still owns it (compare-and-delete in one script).
   * If the lock expired and another instance took it, that instance's lock is left alone.
   */
  async releaseLock(key: string, token: string): Promise<void> {
    await this.client.eval(RELEASE_LOCK_SCRIPT, 1, key, token);
  }

  /**
   * Execute a function under a distributed lock.
   * If the lock cannot be acquired, fn is skipped silently.
   *
   * @param key   Lock key
   * @param ttl   Lock TTL in seconds
   * @param fn    Work to perform under the lock
   */
  async withLock(key: string, ttl: number, fn: () => Promise<void>): Promise<void> {
    const token = await this.acquireLock(key, ttl);
    if (!token) return;

    try {
      await fn();
    } finally {
      await this.releaseLock(key, token);
    }
  }
}
