import { GetLeaderboardUseCase } from './get-leaderboard.use-case';
import { LEADERBOARD_TTL_SECONDS, leaderboardCacheKey } from '../leaderboard-cache';
import type { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { CacheService } from '../../../../common/cache/cache.service';

const repo = {
  getFullLeaderboard: jest.fn(),
  getExerciseLeaderboard: jest.fn(),
} as unknown as jest.Mocked<LeaderboardRepository>;
const cache = { wrap: jest.fn() } as unknown as jest.Mocked<CacheService>;

describe('GetLeaderboardUseCase', () => {
  const useCase = new GetLeaderboardUseCase(repo, cache);

  beforeEach(() => jest.clearAllMocks());

  it("caches the full board under the gym's key, the same key the write use cases clear", async () => {
    cache.wrap.mockImplementation(((_key: string, _ttl: number, load: () => Promise<unknown>) => load()) as never);
    repo.getFullLeaderboard.mockResolvedValue([{ exerciseId: 'ex-1', entries: [] }] as never);

    await expect(useCase.getFullLeaderboard('gym-1')).resolves.toEqual([{ exerciseId: 'ex-1', entries: [] }]);
    expect(cache.wrap).toHaveBeenCalledWith('leaderboard:board:gym-1', LEADERBOARD_TTL_SECONDS, expect.any(Function));
    expect(leaderboardCacheKey('gym-1')).toBe('leaderboard:board:gym-1');
    expect(repo.getFullLeaderboard).toHaveBeenCalledWith('gym-1');
  });

  it('serves a cached board without reading the database', async () => {
    cache.wrap.mockResolvedValue([{ exerciseId: 'cached' }] as never);

    await expect(useCase.getFullLeaderboard('gym-1')).resolves.toEqual([{ exerciseId: 'cached' }]);
    expect(repo.getFullLeaderboard).not.toHaveBeenCalled();
  });

  it('reads one exercise board scoped to the gym, uncached', async () => {
    repo.getExerciseLeaderboard.mockResolvedValue([] as never);

    await useCase.getExerciseLeaderboard('gym-1', 'ex-1');
    expect(repo.getExerciseLeaderboard).toHaveBeenCalledWith('gym-1', 'ex-1');
    expect(cache.wrap).not.toHaveBeenCalled();
  });
});
