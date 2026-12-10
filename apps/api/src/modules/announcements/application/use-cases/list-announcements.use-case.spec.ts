import { ListAnnouncementsUseCase } from './list-announcements.use-case';
import { Permission } from '../../../../common/enums';
import { ANNOUNCEMENTS_TTL_SECONDS } from '../announcements-cache';
import type { AnnouncementsRepository } from '../../infrastructure/persistence/announcements.repository';
import type { CacheService } from '../../../../common/cache/cache.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listByGym: jest.fn() } as unknown as jest.Mocked<AnnouncementsRepository>;
const cache = { wrap: jest.fn() } as unknown as jest.Mocked<CacheService>;
const caller = (permissions: string[]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: [],
  permissions,
});

describe('ListAnnouncementsUseCase', () => {
  const useCase = new ListAnnouncementsUseCase(repo, cache);

  beforeEach(() => {
    jest.clearAllMocks();
    cache.wrap.mockImplementation(((_key: string, _ttl: number, load: () => Promise<unknown>) => load()) as never);
    repo.listByGym.mockResolvedValue([{ id: 'a-1' }] as never);
  });

  it('gives members only published announcements from the cache, whatever filter they send', async () => {
    await expect(useCase.execute('gym-1', caller([Permission.ANNOUNCEMENTS_VIEW]), 'DRAFT')).resolves.toEqual([
      { id: 'a-1' },
    ]);
    expect(cache.wrap).toHaveBeenCalledWith('announcements:published:gym-1', ANNOUNCEMENTS_TTL_SECONDS, expect.any(Function));
    expect(repo.listByGym).toHaveBeenCalledWith('gym-1', 'PUBLISHED');
  });

  it("lets managers filter by any status, bypassing the members' cache", async () => {
    await useCase.execute('gym-1', caller([Permission.ANNOUNCEMENTS_MANAGE]), 'DRAFT');
    expect(repo.listByGym).toHaveBeenCalledWith('gym-1', 'DRAFT');
    expect(cache.wrap).not.toHaveBeenCalled();

    await useCase.execute('gym-1', caller([Permission.ANNOUNCEMENTS_MANAGE]));
    expect(repo.listByGym).toHaveBeenLastCalledWith('gym-1', undefined);
  });

  it('refuses a token for another gym', async () => {
    await expect(useCase.execute('gym-2', caller([Permission.ANNOUNCEMENTS_MANAGE]))).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
    expect(repo.listByGym).not.toHaveBeenCalled();
  });
});
