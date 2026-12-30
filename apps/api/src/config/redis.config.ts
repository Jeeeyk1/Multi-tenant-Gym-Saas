import { registerAs } from '@nestjs/config';

export const redisConfig = registerAs('redis', () => ({
  url: process.env.REDIS_URL,
  /** Prepended to every key this app writes. Empty in production; the integration suite gives each run its own. */
  keyPrefix: process.env.REDIS_KEY_PREFIX ?? '',
}));
