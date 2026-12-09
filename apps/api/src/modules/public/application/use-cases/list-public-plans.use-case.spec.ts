import { Prisma } from '@prisma/client';
import { ListPublicPlansUseCase, PUBLIC_PLANS_CACHE_KEY, PUBLIC_PLANS_TTL_SECONDS } from './list-public-plans.use-case';
import type { CacheService } from '../../../../common/cache/cache.service';
import type { PublicRepository } from '../../infrastructure/persistence/public.repository';

const row = {
  id: 'plan-1',
  name: 'Standard',
  description: 'For established neighborhood gyms.',
  priceMonthly: new Prisma.Decimal('3999.00'),
  priceYearly: new Prisma.Decimal('39990.00'),
  memberLimit: 200,
  features: ['Renewals'],
  isPopular: true,
};

describe('ListPublicPlansUseCase', () => {
  const repo = { listActivePlans: jest.fn() } as unknown as jest.Mocked<PublicRepository>;
  const cache = { wrap: jest.fn() } as unknown as jest.Mocked<CacheService>;
  let useCase: ListPublicPlansUseCase;

  beforeEach(() => {
    jest.clearAllMocks();
    useCase = new ListPublicPlansUseCase(repo, cache);
    // Behave like a cache miss: run the loader.
    cache.wrap.mockImplementation((_key, _ttl, compute) => compute());
  });

  it('reads the active plans through the cache with prices as strings', async () => {
    repo.listActivePlans.mockResolvedValue([row, { ...row, id: 'plan-2', priceYearly: null }] as never);

    const plans = await useCase.execute();

    expect(cache.wrap).toHaveBeenCalledWith(PUBLIC_PLANS_CACHE_KEY, PUBLIC_PLANS_TTL_SECONDS, expect.any(Function));
    expect(plans[0]).toEqual({ ...row, priceMonthly: '3999', priceYearly: '39990' });
    expect(plans[1].priceYearly).toBeNull();
  });

  it('serves a cached list without touching the database', async () => {
    const cached = [{ ...row, priceMonthly: '3999', priceYearly: '39990' }];
    cache.wrap.mockResolvedValue(cached as never);

    await expect(useCase.execute()).resolves.toBe(cached);
    expect(repo.listActivePlans).not.toHaveBeenCalled();
  });
});
