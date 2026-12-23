import { AutoSuspendJob } from './auto-suspend.job';
import type { CronLockService } from '../shared/cron-lock.service';

function makeLock(acquired = true): jest.Mocked<CronLockService> {
  return {
    withLock: jest.fn(async (_key, _ttl, fn) => {
      if (acquired) await fn();
    }),
  } as unknown as jest.Mocked<CronLockService>;
}

const mockPrisma = {
  gymMember: {
    findMany: jest.fn(),
    updateMany: jest.fn(),
  },
// eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

// Member expired 4 months ago, gym threshold = 3 months → should suspend
function expiredMember(monthsAgo: number, autoSuspendMonths = 3) {
  const expiry = new Date();
  expiry.setMonth(expiry.getMonth() - monthsAgo);
  return { id: `m-${monthsAgo}`, expiryDate: expiry, gym: { autoSuspendMonths, timezone: 'Asia/Manila' } };
}

/** An EXPIRED member whose membership ended on `isoDate` (a DATE column: UTC midnight). */
const endedOn = (id: string, isoDate: string, timezone = 'Asia/Manila') => ({
  id,
  expiryDate: new Date(`${isoDate}T00:00:00Z`),
  gym: { autoSuspendMonths: 3, timezone },
});

describe('AutoSuspendJob', () => {
  beforeEach(() => jest.resetAllMocks());

  it('suspends EXPIRED members past the gym threshold', async () => {
    const batch = [
      expiredMember(4), // 4 months ago, threshold 3 → suspend
      expiredMember(1), // 1 month ago, threshold 3 → skip
    ];
    mockPrisma.gymMember.findMany.mockResolvedValue(batch as any);
    mockPrisma.gymMember.updateMany.mockResolvedValue({ count: 1 } as any);

    const job = new AutoSuspendJob(mockPrisma, makeLock());
    await job.run();

    expect(mockPrisma.gymMember.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [`m-4`] } },
        data: expect.objectContaining({ status: 'SUSPENDED' }),
      }),
    );
  });

  it('skips updateMany when no members meet the threshold', async () => {
    mockPrisma.gymMember.findMany.mockResolvedValue([expiredMember(1)] as any);

    const job = new AutoSuspendJob(mockPrisma, makeLock());
    await job.run();

    expect(mockPrisma.gymMember.updateMany).not.toHaveBeenCalled();
  });

  it('skips all db work when lock is already held', async () => {
    const job = new AutoSuspendJob(mockPrisma, makeLock(false));
    await job.run();

    expect(mockPrisma.gymMember.findMany).not.toHaveBeenCalled();
  });

  it('does nothing when no EXPIRED members exist', async () => {
    mockPrisma.gymMember.findMany.mockResolvedValue([] as any);

    const job = new AutoSuspendJob(mockPrisma, makeLock());
    await job.run();

    expect(mockPrisma.gymMember.updateMany).not.toHaveBeenCalled();
  });

  it('pages past a full batch of members still inside the suspend window', async () => {
    const recent = Array.from({ length: 100 }, (_, i) => ({ ...expiredMember(1), id: `m-${i}` }));
    mockPrisma.gymMember.findMany
      .mockResolvedValueOnce(recent as any)
      .mockResolvedValueOnce([{ ...expiredMember(4), id: 'm-old' }] as any);
    mockPrisma.gymMember.updateMany.mockResolvedValue({ count: 1 } as any);

    const job = new AutoSuspendJob(mockPrisma, makeLock());
    await job.run();

    expect(mockPrisma.gymMember.findMany).toHaveBeenCalledTimes(2);
    expect(mockPrisma.gymMember.findMany.mock.calls[1][0].where).toEqual({
      status: 'EXPIRED',
      id: { gt: 'm-99' },
    });
    expect(mockPrisma.gymMember.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: ['m-old'] } } }),
    );
  });

  describe("counts months from the gym's today", () => {
    // 01:30 on 24 Dec in Manila; the UTC (server) date is still 23 Dec. Three months back is 24 Sep in Manila.
    beforeEach(() => {
      jest.useFakeTimers({ now: new Date('2026-12-23T17:30:00Z'), doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    });
    afterEach(() => jest.useRealTimers());

    it('suspends a membership that ended three months before the gym\'s date, not the server\'s', async () => {
      mockPrisma.gymMember.findMany.mockResolvedValue([
        endedOn('m-sep24', '2026-09-24'), // exactly 3 months before Manila's 24 Dec: suspend
        endedOn('m-sep25', '2026-09-25'), // a day short: stays EXPIRED
        endedOn('m-utc', '2026-09-24', 'UTC'), // a UTC gym is still on 23 Dec: a day short
        endedOn('m-bad', '2026-01-01', 'Garbage'), // unreadable zone: skipped
      ] as any);
      mockPrisma.gymMember.updateMany.mockResolvedValue({ count: 1 } as any);

      await new AutoSuspendJob(mockPrisma, makeLock()).run();

      expect(mockPrisma.gymMember.findMany.mock.calls[0][0].select.gym).toEqual({
        select: { autoSuspendMonths: true, timezone: true },
      });
      expect(mockPrisma.gymMember.updateMany).toHaveBeenCalledTimes(1);
      expect(mockPrisma.gymMember.updateMany.mock.calls[0][0].where).toEqual({ id: { in: ['m-sep24'] } });
    });
  });
});
