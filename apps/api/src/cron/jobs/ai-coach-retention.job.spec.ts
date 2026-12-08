import { Logger } from '@nestjs/common';
import { AiCoachRetentionJob } from './ai-coach-retention.job';
import type { CronLockService } from '../shared/cron-lock.service';
import { BATCH_SIZE } from '../../config/cron.config';

function makeLock(acquired = true): jest.Mocked<CronLockService> {
  return {
    withLock: jest.fn(async (_key, _ttl, fn) => {
      if (acquired) await fn();
    }),
  } as unknown as jest.Mocked<CronLockService>;
}

const prisma = {
  aiCoachConversation: { findMany: jest.fn(), deleteMany: jest.fn() },
// eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

const NOW = new Date('2026-12-09T03:30:00Z');
const CUTOFF = new Date('2026-09-10T03:30:00Z'); // 90 days earlier

describe('AiCoachRetentionJob', () => {
  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(NOW);
  });
  afterEach(() => jest.useRealTimers());

  it('deletes chats whose last message is older than 90 days, in batches', async () => {
    const full = Array.from({ length: BATCH_SIZE }, (_, i) => ({ id: `c-${i}` }));
    prisma.aiCoachConversation.findMany.mockResolvedValueOnce(full).mockResolvedValueOnce([{ id: 'c-last' }]);
    prisma.aiCoachConversation.deleteMany.mockResolvedValueOnce({ count: BATCH_SIZE }).mockResolvedValueOnce({ count: 1 });

    const lock = makeLock();
    await new AiCoachRetentionJob(prisma, lock).run();

    expect(lock.withLock).toHaveBeenCalledWith('lock:cron:ai-coach-retention', 300, expect.any(Function));
    expect(prisma.aiCoachConversation.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { lastMessageAt: { lt: CUTOFF } }, take: BATCH_SIZE }),
    );
    expect(prisma.aiCoachConversation.deleteMany).toHaveBeenLastCalledWith({
      where: { id: { in: ['c-last'] }, lastMessageAt: { lt: CUTOFF } },
    });
    expect(prisma.aiCoachConversation.findMany).toHaveBeenCalledTimes(2);
  });

  it('does nothing when there is nothing old', async () => {
    prisma.aiCoachConversation.findMany.mockResolvedValue([]);
    await new AiCoachRetentionJob(prisma, makeLock()).run();
    expect(prisma.aiCoachConversation.deleteMany).not.toHaveBeenCalled();
  });

  it('skips all db work when the lock is held', async () => {
    await new AiCoachRetentionJob(prisma, makeLock(false)).run();
    expect(prisma.aiCoachConversation.findMany).not.toHaveBeenCalled();
  });

  it('logs and does not throw on a database error', async () => {
    prisma.aiCoachConversation.findMany.mockRejectedValue(new Error('db down'));
    await expect(new AiCoachRetentionJob(prisma, makeLock()).run()).resolves.toBeUndefined();
  });
});
