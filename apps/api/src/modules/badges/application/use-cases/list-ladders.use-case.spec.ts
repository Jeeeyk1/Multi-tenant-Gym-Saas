import { ListLaddersUseCase } from './list-ladders.use-case';
import { Permission } from '../../../../common/enums';
import { defaultLadder } from '../../domain/lift-ladder';
import type { BadgesRepository } from '../../infrastructure/persistence/badges.repository';
import type { LadderService } from '../ladder.service';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = { listLadders: jest.fn() } as unknown as jest.Mocked<BadgesRepository>;
const ladders = { ensureDefaultLadders: jest.fn() } as unknown as jest.Mocked<LadderService>;
const manager = (permissions: string[] = [Permission.LEADERBOARD_MANAGE]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions,
});

const bench = { id: 'ex-1', name: 'Bench Press', category: 'UPPER' };
const squat = { id: 'ex-2', name: 'Back Squat', category: 'LOWER' };

describe('ListLaddersUseCase', () => {
  const useCase = new ListLaddersUseCase(repo, ladders);

  beforeEach(() => {
    jest.clearAllMocks();
    ladders.ensureDefaultLadders.mockResolvedValue(undefined);
  });

  it('shows a complete ladder as enabled with its weights, and a partial one as switched off', async () => {
    repo.listLadders.mockResolvedValue([
      {
        exercise: {
          ...bench,
          milestoneBadges: [
            { id: 'm1', tier: 'BRONZE', weightKg: '60' },
            { id: 'm2', tier: 'SILVER', weightKg: '80' },
            { id: 'm3', tier: 'GOLD', weightKg: '100' },
          ],
        },
      },
      { exercise: { ...squat, milestoneBadges: [{ id: 'm4', tier: 'BRONZE', weightKg: '80' }] } },
    ] as never);

    const result = await useCase.execute('gym-1', manager());

    expect(ladders.ensureDefaultLadders).toHaveBeenCalledWith('gym-1');
    expect(repo.listLadders).toHaveBeenCalledWith('gym-1');
    expect(result).toEqual([
      {
        exercise: { id: 'ex-1', name: 'Bench Press' },
        enabled: true,
        weights: { BRONZE: 60, SILVER: 80, GOLD: 100 },
        suggested: defaultLadder(bench),
      },
      { exercise: { id: 'ex-2', name: 'Back Squat' }, enabled: false, weights: null, suggested: defaultLadder(squat) },
    ]);
  });

  it('refuses a caller without leaderboard.manage, and another gym, before creating any ladder', async () => {
    await expect(useCase.execute('gym-1', manager([Permission.BADGES_MANAGE]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', manager())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(ladders.ensureDefaultLadders).not.toHaveBeenCalled();
  });
});
