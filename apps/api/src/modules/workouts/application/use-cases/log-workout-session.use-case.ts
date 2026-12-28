import { Injectable, Logger } from '@nestjs/common';
import { ConflictError, ForbiddenError, NotFoundError, TooManyRequestsError, ValidationError } from '../../../../common/errors';
import { RateLimiterService } from '../../../../common/rate-limiter/rate-limiter.service';
import { WORKOUTS_PER_DAY, WORKOUTS_PER_HOUR, workoutTimeProblem } from '../../domain/workout-limits';
import { WorkoutsRepository, type ExerciseResultInput, type LoggedExerciseInput } from '../../infrastructure/persistence/workouts.repository';
import { BadgesService } from '../../../badges/badges.service';
import { LibraryExerciseLookup } from '../../../exercise-library/application/library-exercise-lookup';
import { resolveCallerMember } from '../caller-member';
import { assertKnownExercises, toProgressView } from '../workout-views';
import { compareWithLastTime, type ComparableSet } from '../../domain/progressive-overload';
import { OverloadResult } from '../../../../common/enums';
import type { LibraryExerciseView } from '../../../exercise-library/application/library-exercise.view';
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
  private readonly logger = new Logger(LogWorkoutSessionUseCase.name);

  constructor(
    private readonly repo: WorkoutsRepository,
    private readonly badges: BadgesService,
    private readonly library: LibraryExerciseLookup,
    private readonly rateLimiter: RateLimiterService,
  ) {}

  async execute(gymId: string, input: LogSessionInput, caller: AuthenticatedUser) {
    const member = await resolveCallerMember(this.repo, gymId, caller);

    if (input.clientSessionId) {
      const saved = await this.repo.findSessionByClientId(member.id, input.clientSessionId);
      if (saved) {
        this.logger.log(`Workout save retried: session=${saved.id} gym=${gymId} member=${member.id} (returned the saved one)`);
        return this.withProgress(saved);
      }
    }

    const startedAt = new Date(input.startedAt);
    const endedAt = new Date(input.endedAt);
    if (endedAt <= startedAt) {
      throw new ForbiddenError('End time must be after start time', 'INVALID_DURATION');
    }
    const timeProblem = workoutTimeProblem(startedAt, endedAt, new Date());
    if (timeProblem === 'WORKOUT_IN_FUTURE') throw new ValidationError('A workout cannot end in the future', timeProblem);
    if (timeProblem === 'WORKOUT_TOO_OLD') {
      throw new ValidationError('Workouts can be saved up to 30 days after they happened', timeProblem);
    }

    if (input.routineId && !(await this.repo.findRoutine(input.routineId, member.id))) {
      throw new NotFoundError('Workout not found', 'ROUTINE_NOT_FOUND');
    }

    // Counted after the retry check above, so an app resending the same workout never uses up the allowance.
    await this.assertWithinLimit(member.id, gymId);

    const exercises = (input.exercises ?? []).filter((e) => e.sets.length > 0);
    for (const set of exercises.flatMap((e) => e.sets)) {
      // A set is reps (bench press) or a duration (plank), never both or neither.
      if ((set.reps === undefined) === (set.durationSeconds === undefined)) {
        throw new ValidationError('Each set needs reps or a duration', 'INVALID_SET');
      }
    }
    const ids = [...new Set(exercises.map((e) => e.exerciseId))];
    // Independent reads: the library check and "last time" (only sessions done before this one).
    const [library, lastSets] = ids.length
      ? await Promise.all([this.library.byIds(ids), this.repo.findLastSets(member.id, ids, startedAt)])
      : [new Map<string, LibraryExerciseView>(), []];
    assertKnownExercises(ids, library);

    const logged: LoggedExerciseInput[] = exercises.map((e) => ({
      exerciseId: e.exerciseId,
      sets: e.sets.map((set) => ({
        reps: set.reps ?? null,
        durationSeconds: set.durationSeconds ?? null,
        weightKg: set.weightKg ?? null,
      })),
    }));
    const results = compareExercises(logged, lastSets, library);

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
      exercises: logged,
      results,
    });

    // A concurrent retry saved it first: return that session, and don't count it twice for badges.
    if (!session) {
      const winner = await this.repo.findSessionByClientId(member.id, input.clientSessionId!);
      if (!winner) {
        this.logger.error(`Workout save conflict with no saved session: gym=${gymId} member=${member.id}`);
        throw new ConflictError('This workout is being saved already. Try again in a moment.', 'SESSION_SAVE_CONFLICT');
      }
      this.logger.log(`Workout save raced: session=${winner.id} gym=${gymId} member=${member.id} (returned the winner)`);
      return this.withProgress(winner);
    }

    this.logger.log(
      `Workout logged: session=${session.id} gym=${gymId} member=${member.id} exercises=${logged.length} ` +
        `sets=${logged.reduce((n, e) => n + e.sets.length, 0)} ` +
        `improved=${results.filter((r) => r.result === OverloadResult.IMPROVED).length}`,
    );

    // Fire-and-forget: badge errors must not fail the session log
    void this.badges.checkAuto(member.id, gymId);

    return { ...session, progress: results.map(toProgress) };
  }

  private async assertWithinLimit(memberId: string, gymId: string): Promise<void> {
    const [hour, day] = await Promise.all([
      this.rateLimiter.hit(`workouts:log:hour:${memberId}`, WORKOUTS_PER_HOUR, 60 * 60),
      this.rateLimiter.hit(`workouts:log:day:${memberId}`, WORKOUTS_PER_DAY, 24 * 60 * 60),
    ]);
    if (!hour || !day) {
      this.logger.warn(`Workout save refused, limit reached: gym=${gymId} member=${memberId}`);
      throw new TooManyRequestsError('Too many workouts saved. Try again later.', 'RATE_LIMITED');
    }
  }

  private async withProgress<T extends { id: string }>(session: T) {
    const results = await this.repo.findSessionResults(session.id);
    return { ...session, progress: results.map(toProgressView) };
  }
}

/** One result per exercise; an exercise done twice in the session is compared as one, at its first position. */
function compareExercises(
  logged: LoggedExerciseInput[],
  lastSets: Awaited<ReturnType<WorkoutsRepository['findLastSets']>>,
  library: Map<string, LibraryExerciseView>,
): ExerciseResultInput[] {
  const current = new Map<string, { position: number; sets: ComparableSet[] }>();
  logged.forEach((e, position) => {
    const entry = current.get(e.exerciseId);
    if (entry) entry.sets.push(...e.sets);
    else current.set(e.exerciseId, { position, sets: [...e.sets] });
  });

  const previous = new Map(
    lastSets.map((l) => [
      l.exerciseId,
      l.sets.map((s) => ({ reps: s.reps, durationSeconds: s.durationSeconds, weightKg: s.weightKg === null ? null : Number(s.weightKg) })),
    ]),
  );

  return [...current.entries()].map(([exerciseId, { position, sets }]) => ({
    exerciseId,
    exercisePosition: position,
    muscleGroup: library.get(exerciseId)?.muscleGroup ?? null,
    ...compareWithLastTime(sets, previous.get(exerciseId) ?? null),
  }));
}

/** The progress returned to the app: what the stored result says, without the badge-only muscle group. */
function toProgress({ muscleGroup: _muscleGroup, ...rest }: ExerciseResultInput) {
  return rest;
}
