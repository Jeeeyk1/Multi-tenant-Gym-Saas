import { DeleteWorkoutRoutineUseCase } from './delete-workout-routine.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findMemberByUserId: jest.fn(),
  findRoutine: jest.fn(),
  deleteRoutine: jest.fn(),
} as unknown as jest.Mocked<WorkoutsRepository>;

const member: AuthenticatedUser = { type: 'gym', sub: 'user-1', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };

describe('DeleteWorkoutRoutineUseCase', () => {
  const useCase = new DeleteWorkoutRoutineUseCase(repo);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE' } as never);
  });

  it("deletes one of the caller's own routines", async () => {
    repo.findRoutine.mockResolvedValue({ id: 'r-1' } as never);

    await expect(useCase.execute('gym-1', 'r-1', member)).resolves.toBeUndefined();
    expect(repo.findRoutine).toHaveBeenCalledWith('r-1', 'member-1');
    expect(repo.deleteRoutine).toHaveBeenCalledWith('r-1');
  });

  it("answers not found for someone else's routine and deletes nothing", async () => {
    repo.findRoutine.mockResolvedValue(null);

    await expect(useCase.execute('gym-1', 'r-other', member)).rejects.toMatchObject({ code: 'ROUTINE_NOT_FOUND' });
    expect(repo.deleteRoutine).not.toHaveBeenCalled();
  });

  it('refuses a token for another gym', async () => {
    await expect(useCase.execute('gym-2', 'r-1', member)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.findRoutine).not.toHaveBeenCalled();
  });
});
