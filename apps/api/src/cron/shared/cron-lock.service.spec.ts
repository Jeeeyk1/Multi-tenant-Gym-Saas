import { CronLockService } from './cron-lock.service';
import type { RedisService } from '../../common/redis/redis.service';

function makeRedis(acquired = true): jest.Mocked<Pick<RedisService, 'acquireLock' | 'releaseLock'>> {
  return {
    acquireLock: jest.fn().mockResolvedValue(acquired ? 'owner-token' : null),
    releaseLock: jest.fn().mockResolvedValue(undefined),
  };
}

describe('CronLockService', () => {
  it('runs the work and releases the lock', async () => {
    const redis = makeRedis();
    const fn = jest.fn().mockResolvedValue(undefined);

    await new CronLockService(redis as unknown as RedisService).withLock('lock:cron:x', 60, fn);

    expect(redis.acquireLock).toHaveBeenCalledWith('lock:cron:x', 60);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(redis.releaseLock).toHaveBeenCalledWith('lock:cron:x', 'owner-token');
  });

  it('skips the work when another instance holds the lock', async () => {
    const redis = makeRedis(false);
    const fn = jest.fn();

    await new CronLockService(redis as unknown as RedisService).withLock('lock:cron:x', 60, fn);

    expect(fn).not.toHaveBeenCalled();
    expect(redis.releaseLock).not.toHaveBeenCalled();
  });

  it('keeps the lock until it expires when holdUntilExpiry is set', async () => {
    const redis = makeRedis();
    const fn = jest.fn().mockResolvedValue(undefined);

    await new CronLockService(redis as unknown as RedisService).withLock('lock:cron:x', 60, fn, {
      holdUntilExpiry: true,
    });

    expect(fn).toHaveBeenCalledTimes(1);
    expect(redis.releaseLock).not.toHaveBeenCalled();
  });

  it('releases the lock when the work throws', async () => {
    const redis = makeRedis();
    const fn = jest.fn().mockRejectedValue(new Error('boom'));

    await expect(
      new CronLockService(redis as unknown as RedisService).withLock('lock:cron:x', 60, fn),
    ).rejects.toThrow('boom');
    expect(redis.releaseLock).toHaveBeenCalledWith('lock:cron:x', 'owner-token');
  });
});
