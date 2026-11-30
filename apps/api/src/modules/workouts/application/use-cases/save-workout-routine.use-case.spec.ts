import { SaveWorkoutRoutineUseCase } from './save-workout-routine.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { LibraryExerciseLookup } from '../../../exercise-library/application/library-exercise-lookup';
import { MAX_ROUTINES_PER_MEMBER } from '../../domain/workout-limits';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import type { LibraryExerciseView } from '../../../exercise-library/application/library-exercise.view';

const memberCaller: AuthenticatedUser = {
  type: 'gym',
  sub: 'member-user-1',
  gymId: 'gym-1',
  roles: ['MEMBER'],
  permissions: [],
};

function libraryExercise(id: string, name = id): LibraryExerciseView {
  return {
    id,
    name,
    category: 'STRENGTH',
    level: 'BEGINNER',
    equipment: 'dumbbell',
    primaryMuscles: ['shoulders'],
    isCommon: true,
    muscleGroup: null,
    muscleClipUrl: null,
    imageUrls: [],
  };
}

function libraryOf(...ids: string[]): Map<string, LibraryExerciseView> {
  return new Map(ids.map((id) => [id, libraryExercise(id)]));
}

const mockRepo = {
  findMemberByUserId: jest.fn(),
  countRoutines: jest.fn(),
  findRoutine: jest.fn(),
  createRoutine: jest.fn(),
  updateRoutine: jest.fn(),
} as unknown as jest.Mocked<WorkoutsRepository>;
const mockLibrary = { byIds: jest.fn() } as unknown as jest.Mocked<LibraryExerciseLookup>;

const routineRow = {
  id: 'routine-1',
  name: 'Push Day',
  createdAt: new Date('2026-11-30T00:00:00Z'),
  updatedAt: new Date('2026-11-30T00:00:00Z'),
  exercises: [{ exerciseId: 'bench', position: 0, restSeconds: 90, targetSets: null }],
};

describe('SaveWorkoutRoutineUseCase', () => {
  const useCase = new SaveWorkoutRoutineUseCase(mockRepo, mockLibrary);

  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE', gym: { timezone: 'Asia/Manila' } });
    mockRepo.countRoutines.mockResolvedValue(0);
    mockLibrary.byIds.mockResolvedValue(libraryOf('bench', 'raise'));
    mockRepo.createRoutine.mockResolvedValue(routineRow);
    mockRepo.updateRoutine.mockResolvedValue(routineRow);
  });

  it('creates a routine with a trimmed name and the default rest', async () => {
    const result = await useCase.create('gym-1', { name: '  Push Day ', exercises: [{ exerciseId: 'bench' }] }, memberCaller);

    expect(mockRepo.createRoutine).toHaveBeenCalledWith({
      gymId: 'gym-1',
      memberId: 'member-1',
      name: 'Push Day',
      exercises: [{ exerciseId: 'bench', restSeconds: 90, targetSets: null }],
    });
    expect(result.exercises[0]).toMatchObject({ exercise: { id: 'bench' }, restSeconds: 90 });
  });

  it('rejects an exercise that is not in the library', async () => {
    await expect(
      useCase.create('gym-1', { name: 'Legs', exercises: [{ exerciseId: 'made-up' }] }, memberCaller),
    ).rejects.toMatchObject({ code: 'UNKNOWN_EXERCISE' });
    expect(mockRepo.createRoutine).not.toHaveBeenCalled();
  });

  it('rejects a blank name', async () => {
    await expect(
      useCase.create('gym-1', { name: '   ', exercises: [{ exerciseId: 'bench' }] }, memberCaller),
    ).rejects.toMatchObject({ code: 'ROUTINE_NAME_REQUIRED' });
  });

  it('stops at the routine limit', async () => {
    mockRepo.countRoutines.mockResolvedValue(MAX_ROUTINES_PER_MEMBER);

    await expect(
      useCase.create('gym-1', { name: 'One more', exercises: [{ exerciseId: 'bench' }] }, memberCaller),
    ).rejects.toMatchObject({ code: 'ROUTINE_LIMIT_REACHED' });
  });

  it("won't update another member's routine", async () => {
    mockRepo.findRoutine.mockResolvedValue(null);

    await expect(
      useCase.update('gym-1', 'routine-9', { name: 'Mine now', exercises: [{ exerciseId: 'bench' }] }, memberCaller),
    ).rejects.toMatchObject({ code: 'ROUTINE_NOT_FOUND' });
    expect(mockRepo.findRoutine).toHaveBeenCalledWith('routine-9', 'member-1');
    expect(mockRepo.updateRoutine).not.toHaveBeenCalled();
  });

  it('rejects a token for another gym', async () => {
    await expect(
      useCase.create('gym-2', { name: 'Push Day', exercises: [{ exerciseId: 'bench' }] }, memberCaller),
    ).rejects.toBeDefined();
    expect(mockRepo.createRoutine).not.toHaveBeenCalled();
  });
});
