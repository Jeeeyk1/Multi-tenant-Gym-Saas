import { Injectable } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

/**
 * Increments the counter and sets its expiry in one atomic step. The expiry is also
 * set when the key somehow has none (TTL -1), so a counter can never live forever.
 */
const INCREMENT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('TTL', KEYS[1]) == -1 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return count
`;

/** Takes one back, but never creates the key (an expired window stays gone) or goes below zero. */
const UNDO_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 1 and tonumber(redis.call('GET', KEYS[1])) > 0 then
  return redis.call('DECR', KEYS[1])
end
return 0
`;

@Injectable()
export class RateLimiterService {
  constructor(private readonly redis: RedisService) {}

  /** Fixed-window counter. Returns true if the hit is within the limit. */
  async hit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
    const count = await this.increment(key, windowSeconds);
    return count <= limit;
  }

  /** Adds one to a fixed-window counter and returns the new count. */
  async increment(key: string, windowSeconds: number): Promise<number> {
    const count = await this.redis.getClient().eval(INCREMENT_SCRIPT, 1, key, windowSeconds);
    return Number(count);
  }

  /** Takes back one `increment` (e.g. a reserved attempt that turned out not to count). */
  async undo(key: string): Promise<void> {
    await this.redis.getClient().eval(UNDO_SCRIPT, 1, key);
  }

  /** Marks `key` as blocked for `seconds`. */
  async block(key: string, seconds: number): Promise<void> {
    await this.redis.getClient().set(key, '1', 'EX', seconds);
  }

  async isBlocked(key: string): Promise<boolean> {
    return (await this.redis.getClient().exists(key)) === 1;
  }

  async reset(key: string): Promise<void> {
    await this.redis.getClient().del(key);
  }
}
