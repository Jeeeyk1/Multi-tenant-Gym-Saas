import { GetPlatformStatsUseCase } from './get-platform-stats.use-case';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import type { BillingRepository } from '../../../billing/infrastructure/persistence/billing.repository';
import type { ConfigService } from '@nestjs/config';

const repo = { getPlatformStats: jest.fn() } as unknown as jest.Mocked<AdminRepository>;
const billing = { getRevenueStats: jest.fn() } as unknown as jest.Mocked<BillingRepository>;

const configWith = (values: Record<string, string>) =>
  ({ get: jest.fn((key: string, fallback?: string) => values[key] ?? fallback) }) as unknown as ConfigService;

describe('GetPlatformStatsUseCase', () => {
  const useCase = new GetPlatformStatsUseCase(repo, billing, configWith({}));

  beforeEach(() => jest.clearAllMocks());

  it('names the counts in the order the repository returns them and adds revenue', async () => {
    repo.getPlatformStats.mockResolvedValue([12, 340, 55, 10, 400] as never);
    billing.getRevenueStats.mockResolvedValue({ mrr: 25000, revenueThisMonth: 18000 } as never);

    await expect(useCase.execute()).resolves.toEqual({
      totalGyms: 12,
      totalMembers: 340,
      checkInsToday: 55,
      activeGyms: 10,
      totalUsers: 400,
      mrr: 25000,
      revenueThisMonth: 18000,
    });
  });

  describe('revenue this month', () => {
    beforeEach(() => {
      repo.getPlatformStats.mockResolvedValue([0, 0, 0, 0, 0] as never);
      billing.getRevenueStats.mockResolvedValue({ mrr: 0, revenueThisMonth: 0 } as never);
    });

    it("starts on the 1st in the platform zone (Asia/Manila by default) when UTC is still in last month", async () => {
      // 01:30 on 1 Jan 2027 in Manila is 17:30 on 31 Dec UTC: the server's month is still December.
      await useCase.execute(new Date('2026-12-31T17:30:00Z'));
      expect(billing.getRevenueStats).toHaveBeenCalledWith(new Date('2026-12-31T16:00:00Z'));
    });

    it('starts on the 1st at Manila midnight mid-month too', async () => {
      await useCase.execute(new Date('2026-12-23T17:30:00Z'));
      expect(billing.getRevenueStats).toHaveBeenCalledWith(new Date('2026-11-30T16:00:00Z'));
    });

    it('uses PLATFORM_TIMEZONE when it is set', async () => {
      const utc = new GetPlatformStatsUseCase(repo, billing, configWith({ PLATFORM_TIMEZONE: 'UTC' }));
      await utc.execute(new Date('2026-12-31T17:30:00Z'));
      expect(billing.getRevenueStats).toHaveBeenCalledWith(new Date('2026-12-01T00:00:00Z'));
    });
  });
});
