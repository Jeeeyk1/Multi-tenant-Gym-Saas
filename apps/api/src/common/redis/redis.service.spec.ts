import type { ConfigService } from '@nestjs/config';
import { RedisService } from './redis.service';

describe('RedisService lock', () => {
  const client = { set: jest.fn(), eval: jest.fn() };
  const service = new RedisService({} as ConfigService);
  (service as unknown as { client: typeof client }).client = client;

  beforeEach(() => jest.clearAllMocks());

  it('takes the lock with a random owner token', async () => {
    client.set.mockResolvedValue('OK');
    const token = await service.acquireLock('lock:cron:x', 60);
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    expect(client.set).toHaveBeenCalledWith('lock:cron:x', token, 'EX', 60, 'NX');
  });

  it('returns null when another instance holds it', async () => {
    client.set.mockResolvedValue(null);
    await expect(service.acquireLock('lock:cron:x', 60)).resolves.toBeNull();
  });

  it("releases only its own lock (compare-and-delete in one script)", async () => {
    await service.releaseLock('lock:cron:x', 'mine');
    const [script, numKeys, key, token] = client.eval.mock.calls[0];
    expect(script).toContain("redis.call('GET', KEYS[1]) == ARGV[1]");
    expect([numKeys, key, token]).toEqual([1, 'lock:cron:x', 'mine']);
  });
});
