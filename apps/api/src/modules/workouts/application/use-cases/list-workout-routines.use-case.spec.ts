import { ListWorkoutRoutinesUseCase } from './list-workout-routines.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { LibraryExerciseLookup } from '../../../exercise-library/application/library-exercise-lookup';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

const repo = {
  findMemberByUserId: jest.fn(),
  listRoutines: jest.fn(),
} as unknown as jest.Mocked<WorkoutsRepository>;
const library = { byIds: jest.fn() } as unknown as jest.Mocked<LibraryExerciseLookup>;

const member: AuthenticatedUser = { type: 'gym', sub: 'user-1', gymId: 'gym-1', roles: ['MEMBER'], permissions: [] };
const at = new Date('2026-12-01T00:00:00Z');

describe('ListWorkoutRoutinesUseCase', () => {
  const useCase = new ListWorkoutRoutinesUseCase(repo, library);

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE' } as never);
  });

  it("lists the caller's routines with each exercise from the library (null when it was removed)", async () => {
    repo.listRoutines.mockResolvedValue([
      {
        id: 'r-1',
        name: 'Leg day',
        createdAt: at,
        updatedAt: at,
        exercises: [
          { exerciseId: 'squat', restSeconds: 90, targetSets: 4 },
          { exerciseId: 'gone', restSeconds: 60, targetSets: 3 },
        ],
      },
    ] as never);
    library.byIds.mockResolvedValue(new Map([['squat', { id: 'squat', name: 'Squat' }]]) as never);

    const result = await useCase.execute('gym-1', member);

    expect(repo.listRoutines).toHaveBeenCalledWith('member-1');
    expect(library.byIds).toHaveBeenCalledWith(['squat', 'gone']);
    expect(result).toEqual([
      {
        id: 'r-1',
        name: 'Leg day',
        createdAt: at,
        updatedAt: at,
        exercises: [
          { exercise: { id: 'squat', name: 'Squat' }, restSeconds: 90, targetSets: 4 },
          { exercise: null, restSeconds: 60, targetSets: 3 },
        ],
      },
    ]);
  });

  it('answers not found when the caller has no membership here, and refuses another gym', async () => {
    repo.findMemberByUserId.mockResolvedValue(null);
    await expect(useCase.execute('gym-1', member)).rejects.toMatchObject({ code: 'MEMBER_NOT_FOUND' });
    await expect(useCase.execute('gym-2', member)).rejects.toMatchObject({ code: 'GYM_ACCESS_DENIED' });
    expect(repo.listRoutines).not.toHaveBeenCalled();
  });
});
