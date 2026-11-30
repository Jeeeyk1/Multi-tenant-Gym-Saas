import { Injectable } from '@nestjs/common';
import { ForbiddenError, NotFoundError, ValidationError } from '../../../../common/errors';
import { WorkoutsRepository } from '../../infrastructure/persistence/workouts.repository';
import { BadgesService } from '../../../badges/badges.service';
import { LibraryExerciseLookup } from '../../../exercise-library/application/library-exercise-lookup';
import { resolveCallerMember } from '../caller-member';
import { assertKnownExercises } from '../workout-views';
import type { AuthenticatedUser } from '../../../../common/types/auth.types';

export interface LoggedSet {
  reps?: number;
  durationSeconds?: number;
  weightKg?: number;
}

export interface LogSessionInput {
  workoutType: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  caloriesBurned?: number;
  avgHeartRate?: number;
  notes?: string;
  /** The saved routine the workout was started from. */
  routineId?: string;
  /** Random id the app gave this workout; a retried save with the same id returns the first session. */
  clientSessionId?: string;
  /** Exercises in the order they were done. Timer-only sessions (cardio, yoga) have none. */
  exercises?: { exerciseId: string; sets: LoggedSet[] }[];
}

@Injectable()
export class LogWorkoutSessionUseCase {
  constructor(
    private readonly repo: WorkoutsRepository,
    private readonly badges: BadgesService,
    private readonly library: LibraryExerciseLookup,
  ) {}

  async execute(gymId: string, input: LogSessionInput, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);

    if (input.clientSessionId) {
      const saved = await this.repo.findSessionByClientId(member.id, input.clientSessionId);
      if (saved) return saved;
    }

    const startedAt = new Date(input.startedAt);
    const endedAt = new Date(input.endedAt);
    if (endedAt <= startedAt) {
      throw new ForbiddenError('End time must be after start time', 'INVALID_DURATION');
    }

    if (input.routineId && !(await this.repo.findRoutine(input.routineId, member.id))) {
      throw new NotFoundError('Workout not found', 'ROUTINE_NOT_FOUND');
    }

    const exercises = (input.exercises ?? []).filter((e) => e.sets.length > 0);
    for (const set of exercises.flatMap((e) => e.sets)) {
      // A set is reps (bench press) or a duration (plank), never both or neither.
      if ((set.reps === undefined) === (set.durationSeconds === undefined)) {
        throw new ValidationError('Each set needs reps or a duration', 'INVALID_SET');
      }
    }
    if (exercises.length) {
      const ids = exercises.map((e) => e.exerciseId);
      assertKnownExercises(ids, await this.library.byIds(ids));
    }

    const session = await this.repo.logSession({
      memberId: member.id,
      gymId,
      workoutType: input.workoutType,
      startedAt,
      endedAt,
      durationMinutes: input.durationMinutes,
      caloriesBurned: input.caloriesBurned,
      avgHeartRate: input.avgHeartRate,
      notes: input.notes,
      routineId: input.routineId,
      clientSessionId: input.clientSessionId,
      exercises: exercises.map((e) => ({
        exerciseId: e.exerciseId,
        sets: e.sets.map((set) => ({
          reps: set.reps ?? null,
          durationSeconds: set.durationSeconds ?? null,
          weightKg: set.weightKg ?? null,
        })),
      })),
    });

    // A concurrent retry saved it first: return that session, and don't count it twice for badges.
    if (!session) return this.repo.findSessionByClientId(member.id, input.clientSessionId!);

    // Fire-and-forget: badge errors must not fail the session log
    void this.badges.checkAuto(member.id, gymId);

    return session;
  }
}
