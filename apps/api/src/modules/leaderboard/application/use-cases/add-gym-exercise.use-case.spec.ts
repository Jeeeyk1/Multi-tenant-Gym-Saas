import { AddGymExerciseUseCase } from './add-gym-exercise.use-case';
import { Permission } from '../../../../common/enums';
import type { LeaderboardRepository } from '../../infrastructure/persistence/leaderboard.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  listExercises: jest.fn(),
  createGymExercise: jest.fn(),
} as unknown as jest.Mocked<LeaderboardRepository>;

const manager = (permissions: string[] = [Permission.LEADERBOARD_MANAGE]): AuthenticatedUser => ({
  sub: 'user-1',
  type: 'gym',
  gymId: 'gym-1',
  roles: ['MANAGER'],
  permissions,
});

describe('AddGymExerciseUseCase', () => {
  const useCase = new AddGymExerciseUseCase(repo);

  beforeEach(() => jest.clearAllMocks());

  it('creates the exercise for the gym in the URL', async () => {
    repo.listExercises.mockResolvedValue([{ name: 'Bench Press' }] as never);
    repo.createGymExercise.mockResolvedValue({ id: 'ex-9', name: 'Hip Thrust', gymId: 'gym-1' } as never);

    await expect(useCase.execute('gym-1', 'Hip Thrust', 'LOWER', manager())).resolves.toMatchObject({ id: 'ex-9' });
    expect(repo.listExercises).toHaveBeenCalledWith('gym-1');
    expect(repo.createGymExercise).toHaveBeenCalledWith('gym-1', 'Hip Thrust', 'LOWER');
  });

  it('refuses a name that already exists, ignoring case', async () => {
    repo.listExercises.mockResolvedValue([{ name: 'Bench Press' }] as never);

    await expect(useCase.execute('gym-1', 'bench PRESS', 'UPPER', manager())).rejects.toMatchObject({
      code: 'EXERCISE_NAME_CONFLICT',
      statusCode: 409,
    });
    expect(repo.createGymExercise).not.toHaveBeenCalled();
  });

  it('refuses a caller without leaderboard.manage', async () => {
    await expect(
      useCase.execute('gym-1', 'Hip Thrust', 'LOWER', manager([Permission.LEADERBOARD_REVIEW])),
    ).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    expect(repo.listExercises).not.toHaveBeenCalled();
  });

  it('refuses a token for another gym', async () => {
    await expect(useCase.execute('gym-2', 'Hip Thrust', 'LOWER', manager())).rejects.toMatchObject({
      code: 'GYM_ACCESS_DENIED',
    });
    expect(repo.createGymExercise).not.toHaveBeenCalled();
  });
});
