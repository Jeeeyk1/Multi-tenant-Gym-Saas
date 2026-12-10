import { GetPlatformStatsUseCase } from './get-platform-stats.use-case';
import type { AdminRepository } from '../../infrastructure/persistence/admin.repository';
import type { BillingRepository } from '../../../billing/infrastructure/persistence/billing.repository';

const repo = { getPlatformStats: jest.fn() } as unknown as jest.Mocked<AdminRepository>;
const billing = { getRevenueStats: jest.fn() } as unknown as jest.Mocked<BillingRepository>;

describe('GetPlatformStatsUseCase', () => {
  const useCase = new GetPlatformStatsUseCase(repo, billing);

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
});
