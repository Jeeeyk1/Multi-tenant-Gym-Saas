import { MembershipExpiryJob } from './membership-expiry.job';
import type { CronLockService } from '../shared/cron-lock.service';

// withLock mock that invokes fn (lock acquired)
function makeLock(acquired = true): jest.Mocked<CronLockService> {
  return {
    withLock: jest.fn(async (_key, _ttl, fn) => {
      if (acquired) await fn();
    }),
  } as unknown as jest.Mocked<CronLockService>;
}

const mockPrisma = {
  $executeRaw: jest.fn(),
// eslint-disable-next-line @typescript-eslint/no-explicit-any
} as any;

/** The SQL text of the nth $executeRaw call (a tagged template: the strings, then the values). */
const sqlOf = (call: number) => (mockPrisma.$executeRaw.mock.calls[call][0] as TemplateStringsArray).join('?');
const valuesOf = (call: number) => mockPrisma.$executeRaw.mock.calls[call].slice(1);

describe('MembershipExpiryJob', () => {
  beforeEach(() => jest.resetAllMocks());

  it("expires ACTIVE memberships whose expiry date is before each gym's local date, not the server's", async () => {
    mockPrisma.$executeRaw.mockResolvedValueOnce(2);
    const now = new Date('2026-12-22T16:30:00Z'); // 00:30 Manila, Dec 23

    const job = new MembershipExpiryJob(mockPrisma, makeLock());
    await expect(job.expire(now)).resolves.toBe(2);

    expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(1);
    const sql = sqlOf(0);
    expect(sql).toContain('FROM gyms g');
    expect(sql).toContain('(?::timestamptz AT TIME ZONE g.timezone)::date');
    // Only a zone Postgres knows is converted, so one bad gyms.timezone can't fail the statement for every gym.
    expect(sql).toContain('CASE WHEN g.timezone IN (SELECT name FROM pg_timezone_names)');
    expect(sql).not.toMatch(/CURRENT_DATE|now\(\)::date/);
    expect(valuesOf(0)).toEqual(expect.arrayContaining(['EXPIRED', 'ACTIVE', now, 100]));
  });

  it('loops while a full batch was expired', async () => {
    mockPrisma.$executeRaw.mockResolvedValueOnce(100).mockResolvedValueOnce(100).mockResolvedValueOnce(7);

    const job = new MembershipExpiryJob(mockPrisma, makeLock());
    await expect(job.expire(new Date())).resolves.toBe(207);
    expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(3);
  });

  it('runs under the lock with the current time', async () => {
    mockPrisma.$executeRaw.mockResolvedValueOnce(0);

    const job = new MembershipExpiryJob(mockPrisma, makeLock());
    await job.run();
    expect(mockPrisma.$executeRaw).toHaveBeenCalledTimes(1);
  });

  it('skips all db work when lock is already held', async () => {
    const job = new MembershipExpiryJob(mockPrisma, makeLock(false));
    await job.run();
    expect(mockPrisma.$executeRaw).not.toHaveBeenCalled();
  });

  it('logs and swallows a database error', async () => {
    mockPrisma.$executeRaw.mockRejectedValueOnce(new Error('db down'));
    const job = new MembershipExpiryJob(mockPrisma, makeLock());
    await expect(job.run()).resolves.toBeUndefined();
  });
});
