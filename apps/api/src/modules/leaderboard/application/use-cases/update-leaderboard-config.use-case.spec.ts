import { Logger } from '@nestjs/common';
import { UpdateLeaderboardConfigUseCase } from './update-leaderboard-config.use-case';
import { Permission } from '../../../../common/enums';
import { leaderboardCacheKey } from '../leaderboard-cache';
import type { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { BadgesService } from '../../../badges/badges.service';
import type { CacheService } from '../../../../common/cache/cache.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findExerciseById: jest.fn(),
  replaceLeaderboardConfig: jest.fn(),
  getLeaderboardConfig: jest.fn(),
} as unknown as jest.Mocked<LeaderboardRepository>;
const badges = {
  ensureCycleExists: jest.fn(),
  ensureDefaultLadders: jest.fn(),
} as unknown as jest.Mocked<BadgesService>;
const cache = { del: jest.fn() } as unknown as jest.Mocked<CacheService>;

const manager = (permissions: string[] = [Permission.LEADERBOARD_MANAGE]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions,
});

describe('UpdateLeaderboardConfigUseCase', () => {
  const useCase = new UpdateLeaderboardConfigUseCase(repo, badges, cache);
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    badges.ensureCycleExists.mockResolvedValue(undefined);
    badges.ensureDefaultLadders.mockResolvedValue(undefined);
    repo.getLeaderboardConfig.mockResolvedValue([{ exerciseId: 'ex-1', isActive: true }] as never);
  });

  afterEach(() => errorSpy.mockRestore());

  it('saves global and own-gym exercises, clears the cached board and sets up the cycle and ladders', async () => {
    repo.findExerciseById
      .mockResolvedValueOnce({ id: 'ex-1', isActive: true, gymId: null } as never)
      .mockResolvedValueOnce({ id: 'ex-2', isActive: true, gymId: 'gym-1' } as never);

    const result = await useCase.execute(
      'gym-1',
      [
        { exerciseId: 'ex-1', isActive: true, displayOrder: 0 },
        { exerciseId: 'ex-2', isActive: false, displayOrder: 1 },
      ],
      manager(),
    );

    expect(repo.replaceLeaderboardConfig).toHaveBeenCalledWith(
      'gym-1',
      [
        { exerciseId: 'ex-1', isActive: true, displayOrder: 0 },
        { exerciseId: 'ex-2', isActive: false, displayOrder: 1 },
      ],
      'user-1',
    );
    expect(cache.del).toHaveBeenCalledWith(leaderboardCacheKey('gym-1'));
    expect(badges.ensureCycleExists).toHaveBeenCalledWith('gym-1');
    expect(badges.ensureDefaultLadders).toHaveBeenCalledWith('gym-1');
    expect(result).toEqual([{ exerciseId: 'ex-1', isActive: true }]);
  });

  it("refuses another gym's custom exercise as not found", async () => {
    repo.findExerciseById.mockResolvedValue({ id: 'ex-9', isActive: true, gymId: 'gym-2' } as never);

    await expect(
      useCase.execute('gym-1', [{ exerciseId: 'ex-9', isActive: true, displayOrder: 0 }], manager()),
    ).rejects.toMatchObject({ code: 'EXERCISE_NOT_FOUND' });
    expect(repo.replaceLeaderboardConfig).not.toHaveBeenCalled();
    expect(cache.del).not.toHaveBeenCalled();
  });

  it.each([
    ['missing', null],
    ['inactive', { id: 'ex-1', isActive: false, gymId: null }],
  ])('refuses an exercise that is %s', async (_label, exercise) => {
    repo.findExerciseById.mockResolvedValue(exercise as never);

    await expect(
      useCase.execute('gym-1', [{ exerciseId: 'ex-1', isActive: true, displayOrder: 0 }], manager()),
    ).rejects.toMatchObject({ code: 'EXERCISE_NOT_FOUND' });
    expect(repo.replaceLeaderboardConfig).not.toHaveBeenCalled();
  });

  it('saves an empty list, which switches every lift off', async () => {
    await useCase.execute('gym-1', [], manager());

    expect(repo.findExerciseById).not.toHaveBeenCalled();
    expect(repo.replaceLeaderboardConfig).toHaveBeenCalledWith('gym-1', [], 'user-1');
    expect(cache.del).toHaveBeenCalledWith(leaderboardCacheKey('gym-1'));
    expect(badges.ensureCycleExists).not.toHaveBeenCalled();
  });

  it('writes nothing when a later lift is refused', async () => {
    repo.findExerciseById
      .mockResolvedValueOnce({ id: 'ex-1', isActive: true, gymId: null } as never)
      .mockResolvedValueOnce(null);

    await expect(
      useCase.execute(
        'gym-1',
        [
          { exerciseId: 'ex-1', isActive: true, displayOrder: 0 },
          { exerciseId: 'ex-404', isActive: true, displayOrder: 1 },
        ],
        manager(),
      ),
    ).rejects.toMatchObject({ code: 'EXERCISE_NOT_FOUND' });
    expect(repo.replaceLeaderboardConfig).not.toHaveBeenCalled();
  });

  it('skips badge setup when every exercise is switched off', async () => {
    repo.findExerciseById.mockResolvedValue({ id: 'ex-1', isActive: true, gymId: null } as never);

    await useCase.execute('gym-1', [{ exerciseId: 'ex-1', isActive: false, displayOrder: 0 }], manager());

    expect(cache.del).toHaveBeenCalled();
    expect(badges.ensureCycleExists).not.toHaveBeenCalled();
    expect(badges.ensureDefaultLadders).not.toHaveBeenCalled();
  });

  it('still returns the saved config when badge setup fails, and logs each failure', async () => {
    repo.findExerciseById.mockResolvedValue({ id: 'ex-1', isActive: true, gymId: null } as never);
    badges.ensureCycleExists.mockRejectedValue(new Error('db down'));
    badges.ensureDefaultLadders.mockRejectedValue(new Error('db down'));

    await expect(
      useCase.execute('gym-1', [{ exerciseId: 'ex-1', isActive: true, displayOrder: 0 }], manager()),
    ).resolves.toEqual([{ exerciseId: 'ex-1', isActive: true }]);
    expect(errorSpy).toHaveBeenCalledWith('leaderboard cycle setup failed gym=gym-1', expect.stringContaining('db down'));
    expect(errorSpy).toHaveBeenCalledWith('leaderboard ladders setup failed gym=gym-1', expect.stringContaining('db down'));
  });

  it('refuses a caller without leaderboard.manage, and another gym', async () => {
    const items = [{ exerciseId: 'ex-1', isActive: true, displayOrder: 0 }];
    await expect(useCase.execute('gym-1', items, manager([Permission.LEADERBOARD_REVIEW]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', items, manager())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findExerciseById).not.toHaveBeenCalled();
  });
});
