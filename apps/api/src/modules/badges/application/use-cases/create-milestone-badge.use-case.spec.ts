import { CreateMilestoneBadgeUseCase } from './create-milestone-badge.use-case';
import { Permission } from '../../../../common/enums';
import type { BadgesRepository } from '../../infrastructure/persistence/badges.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findExerciseForGym: jest.fn(),
  createMilestoneBadge: jest.fn(),
} as unknown as jest.Mocked<BadgesRepository>;
const manager = (permissions: string[] = [Permission.BADGES_MANAGE]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions,
});
const input = { exerciseId: 'ex-1', badgeName: '100 kg Club', weightKg: 100, icon: 'medal', color: '#c0c0c0' };

describe('CreateMilestoneBadgeUseCase', () => {
  const useCase = new CreateMilestoneBadgeUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it('creates a milestone on a lift this gym can use', async () => {
    repo.findExerciseForGym.mockResolvedValue({ id: 'ex-1', name: 'Bench Press', category: 'UPPER' } as never);
    repo.createMilestoneBadge.mockResolvedValue({ id: 'ms-1' } as never);

    await expect(useCase.execute('gym-1', input, manager())).resolves.toEqual({ id: 'ms-1' });
    expect(repo.findExerciseForGym).toHaveBeenCalledWith('gym-1', 'ex-1');
    expect(repo.createMilestoneBadge).toHaveBeenCalledWith('gym-1', { ...input, createdByUserId: 'user-1' });
  });

  it("answers not found for another gym's exercise", async () => {
    repo.findExerciseForGym.mockResolvedValue(null);

    await expect(useCase.execute('gym-1', input, manager())).rejects.toMatchObject({ code: 'EXERCISE_NOT_FOUND' });
    expect(repo.createMilestoneBadge).not.toHaveBeenCalled();
  });

  it('refuses a caller without badges.manage, and another gym', async () => {
    await expect(useCase.execute('gym-1', input, manager([Permission.LEADERBOARD_MANAGE]))).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    });
    await expect(useCase.execute('gym-2', input, manager())).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findExerciseForGym).not.toHaveBeenCalled();
  });
});
