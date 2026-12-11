import { ListAnnouncementsUseCase } from './list-announcements.use-case';
import type { AnnouncementsRepository } from '../../infrastructure/persistence/announcements.repository';
import type { CacheService } from '../../../../common/cache/cache.service';

const mockRepo = {
  listByGym: jest.fn(),
  readTimes: jest.fn(),
} as unknown as jest.Mocked<AnnouncementsRepository>;

// The cache is skipped: wrap runs the loader, as on a cache miss.
const mockCache = {
  wrap: jest.fn((_key: string, _ttl: number, load: () => Promise<unknown>) => load()),
} as unknown as jest.Mocked<CacheService>;

function makeCaller(permissions: string[] = []) {
  return { type: 'gym' as const, sub: 'user-1', gymId: 'gym-1', permissions, roles: [] };
}

const READ_AT = new Date('2026-12-01T10:00:00Z');

describe('ListAnnouncementsUseCase', () => {
  const useCase = () => new ListAnnouncementsUseCase(mockRepo, mockCache);

  beforeEach(() => {
    jest.clearAllMocks();
    mockRepo.listByGym.mockResolvedValue([{ id: 'ann-1' }, { id: 'ann-2' }] as any);
    mockRepo.readTimes.mockResolvedValue(new Map([['ann-1', READ_AT]]));
  });

  it("adds the member's own read time to each published announcement", async () => {
    const result = await useCase().execute('gym-1', makeCaller());

    expect(mockRepo.listByGym).toHaveBeenCalledWith('gym-1', 'PUBLISHED');
    expect(mockRepo.readTimes).toHaveBeenCalledWith('user-1', ['ann-1', 'ann-2']);
    expect(result).toEqual([
      { id: 'ann-1', readAt: READ_AT },
      { id: 'ann-2', readAt: null },
    ]);
  });

  it('adds read times to the uncached list staff with announcements.manage get', async () => {
    const result = await useCase().execute('gym-1', makeCaller(['announcements.manage']), 'SCHEDULED');

    expect(mockCache.wrap).not.toHaveBeenCalled();
    expect(mockRepo.listByGym).toHaveBeenCalledWith('gym-1', 'SCHEDULED');
    expect(result[0]).toMatchObject({ id: 'ann-1', readAt: READ_AT });
  });

  it('throws GYM_ACCESS_DENIED for another gym', async () => {
    await expect(useCase().execute('gym-2', makeCaller())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
  });
});
