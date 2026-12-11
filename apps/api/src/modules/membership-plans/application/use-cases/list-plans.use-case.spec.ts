import { ListPlansUseCase } from './list-plans.use-case';
import { Permission } from '../../../../common/enums';
import { PLANS_TTL_SECONDS, plansCacheKey } from '../plans-cache';
import type { MembershipPlansRepository } from '../../infrastructure/persistence/membership-plans.repository';
import type { CacheService } from '../../../../common/cache/cache.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listByGym: jest.fn() } as unknown as jest.Mocked<MembershipPlansRepository>;
const cache = { wrap: jest.fn() } as unknown as jest.Mocked<CacheService>;
const caller = (permissions: string[] = [Permission.PLANS_VIEW]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

describe('ListPlansUseCase (membership plans)', () => {
  const useCase = new ListPlansUseCase(repo, cache);

  beforeEach(() => {
    jest.clearAllMocks();
    cache.wrap.mockImplementation(((_key: string, _ttl: number, load: () => Promise<unknown>) => load()) as never);
    repo.listByGym.mockResolvedValue([{ id: 'plan-1' }] as never);
  });

  it("lists the gym's plans through the cache key the plan writes clear", async () => {
    await expect(useCase.execute('gym-1', caller())).resolves.toEqual([{ id: 'plan-1' }]);
    expect(cache.wrap).toHaveBeenCalledWith(plansCacheKey('gym-1'), PLANS_TTL_SECONDS, expect.any(Function));
    expect(repo.listByGym).toHaveBeenCalledWith('gym-1');
  });

  it('refuses a caller without plans.view, and another gym', async () => {
    await expect(useCase.execute('gym-1', caller([]))).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    await expect(useCase.execute('gym-2', caller())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(cache.wrap).not.toHaveBeenCalled();
  });
});
