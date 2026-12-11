import type { RedisService } from '../redis/redis.service';
import { RateLimiterService } from './rate-limiter.service';

const client = {
  eval: jest.fn(),
  set: jest.fn().mockResolvedValue('OK'),
  exists: jest.fn(),
  del: jest.fn().mockResolvedValue(1),
};
const redis = { getClient: () => client } as unknown as RedisService;

describe('RateLimiterService', () => {
  let service: RateLimiterService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new RateLimiterService(redis);
  });

  it('increments and sets the expiry in a single script call', async () => {
    client.eval.mockResolvedValue(1);

    await expect(service.increment('k', 60)).resolves.toBe(1);
    expect(client.eval).toHaveBeenCalledTimes(1);
    const [script, numKeys, key, window] = client.eval.mock.calls[0];
    expect(script).toContain("redis.call('INCR', KEYS[1])");
    expect(script).toContain("redis.call('EXPIRE', KEYS[1], ARGV[1])");
    expect([numKeys, key, window]).toEqual([1, 'k', 60]);
  });

  it('hit is within the limit up to and including the limit', async () => {
    client.eval.mockResolvedValueOnce(10).mockResolvedValueOnce(11);

    await expect(service.hit('k', 10, 60)).resolves.toBe(true);
    await expect(service.hit('k', 10, 60)).resolves.toBe(false);
  });

  it('blocks, checks and resets keys', async () => {
    await service.block('lock', 900);
    expect(client.set).toHaveBeenCalledWith('lock', '1', 'EX', 900);

    client.exists.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await expect(service.isBlocked('lock')).resolves.toBe(true);
    await expect(service.isBlocked('lock')).resolves.toBe(false);

    await service.reset('lock');
    expect(client.del).toHaveBeenCalledWith('lock');
  });

  it('undo decrements only an existing counter, in one script call', async () => {
    client.eval.mockResolvedValue(0);
    await service.undo('k');
    const [script, numKeys, key] = client.eval.mock.calls[0];
    expect(script).toContain("redis.call('EXISTS', KEYS[1])");
    expect(script).toContain("redis.call('DECR', KEYS[1])");
    expect([numKeys, key]).toEqual([1, 'k']);
  });
});
