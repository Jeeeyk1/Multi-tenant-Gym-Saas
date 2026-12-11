import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../common/redis/redis.service';

@Injectable()
export class CronLockService {
  private readonly logger = new Logger(CronLockService.name);

  constructor(private readonly redis: RedisService) {}

  /**
   * Run `fn` under a distributed Redis lock.
   * Logs a skip message if the lock is already held by another instance.
   *
   * `holdUntilExpiry`: keep the lock until its TTL runs out instead of releasing it when `fn`
   * finishes. Use it for work that isn't idempotent (push notifications), so another instance
   * whose timer fires just after this one finished doesn't run it a second time.
   */
  async withLock(
    key: string,
    ttlSeconds: number,
    fn: () => Promise<void>,
    options: { holdUntilExpiry?: boolean } = {},
  ): Promise<void> {
    const token = await this.redis.acquireLock(key, ttlSeconds);
    if (!token) {
      this.logger.log(`${key} — lock already held, skipping`);
      return;
    }
    try {
      await fn();
    } finally {
      // Compare-and-delete: if the work outlived the TTL and another instance took the lock, theirs stays.
      if (!options.holdUntilExpiry) await this.redis.releaseLock(key, token);
    }
  }
}
