import { Prisma } from '@prisma/client';
import { GetWorkoutSessionUseCase } from './get-workout-session.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { LibraryExerciseLookup } from '../../../exercise-library/application/library-exercise-lookup';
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

const mockRepo = { findMemberByUserId: jest.fn(), findSession: jest.fn() } as unknown as jest.Mocked<WorkoutsRepository>;
const mockLibrary = { byIds: jest.fn() } as unknown as jest.Mocked<LibraryExerciseLookup>;

function set(exerciseId: string, exercisePosition: number, setNumber: number, reps: number, weightKg: string | null) {
  return {
    exerciseId,
    exercisePosition,
    setNumber,
    reps,
    durationSeconds: null,
    weightKg: weightKg === null ? null : new Prisma.Decimal(weightKg),
  };
}

describe('GetWorkoutSessionUseCase', () => {
  const useCase = new GetWorkoutSessionUseCase(mockRepo, mockLibrary);

  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE', gym: { timezone: 'Asia/Manila' } });
    mockLibrary.byIds.mockResolvedValue(libraryOf('bench', 'pushups'));
  });

  it('groups sets by exercise in the order they were done', async () => {
    mockRepo.findSession.mockResolvedValue({
      id: 'session-1',
      workoutType: 'Strength',
      routine: { name: 'Push Day' },
      results: [
        { exerciseId: 'bench', exercisePosition: 0, result: 'IMPROVED', kind: 'WEIGHT', previousValue: new Prisma.Decimal('60'), currentValue: new Prisma.Decimal('62.5') },
      ],
      sets: [set('bench', 0, 1, 10, '60.00'), set('bench', 0, 2, 8, '62.50'), set('pushups', 1, 1, 20, null)],
    } as never);

    const result = await useCase.execute('gym-1', 'session-1', memberCaller);

    expect(result.routineName).toBe('Push Day');
    expect(result).not.toHaveProperty('routine');

    expect(mockRepo.findSession).toHaveBeenCalledWith('session-1', 'member-1');
    expect(result.exercises).toEqual([
      {
        exercise: expect.objectContaining({ id: 'bench' }),
        sets: [
          { setNumber: 1, reps: 10, durationSeconds: null, weightKg: 60 },
          { setNumber: 2, reps: 8, durationSeconds: null, weightKg: 62.5 },
        ],
        progress: { exerciseId: 'bench', exercisePosition: 0, result: 'IMPROVED', kind: 'WEIGHT', previousValue: 60, currentValue: 62.5 },
      },
      {
        exercise: expect.objectContaining({ id: 'pushups' }),
        sets: [{ setNumber: 1, reps: 20, durationSeconds: null, weightKg: null }],
        progress: null,
      },
    ]);
  });

  it("returns 404 for a session that isn't the caller's", async () => {
    mockRepo.findSession.mockResolvedValue(null);

    await expect(useCase.execute('gym-1', 'session-9', memberCaller)).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });
  });

  it('returns no routine name for a session not started from a routine', async () => {
    mockRepo.findSession.mockResolvedValue({ id: 'session-2', workoutType: 'Yoga', routine: null, results: [], sets: [] } as never);

    const result = await useCase.execute('gym-1', 'session-2', memberCaller);

    expect(result).toMatchObject({ routineName: null, exercises: [] });
  });

  it('shows an exercise done twice with one progress mark, at its first position', async () => {
    mockRepo.findSession.mockResolvedValue({
      id: 'session-3',
      workoutType: 'Strength',
      routine: null,
      results: [{ exerciseId: 'bench', exercisePosition: 0, result: 'BASELINE', kind: null, previousValue: null, currentValue: null }],
      sets: [set('bench', 0, 1, 10, '60.00'), set('pushups', 1, 1, 20, null), set('bench', 2, 1, 8, '60.00')],
    } as never);

    const result = await useCase.execute('gym-1', 'session-3', memberCaller);

    expect(result.exercises.map((e) => e.progress?.result ?? null)).toEqual(['BASELINE', null, null]);
  });
});
