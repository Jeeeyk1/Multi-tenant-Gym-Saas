import { Prisma } from '@prisma/client';
import { LogWorkoutSessionUseCase, type LogSessionInput } from './log-workout-session.use-case';
import type { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import type { BadgesService } from '../../../badges/badges.service';
import type { LibraryExerciseLookup } from '../../../exercise-library/application/library-exercise-lookup';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';
import type { LibraryExerciseView } from '../../../exercise-library/application/library-exercise.view';
import type { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';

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
  findRoutine: jest.fn(),
  logSession: jest.fn(),
  findSessionByClientId: jest.fn(),
  findLastSets: jest.fn(),
  findSessionResults: jest.fn(),
} as unknown as jest.Mocked<WorkoutsRepository>;
const mockBadges = { checkAuto: jest.fn() } as unknown as jest.Mocked<BadgesService>;
const mockLibrary = { byIds: jest.fn() } as unknown as jest.Mocked<LibraryExerciseLookup>;
const mockRateLimiter = { hit: jest.fn() } as unknown as jest.Mocked<RateLimiterService>;

const HOUR = 60 * 60 * 1000;
const hoursAgo = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

const base: LogSessionInput = {
  workoutType: 'Strength',
  startedAt: hoursAgo(2),
  endedAt: hoursAgo(1),
  durationMinutes: 60,
};

describe('LogWorkoutSessionUseCase', () => {
  const useCase = new LogWorkoutSessionUseCase(mockRepo, mockBadges, mockLibrary, mockRateLimiter);

  beforeEach(() => {
    jest.resetAllMocks();
    mockRepo.findMemberByUserId.mockResolvedValue({ id: 'member-1', status: 'ACTIVE' });
    mockRepo.logSession.mockResolvedValue({ id: 'session-1' } as never);
    mockBadges.checkAuto.mockResolvedValue(undefined as never);
    mockLibrary.byIds.mockResolvedValue(libraryOf('raise', 'plank'));
    mockRepo.findLastSets.mockResolvedValue([]);
    mockRepo.findSessionResults.mockResolvedValue([]);
    mockRateLimiter.hit.mockResolvedValue(true);
  });

  it('refuses a workout that ends in the future', async () => {
    await expect(
      useCase.execute('gym-1', { ...base, startedAt: hoursAgo(0.5), endedAt: hoursAgo(-1) }, memberCaller),
    ).rejects.toMatchObject({ code: 'WORKOUT_IN_FUTURE' });
    expect(mockRepo.logSession).not.toHaveBeenCalled();
  });

  it('refuses a workout from more than 30 days ago', async () => {
    await expect(
      useCase.execute('gym-1', { ...base, startedAt: hoursAgo(31 * 24), endedAt: hoursAgo(31 * 24 - 1) }, memberCaller),
    ).rejects.toMatchObject({ code: 'WORKOUT_TOO_OLD' });
    expect(mockRepo.logSession).not.toHaveBeenCalled();
  });

  it('refuses a save over the per-member limit, counted per member', async () => {
    mockRateLimiter.hit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(useCase.execute('gym-1', base, memberCaller)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(mockRateLimiter.hit).toHaveBeenCalledWith('workouts:log:hour:member-1', expect.any(Number), 3600);
    expect(mockRepo.logSession).not.toHaveBeenCalled();
  });

  it('does not count a retried save against the limit', async () => {
    mockRepo.findSessionByClientId.mockResolvedValue({ id: 'session-1' } as never);
    await useCase.execute('gym-1', { ...base, clientSessionId: 'c-1' }, memberCaller);
    expect(mockRateLimiter.hit).not.toHaveBeenCalled();
  });

  it('saves a timer-only session without sets', async () => {
    await useCase.execute('gym-1', { ...base, workoutType: 'Yoga' }, memberCaller);

    expect(mockRepo.logSession).toHaveBeenCalledWith(expect.objectContaining({ memberId: 'member-1', exercises: [] }));
    expect(mockLibrary.byIds).not.toHaveBeenCalled();
  });

  it('saves reps sets and duration sets, with weight only where given', async () => {
    await useCase.execute(
      'gym-1',
      {
        ...base,
        exercises: [
          { exerciseId: 'raise', sets: [{ reps: 12, weightKg: 10 }, { reps: 10, weightKg: 12.5 }] },
          { exerciseId: 'plank', sets: [{ durationSeconds: 60 }] },
        ],
      },
      memberCaller,
    );

    expect(mockRepo.logSession).toHaveBeenCalledWith(
      expect.objectContaining({
        exercises: [
          {
            exerciseId: 'raise',
            sets: [
              { reps: 12, durationSeconds: null, weightKg: 10 },
              { reps: 10, durationSeconds: null, weightKg: 12.5 },
            ],
          },
          { exerciseId: 'plank', sets: [{ reps: null, durationSeconds: 60, weightKg: null }] },
        ],
      }),
    );
  });

  it.each([
    ['neither reps nor a duration', { weightKg: 20 }],
    ['both reps and a duration', { reps: 10, durationSeconds: 30 }],
  ])('rejects a set with %s', async (_label, set) => {
    await expect(
      useCase.execute('gym-1', { ...base, exercises: [{ exerciseId: 'raise', sets: [set] }] }, memberCaller),
    ).rejects.toMatchObject({ code: 'INVALID_SET' });
    expect(mockRepo.logSession).not.toHaveBeenCalled();
  });

  it('rejects an exercise that is not in the library', async () => {
    await expect(
      useCase.execute('gym-1', { ...base, exercises: [{ exerciseId: 'made-up', sets: [{ reps: 5 }] }] }, memberCaller),
    ).rejects.toMatchObject({ code: 'UNKNOWN_EXERCISE' });
  });

  it("rejects another member's routine", async () => {
    mockRepo.findRoutine.mockResolvedValue(null);

    await expect(useCase.execute('gym-1', { ...base, routineId: 'routine-9' }, memberCaller)).rejects.toMatchObject({
      code: 'ROUTINE_NOT_FOUND',
    });
    expect(mockRepo.findRoutine).toHaveBeenCalledWith('routine-9', 'member-1');
  });

  it('rejects an end time before the start', async () => {
    await expect(
      useCase.execute('gym-1', { ...base, endedAt: hoursAgo(3) }, memberCaller),
    ).rejects.toMatchObject({ code: 'INVALID_DURATION' });
  });

  it('drops exercises with no sets', async () => {
    await useCase.execute(
      'gym-1',
      { ...base, exercises: [{ exerciseId: 'raise', sets: [] }, { exerciseId: 'plank', sets: [{ durationSeconds: 45 }] }] },
      memberCaller,
    );

    expect(mockRepo.logSession).toHaveBeenCalledWith(
      expect.objectContaining({ exercises: [{ exerciseId: 'plank', sets: [{ reps: null, durationSeconds: 45, weightKg: null }] }] }),
    );
  });

  it('returns the already-saved session for a retried clientSessionId, without saving or counting badges again', async () => {
    mockRepo.findSessionByClientId.mockResolvedValue({ id: 'session-1' } as never);

    const result = await useCase.execute('gym-1', { ...base, clientSessionId: 'client-1' }, memberCaller);

    expect(result).toEqual({ id: 'session-1', progress: [] });
    expect(mockRepo.findSessionByClientId).toHaveBeenCalledWith('member-1', 'client-1');
    expect(mockRepo.logSession).not.toHaveBeenCalled();
    expect(mockBadges.checkAuto).not.toHaveBeenCalled();
  });

  it('returns the winning session when a concurrent retry saved it first', async () => {
    mockRepo.findSessionByClientId.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'session-1' } as never);
    mockRepo.logSession.mockResolvedValue(null);

    const result = await useCase.execute('gym-1', { ...base, clientSessionId: 'client-1' }, memberCaller);

    expect(result).toEqual({ id: 'session-1', progress: [] });
    expect(mockBadges.checkAuto).not.toHaveBeenCalled();
  });

  it('compares each exercise with last time and saves the results with the session', async () => {
    mockRepo.findLastSets.mockResolvedValue([
      {
        exerciseId: 'raise',
        performedAt: new Date('2026-11-23T09:00:00Z'),
        sets: [
          { exerciseId: 'raise', exercisePosition: 0, setNumber: 1, reps: 12, durationSeconds: null, weightKg: new Prisma.Decimal('10') },
          { exerciseId: 'raise', exercisePosition: 0, setNumber: 2, reps: 15, durationSeconds: null, weightKg: new Prisma.Decimal('10') },
          { exerciseId: 'raise', exercisePosition: 0, setNumber: 3, reps: 12, durationSeconds: null, weightKg: new Prisma.Decimal('12.5') },
        ],
      },
    ]);

    const result = await useCase.execute(
      'gym-1',
      {
        ...base,
        exercises: [
          { exerciseId: 'raise', sets: [{ reps: 15, weightKg: 10 }, { reps: 12, weightKg: 12.5 }, { reps: 15, weightKg: 12.5 }] },
          { exerciseId: 'plank', sets: [{ durationSeconds: 60 }] },
        ],
      },
      memberCaller,
    );

    // Only sessions done before this one count as "last time".
    expect(mockRepo.findLastSets).toHaveBeenCalledWith('member-1', ['raise', 'plank'], new Date(base.startedAt));
    const saved = mockRepo.logSession.mock.calls[0][0].results;
    expect(saved).toEqual([
      { exerciseId: 'raise', exercisePosition: 0, muscleGroup: null, result: 'IMPROVED', kind: 'VOLUME', previousValue: 420, currentValue: 487.5 },
      { exerciseId: 'plank', exercisePosition: 1, muscleGroup: null, result: 'BASELINE', kind: null, previousValue: null, currentValue: null },
    ]);
    expect(result).toMatchObject({
      id: 'session-1',
      progress: [
        { exerciseId: 'raise', result: 'IMPROVED', kind: 'VOLUME', previousValue: 420, currentValue: 487.5 },
        { exerciseId: 'plank', result: 'BASELINE' },
      ],
    });
  });

  it('compares an exercise done twice in one session as one', async () => {
    await useCase.execute(
      'gym-1',
      { ...base, exercises: [{ exerciseId: 'raise', sets: [{ reps: 10 }] }, { exerciseId: 'raise', sets: [{ reps: 8 }] }] },
      memberCaller,
    );

    expect(mockRepo.findLastSets).toHaveBeenCalledWith('member-1', ['raise'], new Date(base.startedAt));
    expect(mockRepo.logSession.mock.calls[0][0].results).toEqual([
      expect.objectContaining({ exerciseId: 'raise', exercisePosition: 0 }),
    ]);
  });

  it('reports a conflict instead of an empty response when the winning save cannot be found', async () => {
    mockRepo.findSessionByClientId.mockResolvedValue(null);
    mockRepo.logSession.mockResolvedValue(null);

    await expect(useCase.execute('gym-1', { ...base, clientSessionId: 'client-1' }, memberCaller)).rejects.toMatchObject({
      code: 'SESSION_SAVE_CONFLICT',
    });
  });
});
